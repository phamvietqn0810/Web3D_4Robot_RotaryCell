// PLC MP3300 (Model thuần, KHÔNG THREE/DOM): máy trạng thái điều phối toàn dây chuyền (CLAUDE.md §6.3).
// Giao tiếp: bus I/O (ioMap) + IN#/OT# của 4 YRC; điều khiển băng tải/camera/mâm/băng tải ra qua các model.
//
//   Trạng thái:  IDLE ─START→ RUN ─STOP→ STOPPING ─xong chu kỳ→ IDLE ;  mọi trạng thái ─E-STOP→ ESTOP ─RESET→ IDLE(đóng băng)
//   Chu kỳ (phase): SETUP → WORK → INDEX → RELEASE → SETUP …
//     SETUP  tính WORK flag → IN#(2)/IN#(3)/IN#(4) cho từng robot, chờ camera/thùng nếu cần
//     WORK   cấp DO_10…13 (IN#(1)=1); chờ DI_12 (cả 4 OT#(3)) + canIndex()
//     INDEX  DO_01 → mâm quay 90° (T_INDEX) → DI_13
//     RELEASE hạ DO_10…13; chờ cả 4 robot hạ OT#(3) → hết một chu kỳ
import { ROBOT_IDS, OUTFEED } from '../config.js';
import { computeWork, leadAtP1 } from './workFlags.js';
import { canIndex, canStart, startBlockReason } from './interlocks.js';

export const PLC_STATE = Object.freeze({ IDLE: 'IDLE', RUN: 'RUN', STOPPING: 'STOPPING', ESTOP: 'ESTOP' });
export const PHASE = Object.freeze({ SETUP: 'SETUP', WORK: 'WORK', INDEX: 'INDEX', RELEASE: 'RELEASE' });

const FEED_DISTANCE = OUTFEED.c4.x - OUTFEED.spawnX;   // m — từ điểm sinh thùng tới C4
const EXIT_SENSOR_PULSE = 0.3;                         // s — DI_15 giữ khi thùng ra tới cuối băng
const ALARM_MAX = 200;                                 // số báo động giữ lại trong lịch sử

export class PLC {
  /**
   * @param {{io:import('./ioMap.js').IoMap, model:object, table:object, infeed:object, outfeed:object,
   *          yrcs:Object<string,import('./yrc.js').YRC>}} deps
   */
  constructor({ io, model, table, infeed, outfeed, yrcs }) {
    this.io = io;
    this.model = model;
    this.table = table;
    this.infeed = infeed;
    this.outfeed = outfeed;
    this.yrcs = yrcs;

    this.state = PLC_STATE.IDLE;
    this.phase = PHASE.SETUP;
    this.frozen = false;          // đóng băng chuyển động (sau E-Stop cho tới khi Start lại)
    this.remote = true;           // khoá chế độ của Pendant ở REMOTE; false (TEACH/PLAY) ⇒ PLC không được START
    this._estopOutsideCycle = false;   // E-Stop xảy ra khi đang TEACH/PLAY: không có chu kỳ dở để "chạy tiếp"
    this.alarm = null;           // báo động chốt (ZONE VIOLATION…); xóa bằng RESET
    this.blockReason = null;      // lý do SETUP đang chờ
    this.alarms = [];             // lịch sử báo động { t, msg }
    this.cycles = 0;              // số chu kỳ index hoàn tất
    this.cycleTimes = [];         // s — thời gian mỗi chu kỳ (từ SETUP tới hết RELEASE)
    this.time = 0;
    this.flags = null;
    this._cycleStart = 0;
    this._indexCount = 0;
    this._exitPulse = 0;
    this._cartonShipped = model.stats.cartonsShipped;
  }

  get running() {
    return this.state === PLC_STATE.RUN || this.state === PLC_STATE.STOPPING;
  }

  /** Chốt báo động và dừng khẩn (zoneGuard, lỗi robot…). Giống E-Stop: cần RESET. */
  latchAlarm(msg) {
    if (this.alarm) return;
    this.alarm = msg;
    this.logAlarm(msg);
    this._enterEstop();
    this._writeTower();           // đèn đỏ ngay, không chờ vòng quét kế
  }

  /** Ghi lịch sử báo động/cảnh báo (không chốt E-Stop): UDP TIMEOUT, START bị chặn… */
  logAlarm(msg) {
    this.alarms.push({ t: this.time, msg });
    if (this.alarms.length > ALARM_MAX) this.alarms.shift();
  }

  _enterEstop() {
    if (this.state !== PLC_STATE.ESTOP) this._estopOutsideCycle = !this.remote;
    this.state = PLC_STATE.ESTOP;
    this.frozen = true;
    for (const id of ROBOT_IDS) this.yrcs[id].hold();
  }

  /** Một vòng quét PLC (mỗi SIM_DT). */
  update(dt) {
    const io = this.io;
    this.time += dt;
    io.time = this.time;
    this._readInputs(dt);

    // E-STOP (NC: DI_02 = 0) hoặc báo động robot ⇒ dừng khẩn ngay trong vòng quét này.
    if (io.get('DI_02') === 0 && this.state !== PLC_STATE.ESTOP) this._enterEstop();
    const robotFault = ROBOT_IDS.find((id) => this.yrcs[id].fault);
    if (robotFault) this.latchAlarm(this.yrcs[robotFault].fault);

    if (this.state === PLC_STATE.ESTOP) {
      this._estopScan();
    } else {
      this._operatorScan();
      if (this.running) this._cycleScan();
      this._processScan();
    }
    this._writeTower();
    io.endScan();
  }

  // ───────────── Đầu vào ─────────────

  _readInputs(dt) {
    const io = this.io;
    io.set('DI_11', this.infeed.sensorActive);
    const lead = leadAtP1(this.model);
    io.set('DI_10', !!lead && lead.inspected);
    io.set('DI_13', !this.table.isMoving);
    io.set('DI_14', this.outfeed.di14);
    io.set('DI_12', ROBOT_IDS.every((id) => this.yrcs[id].out[3]));
    // DI_15: thùng vừa ra tới cuối băng (giữ ngắn).
    if (this.model.stats.cartonsShipped !== this._cartonShipped) {
      this._cartonShipped = this.model.stats.cartonsShipped;
      this._exitPulse = EXIT_SENSOR_PULSE;
    }
    this._exitPulse = Math.max(0, this._exitPulse - dt);
    io.set('DI_15', this._exitPulse > 0);
  }

  // ───────────── E-STOP / RESET ─────────────

  _estopScan() {
    const io = this.io;
    for (const n of ['DO_00', 'DO_01', 'DO_02', 'DO_03', 'DO_08']) io.set(n, 0);
    io.set('DO_06', 1);
    // Nhả E-Stop (DI_02 = 1) + RESET ⇒ về IDLE, vẫn đóng băng tới khi Start lại (giữ nguyên trạng thái chu kỳ).
    if (io.get('DI_02') === 1 && io.rose('DI_03')) {
      this.alarm = null;
      this.state = PLC_STATE.IDLE;
      // E-Stop lúc đang dạy: bỏ đóng băng để Pendant jog tiếp được; START sau đó vẫn kiểm HOME như bình thường.
      if (this._estopOutsideCycle) {
        this.frozen = false;
        for (const id of ROBOT_IDS) this.yrcs[id].resume();
      }
    }
  }

  // ───────────── START / STOP ─────────────

  _operatorScan() {
    const io = this.io;
    if (this.state === PLC_STATE.IDLE && io.rose('DI_00') && !this.remote) {
      this.logAlarm('START bị chặn: Pendant đang ở TEACH/PLAY — gạt về REMOTE');
    } else if (this.state === PLC_STATE.IDLE && io.rose('DI_00') && io.get('DI_04') === 1) {
      const resume = this.frozen;          // tiếp tục sau E-Stop: không cần HOME
      if (resume || canStart({ io, yrcs: this.yrcs, alarm: this.alarm })) {
        this.state = PLC_STATE.RUN;
        this.frozen = false;
        if (resume) for (const id of ROBOT_IDS) this.yrcs[id].resume();
        else this._cycleStart = this.time;
      } else if (!this.alarm) {
        this.logAlarm(startBlockReason(this.yrcs));
      }
    }
    if (this.state === PLC_STATE.RUN && io.rose('DI_01')) this.state = PLC_STATE.STOPPING;
  }

  // ───────────── Chu kỳ ─────────────

  _cycleScan() {
    const io = this.io;
    switch (this.phase) {
      case PHASE.SETUP:
        if (this.state === PLC_STATE.STOPPING) this.state = PLC_STATE.IDLE;   // STOP khi chưa bắt đầu chu kỳ: dừng luôn
        else this._setup();
        break;
      case PHASE.WORK:
        if (io.get('DI_12') === 1 && canIndex({ io, yrcs: this.yrcs, table: this.table, frozen: this.frozen, alarm: this.alarm })) {
          if (this.state === PLC_STATE.STOPPING) {
            this.phase = PHASE.RELEASE;     // STOP: hoàn tất chu kỳ hiện tại, KHÔNG index thêm
          } else {
            this.phase = PHASE.INDEX;
            this._indexCount = this.table.count;
            this.table.index();
          }
        }
        break;
      case PHASE.INDEX:
        if (this.table.count > this._indexCount && !this.table.isMoving) {
          this.phase = PHASE.RELEASE;
        }
        break;
      case PHASE.RELEASE:
        for (const [i, id] of ROBOT_IDS.entries()) {
          io.set(`DO_1${i}`, 0);
          this.yrcs[id].in[1] = false;
          this.yrcs[id].in[2] = false;
        }
        if (ROBOT_IDS.every((id) => !this.yrcs[id].out[3] && this.yrcs[id].isHome())) this._endCycle();
        break;
      default: break;
    }
    io.set('DO_01', this.phase === PHASE.INDEX);   // lệnh index giữ suốt pha INDEX
  }

  _setup() {
    const f = computeWork(this.model, this.table, this.outfeed);
    // Chờ camera chấm xong thân ở P1; chờ thùng khi R4 có thành phẩm mà chưa có ô trống tại C4.
    if (f.lead && !f.lead.inspected) { this.blockReason = 'WAIT_CAMERA'; return; }
    if (f.R4.pending && !f.R4.work) { this.blockReason = 'WAIT_CARTON'; return; }
    this.blockReason = null;
    this.flags = f;
    // Điểm gắp / đặt động của R1 theo kết quả ảnh (CLAUDE.md §6.4.1); không có kết quả ảnh ⇒ điểm nhà máy.
    const vision = f.lead && f.lead.vision;
    this.yrcs.R1.setVisionPick(vision && vision.plan && vision.plan.ok ? vision.plan : null);
    for (const [i, id] of ROBOT_IDS.entries()) {
      const y = this.yrcs[id];
      y.in[2] = f[id].work;
      y.in[3] = id === 'R1' ? f.R1.ng : (id === 'R4' ? (f.R4.slot & 1) === 1 : false);
      y.in[4] = id === 'R4' ? (f.R4.slot & 2) === 2 : false;
      y.in[1] = true;
      this.io.set(`DO_1${i}`, 1);
    }
    this.phase = PHASE.WORK;
  }

  _endCycle() {
    this.cycles++;
    this.yrcs.R1.resetVisionPick();           // hết chu kỳ: điểm động về giá trị nhà máy (R/T/Y/U, sandbox dùng điểm danh định)
    this.cycleTimes.push(this.time - this._cycleStart);
    this._cycleStart = this.time;
    this.phase = PHASE.SETUP;
    if (this.state === PLC_STATE.STOPPING) this.state = PLC_STATE.IDLE;
  }

  // ───────────── Băng tải vào, camera, băng tải ra (chạy song song với chu kỳ) ─────────────

  _processScan() {
    const io = this.io;
    const run = this.running;
    // Băng tải vào: chạy tới khi cảm biến DI_11 bị che.
    const beltOn = run && io.get('DI_11') === 0;
    io.set('DO_00', beltOn);
    this.infeed.running = beltOn;
    // Camera: thân dừng tại P1 chưa chấm → trigger DO_08, kết quả sau T_VISION (DI_10).
    // Chỉ chụp khi R1 ở HOME: cánh tay đang lùi khỏi P1 sẽ che ống kính (HOME nằm ngoài vùng nhìn của camera).
    if (run && io.get('DI_11') === 1 && !this.infeed.visionBusy && this.yrcs.R1.isHome()) {
      const lead = leadAtP1(this.model);
      if (lead && !lead.inspected) this.infeed.startInspection();
    }
    io.set('DO_08', this.infeed.visionBusy);
    this._outfeedScan(run);
  }

  _outfeedScan(run) {
    const io = this.io;
    const o = this.outfeed;
    let feed = false;
    if (run) {
      const c = o.carton();
      const r4 = this.yrcs.R4;
      // Thùng đủ 4 và R4 đã rời khỏi thùng (ở HOME) ⇒ đưa thùng ra.
      if (c && c.isFull && !o.dispatching && r4.isHome()) {
        o.release();
      }
      // Cấp thùng rỗng: chưa có thùng nào, hoặc thùng cũ đã đi đủ xa.
      const list = this.model.cartonList();
      if (list.length === 0) {
        feed = !!o.spawnCarton();
        o.running = true;
      } else if (o.dispatching && list.length === 1 && list[0].x >= OUTFEED.exitX - FEED_DISTANCE + 1e-3) {
        feed = !!o.spawnCarton();
      }
    }
    io.set('DO_03', feed);
    io.set('DO_02', run && o.running);
  }

  _writeTower() {
    const io = this.io;
    io.set('DO_04', this.state === PLC_STATE.RUN || this.state === PLC_STATE.STOPPING);
    io.set('DO_05', this.state === PLC_STATE.IDLE);
    io.set('DO_06', this.state === PLC_STATE.ESTOP);
  }
}
