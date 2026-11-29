// Chạy KHÔ một job người dùng trong chu trình PLC trước khi cho triển khai (Model thuần): dựng một ô thứ hai chạy
// headless với đúng dữ liệu dạy, biến và công tắc hiện tại, rồi kiểm mỗi bước mô phỏng:
//   • zoneGuard 0 vi phạm, không báo động / lỗi job, không thả vật sai chỗ
//   • bảo toàn vật trong cellModel
//   • bắt tay OT#(3): chỉ bật sau khi PLC cấp lệnh (IN#(1)) và việc của trạm ĐÃ XONG; chỉ tắt sau khi PLC hạ lệnh
//   • đủ ≥ 20 chu kỳ và đã gặp đủ tình huống của trạm (R1: cả OK lẫn NG; R4: đủ 4 ô thùng)
import { DEPLOY, SIM_DT, ROBOT_IDS, STATIONS } from '../../config.js';
import { OWNER, CARTON_SLOTS } from '../cellModel.js';
import { leadAtP1, stationBody } from '../workFlags.js';
import { PLC_STATE } from '../plc.js';
import { STATUS } from '../inform/interpreter.js';

const stationIndex = (robotId) => STATIONS.find((s) => s.robot === robotId).index;

export class DryRun {
  /**
   * @param {{sim:object, robotId:string, minCycles?:number}} o sim: ô thứ hai đã nạp sẵn job cần kiểm (deploy.js dựng)
   */
  constructor({ sim, robotId, minCycles = DEPLOY.MIN_CYCLES }) {
    this.sim = sim;
    this.robotId = robotId;
    this.minCycles = minCycles;
    this.result = null;                 // {passed, cycles, reason, work}
    this.work = { done: 0, ok: 0, ng: 0, slots: new Set() };
    this._cmd = null;                   // lệnh đang chạy: {subject, answered}
    this._prev = { in1: false, out3: false };
    this._cycles = 0;
    this._lastProgress = 0;
    this._dropped = null;
    for (const id of ROBOT_IDS) {
      sim.yrcs[id].tool.events.on('dropFault', () => { this._dropped = id; });
    }
    sim.io.pulse('DI_00');
  }

  get cycles() {
    return this.sim.plc.cycles;
  }

  /** Tiến tối đa `steps` bước mô phỏng. @returns {object|null} kết quả khi đã xong */
  pump(steps) {
    for (let i = 0; i < steps && !this.result; i++) {
      this.sim.step(SIM_DT);
      this._check();
    }
    return this.result;
  }

  runToEnd() {
    while (!this.result) this.pump(DEPLOY.STEPS_PER_FRAME);
    return this.result;
  }

  _done(passed, reason) {
    const { done, ok, ng, slots } = this.work;
    this.result = { passed, reason, cycles: this.cycles, work: { done, ok, ng, slots: [...slots].sort() } };
  }

  _fail(reason) {
    this._done(false, `chu kỳ ${this.cycles + 1}: ${reason}`);
  }

  _check() {
    const { sim, robotId } = this;
    const { plc } = sim;
    const y = sim.yrcs[robotId];
    if (sim.zoneGuard.count > 0) return this._fail('ZONE VIOLATION');
    const { status } = y.interp;
    if (status === STATUS.ERROR) return this._fail(`job lỗi ${y.interp.errorCode} — ${y.interp.error}`);
    if (plc.state === PLC_STATE.ESTOP || plc.alarm) return this._fail(`PLC báo động: ${plc.alarm || 'E-STOP'}`);
    if (status === STATUS.DONE) return this._fail('job đã tới END — job trong chu trình phải tự lặp (JUMP *nhãn)');
    if (status === STATUS.PAUSED) return this._fail('job dừng ở PAUSE — chu trình sẽ đứng');
    if (this._dropped) return this._fail(`${this._dropped} thả vật sai chỗ`);
    const bad = this._handshake(y);
    if (bad) return this._fail(bad);

    if (plc.cycles !== this._cycles) {
      this._cycles = plc.cycles;
      this._lastProgress = sim.time;
      const broken = this._conservation();
      if (broken) return this._fail(broken);
      if (plc.cycles >= this.minCycles && !this._missingCoverage()) return this._done(true, '');
      if (plc.cycles >= DEPLOY.MAX_CYCLES) return this._fail(`chưa gặp đủ tình huống: ${this._missingCoverage()}`);
    } else if (sim.time - this._lastProgress > DEPLOY.STALL_S) {
      const home = y.isHome() ? '' : ', robot chưa về HOME';
      const flag = y.out[3] ? '' : ', chưa báo OT#(3)';
      return this._fail(`kẹt: ${DEPLOY.STALL_S} s mô phỏng không xong chu kỳ (pha ${plc.phase}${plc.blockReason ? ` ${plc.blockReason}` : ''}${flag}${home})`);
    }
    return null;
  }

  /** Chụp việc phải làm đúng lúc PLC cấp lệnh. */
  _subject(y) {
    const { sim, robotId } = this;
    if (!y.in[2]) return { work: false };
    if (robotId === 'R1') {
      const body = leadAtP1(sim.model);
      return { work: true, body, ng: y.in[3] };
    }
    const body = stationBody(sim.model, sim.table, stationIndex(robotId));
    const slot = (y.in[3] ? 1 : 0) + (y.in[4] ? 2 : 0);
    const carton = sim.outfeed.carton();
    return { work: true, body, slot, carton: carton ? carton.id : null };
  }

  /** Việc của trạm đã xong chưa (đọc trạng thái vật, không tin lời job). @returns {string} lý do chưa xong */
  _unfinished(s) {
    const { sim, robotId } = this;
    const { body } = s;
    if (!body) return 'không xác định được vật cần làm';
    const o = body.owner;
    switch (robotId) {
      case 'R1':
        if (s.ng) return o.kind === OWNER.IN_BIN ? '' : 'thân NG chưa vào thùng phế';
        return o.kind === OWNER.IN_NEST && o.nest === sim.table.nestAtStation(stationIndex('R1')) ? '' : 'thân OK chưa nằm trong nest S1';
      case 'R2': return body.lidId ? '' : 'thân ở S2 chưa có nắp';
      case 'R3': return body.screwed ? '' : 'thân ở S3 chưa được siết / laser';
      default:
        return o.kind === OWNER.IN_CARTON && o.carton === s.carton && o.slot === s.slot ? '' : `thành phẩm chưa vào ô k${s.slot}`;
    }
  }

  _count(s) {
    this.work.done++;
    if (this.robotId === 'R1') this.work[s.ng ? 'ng' : 'ok']++;
    if (this.robotId === 'R4') this.work.slots.add(s.slot);
  }

  _handshake(y) {
    const in1 = y.in[1];
    const out3 = y.out[3];
    const prev = this._prev;
    if (in1 && !prev.in1) this._cmd = { subject: this._subject(y), answered: false };
    let bad = '';
    if (out3 && !prev.out3) {
      if (!in1 || !this._cmd) bad = 'bật OT#(3) khi PLC chưa cấp lệnh (IN#(1) = OFF)';
      else if (this._cmd.answered) bad = 'bật OT#(3) hai lần trong một lệnh';
      else {
        this._cmd.answered = true;
        if (this._cmd.subject.work) {
          const why = y.tool.isHolding ? 'tool còn đang giữ vật' : this._unfinished(this._cmd.subject);
          if (why) bad = `báo OT#(3) = DONE nhưng ${why}`;
          else this._count(this._cmd.subject);
        }
      }
    } else if (!out3 && prev.out3 && in1) bad = 'tắt OT#(3) khi PLC chưa hạ lệnh (IN#(1) vẫn ON)';
    prev.in1 = in1;
    prev.out3 = out3;
    return bad;
  }

  _conservation() {
    const { model } = this.sim;
    const errors = model.validate();
    if (errors.length) return `cellModel không nhất quán: ${errors[0]}`;
    const s = model.stats;
    let alive = 0;
    for (const p of model.products.values()) if (p.kind === 'body' && p.owner.kind !== OWNER.IN_BIN) alive++;
    if (s.discarded > 0) return `${s.discarded} thân bị mất khỏi ô`;
    return s.spawned === s.ngBinned + s.okPacked + alive ? '' : 'không bảo toàn vật';
  }

  /** @returns {string} tình huống còn thiếu, '' nếu đủ */
  _missingCoverage() {
    const w = this.work;
    if (this.robotId === 'R1') {
      if (!w.ok) return 'chưa lần nào chuyển thân OK';
      return w.ng ? '' : 'chưa lần nào xử lý thân NG';
    }
    if (this.robotId === 'R4') return w.slots.size === CARTON_SLOTS ? '' : `mới xếp ${w.slots.size}/${CARTON_SLOTS} ô thùng`;
    return w.done >= DEPLOY.MIN_WORK ? '' : `mới làm ${w.done}/${DEPLOY.MIN_WORK} lần`;
  }
}
