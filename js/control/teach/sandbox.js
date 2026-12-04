// Bảng thử cho job người dùng (Model thuần): công tắc ảo I4…I7 (IN#5…8), đèn Q4…Q7 (OT#5…8), cấp / dọn vật khi ô
// đang rảnh (PLC IDLE) và "bài học" khi thả vật sai chỗ. Dùng lại DebugSetup nên mọi vật đi đúng chuỗi chuyển chủ
// hợp lệ của CellModel.
import { INFEED, FIXTURES, OUTFEED, PANEL_IO, SANDBOX, TOOLING, ROBOT_IDS, TCP_Z_MM, WORK_Y, stationPoint } from '../../config.js';
import { MM } from '../../utils/math.js';
import { leadAtP1 } from '../workFlags.js';

const ok = (message) => ({ ok: true, message });

/** Điểm mà TCP phải rời xa trước khi vật mới được cấp (điểm gắp, tại cao độ gắp). */
const pickSpot = (x, z, zMm) => ({ x, y: WORK_Y + zMm * MM, z });
const SPOTS = Object.freeze({
  R1: pickSpot(INFEED.p1.x, INFEED.p1.z, TCP_Z_MM.R1_PICK),
  R2: pickSpot(FIXTURES.lidMagazine.x, FIXTURES.lidMagazine.z, TCP_Z_MM.LID_PICK),
  R4: pickSpot(stationPoint('S4').x, stationPoint('S4').z, TCP_Z_MM.R4_PICK),
});

/** Giải thích vì sao vật bị thả sai chỗ. @param {{kind:string,isNG:boolean,hasLid:boolean}} item */
export function dropLesson(item) {
  const head = `Thả vật sai chỗ (không có vị trí đỡ trong ${TOOLING.snapRadius / MM} mm)`;
  let why;
  if (item.kind === 'lid') why = 'nắp chỉ đặt được lên thân CHƯA có nắp đang nằm trong nest (S2)';
  else if (item.isNG) why = 'thân NG chỉ được vào thùng phế (P032), không bao giờ lên mâm';
  else if (item.hasLid) why = 'thành phẩm chỉ đặt được vào ô thùng còn trống tại C4 hoặc nest trống';
  else why = 'thân OK chỉ đặt được vào nest trống (S1: P022); thùng phế chỉ nhận thân NG';
  return `${head}: ${why}. Vật bị loại khỏi ô.`;
}

export class Sandbox {
  /**
   * @param {{model:object, infeed:object, yrcs:Object<string,object>, setup:import('../debugSetup.js').DebugSetup,
   *   pendant:import('./pendantModel.js').PendantModel, idleStatus:()=>{ok:boolean,reason?:string}}} deps
   */
  constructor({ model, infeed, yrcs, setup, pendant, idleStatus }) {
    this.model = model;
    this.infeed = infeed;
    this.yrcs = yrcs;
    this.setup = setup;
    this.pendant = pendant;
    this.idleStatus = idleStatus;
    this.switches = Object.fromEntries(Object.keys(PANEL_IO.IN).map((name) => [name, false]));
    this.autoSupply = false;            // tool gắp vật đi ⇒ tự cấp vật mới
    this.autoClearS1 = false;           // R1 gắp thân mới ⇒ dọn thân cũ ở Ô1 (mâm không index khi chạy thử)
    this.lessons = [];                  // [{robot, text}] mới nhất ở đầu
    this.version = 0;
    this._pending = new Map();          // robot → việc cấp vật đang chờ TCP rời điểm gắp
    this._tcp = { x: 0, y: 0, z: 0 };
    for (const id of ROBOT_IDS) {
      yrcs[id].tool.events.on('grabbed', () => this._onGrab(id));
      yrcs[id].tool.events.on('dropFault', (item) => this._onDrop(id, item));
    }
  }

  _changed() {
    this.version++;
  }

  // ───────────── Công tắc & đèn ảo ─────────────

  /** Một bảng công tắc chung: nối vào IN# của cả 4 bộ điều khiển (PLC chỉ dùng IN#1…4). */
  setSwitch(name, on) {
    if (!Object.hasOwn(PANEL_IO.IN, name)) throw new Error(`Công tắc không tồn tại: ${name}`);
    this.switches[name] = !!on;
    for (const id of ROBOT_IDS) this.yrcs[id].in[PANEL_IO.IN[name]] = !!on;
    if (name === SANDBOX.NG_SWITCH) this._syncP1();
    this.pendant.enable.touch();
    this._changed();
  }

  /** Đèn Q4…Q7 của một robot. */
  lamp(robotId, name) {
    return this.yrcs[robotId].out[PANEL_IO.OUT[name]];
  }

  /** Thân đang chờ ở P1 luôn khớp công tắc I7 (model từ chối thân OK vào thùng phế và thân NG lên mâm). */
  _syncP1() {
    if (!this.idleStatus().ok) return;
    const body = leadAtP1(this.model);
    if (!body) return;
    this.model.setNG(body, this.switches[SANDBOX.NG_SWITCH]);   // vẽ lại lỗi trên mặt thân cho khớp
    body.inspected = true;
  }

  // ───────────── Cấp / dọn vật (chỉ khi ô rảnh) ─────────────

  _run(label, fn) {
    const st = this.idleStatus();
    if (!st.ok) return this._refuse(`${label}: chỉ làm được khi ô rảnh — ${st.reason}`);
    try {
      const message = fn();
      this.pendant.say('info', message);
      this._changed();
      return ok(message);
    } catch (e) {
      return this._refuse(`${label}: ${e.message}`);
    }
  }

  _refuse(reason) {
    return this.pendant.refuse(reason);
  }

  /** Cấp một thân tại P1. Bỏ trống `ng` ⇒ theo công tắc I7. */
  supplyBody(ng = this.switches[SANDBOX.NG_SWITCH]) {
    return this._run('Cấp thân tại P1', () => {
      if (!leadAtP1(this.model)) {
        const waiting = this.model.beltBodies()[0];      // thân đang trên đường tới: đưa tới cữ chặn thay vì sinh đè
        if (waiting) waiting.x = INFEED.p1.x;
      }
      this.setup.prepareP1(!!ng);
      this.infeed.refreshSensor();
      return `Đã cấp thân ${ng ? 'NG' : 'OK'} tại P1`;
    });
  }

  clearS1() {
    return this._run('Dọn S1', () => {
      this.setup.prepareS1();
      return 'Nest ở Ô1 đã trống';
    });
  }

  /** Thân trần ở Ô2 (nắp luôn sẵn ở khay LP). */
  prepareS2() {
    return this._run('Chuẩn bị S2', () => {
      this.setup.prepareS2();
      return 'Ô2 đã có thân chưa nắp';
    });
  }

  /** Thành phẩm ở Ô4 và một thùng còn ô trống đứng tại C4. */
  prepareS4() {
    return this._run('Chuẩn bị S4', () => {
      const full = this._cartonAtFill();
      if (full && full.isFull) this.model.shipCarton(full.id);
      this.setup.prepareS4();
      return `Ô4 đã có thành phẩm, thùng tại ${OUTFEED.c4.x.toFixed(2)} m còn ô trống${full && full.isFull ? ' (đã thay thùng đầy)' : ''}`;
    });
  }

  _cartonAtFill() {
    for (const c of this.model.cartons.values()) if (c.atFill) return c;
    return null;
  }

  setAutoSupply(on) {
    this.autoSupply = !!on;
    if (!on) this._pending.clear();
    this._changed();
  }

  setAutoClearS1(on) {
    this.autoClearS1 = !!on;
    this._changed();
  }

  // ───────────── Tự cấp / tự dọn ─────────────

  _onGrab(robotId) {
    if (!this.idleStatus().ok) return;          // PLC đang chạy: ô do PLC cấp vật
    if (robotId === 'R1' && this.autoClearS1) this._pending.set('S1', { robot: 'R1', run: () => this.clearS1() });
    if (!this.autoSupply || !SPOTS[robotId]) return;
    const run = {
      R1: () => this.supplyBody(),
      R2: () => this.prepareS2(),
      R4: () => this.prepareS4(),
    }[robotId];
    this._pending.set(robotId, { robot: robotId, spot: SPOTS[robotId], run });
  }

  /** Gọi mỗi bước mô phỏng sau khi 4 robot đã đi. */
  update() {
    if (!this._pending.size) return;
    if (!this.idleStatus().ok) {
      this._pending.clear();
      return;
    }
    for (const [key, job] of this._pending) {
      if (job.spot) {
        const t = this.yrcs[job.robot].getTcpWorld(this._tcp);
        if (Math.hypot(t.x - job.spot.x, t.y - job.spot.y, t.z - job.spot.z) < SANDBOX.CLEAR_DIST) continue;
      }
      this._pending.delete(key);
      job.run();
    }
  }

  // ───────────── Bài học ─────────────

  _onDrop(robotId, item) {
    if (this.pendant.mode === 'REMOTE') return;
    const text = dropLesson(item);
    this.lessons.unshift({ robot: robotId, text });
    if (this.lessons.length > SANDBOX.LESSON_MAX) this.lessons.pop();
    this.pendant.say('warn', `${robotId}: ${text}`, 'DROP_FAULT');
    this._changed();
  }
}
