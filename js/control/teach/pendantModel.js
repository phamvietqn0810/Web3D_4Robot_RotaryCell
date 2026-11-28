// Bộ lập trình cầm tay (Teach Pendant) của YRC1000micro — Model thuần (không DOM/Three), gắn MỘT robot mỗi lần.
//   REMOTE: PLC điều khiển như bình thường.  TEACH: vận hành tay.  PLAY: chạy job người dùng (Task 18).
//   Chỉ vào TEACH / PLAY khi PLC IDLE; khi đó plc.remote = false ⇒ START, AUTO DEMO, jog Tab 2, lệnh HSES bị khoá.
//   TEACH: servo có điện ⇔ SERVO ON READY  ∧  Enable Switch ở nấc giữa  ∧  không E-Stop.
// update(dt) phải chạy SAU vòng quét PLC và TRƯỚC yrc.step (đích jog đạt ngay trong bước).
import { ROBOT_IDS, TEACH } from '../../config.js';
import { DEG } from '../../utils/math.js';
import { FRAME_WARNING } from '../../kinematics/frames.js';
import { PLC_STATE } from '../plc.js';
import { EnableSwitch, ENABLE } from './enableSwitch.js';
import { UserFrames } from './userFrames.js';
import { JogController } from './jogController.js';
import { axisKeysFor, currentPosition } from './pendantDisplay.js';

export const MODE = Object.freeze({ TEACH: 'TEACH', PLAY: 'PLAY', REMOTE: 'REMOTE' });
export const COORDS = Object.freeze(['JOINT', 'BASE', 'TOOL', 'USER']);
export const SPEEDS = Object.freeze(['INCH', 'LOW', 'MED', 'HIGH']);
export const RUN_STATE = Object.freeze({ ESTOP: 'E-STOP', ALARM: 'ALARM', RUN: 'RUNNING', STOP: 'STOP' });

const SQUEEZE_TEXT = 'Enable Switch bóp mạnh — servo OFF; thả hết rồi giữ lại';

const ok = () => ({ ok: true });

export class PendantModel {
  /**
   * @param {{yrcs:object, plc:object, io:object, idleStatus:()=>{ok:boolean,reason?:string},
   *   onKeySwitch?:()=>void}} deps  idleStatus: PLC IDLE, không đóng băng, không có job chạy tay;
   *   onKeySwitch: gọi mỗi lần khoá chế độ đi qua ranh giới REMOTE (tắt mọi nguồn tự khởi động)
   */
  constructor({ yrcs, plc, io, idleStatus, onKeySwitch = null }) {
    this.yrcs = yrcs;
    this.plc = plc;
    this.io = io;
    this.idleStatus = idleStatus;
    this.onKeySwitch = onKeySwitch;
    this.robotId = ROBOT_IDS[0];
    this.mode = MODE.REMOTE;
    this.coord = COORDS[0];
    this.speed = 'LOW';
    this.highSpeed = false;
    this.ready = false;                                  // SERVO ON READY
    this.enable = new EnableSwitch({ doubleMs: TEACH.DOUBLE_SHIFT_MS, latchTimeout: TEACH.ENABLE_LATCH_TIMEOUT_S });
    this.message = { kind: 'info', text: '', code: null };
    this.frames = new UserFrames(ROBOT_IDS);
    this.jog = new JogController(this);
    this._savedServo = true;
    this._manualOut = new Set();                         // robot có OT# bị bật/tắt tay
    this._estopSeen = false;
    this.teaching = null;                                // dạy điểm & soạn job — teaching.js tự gắn vào
    this.sandbox = null;                                 // cấp vật chạy thử, công tắc ảo — sim.js gắn vào
  }

  get yrc() {
    return this.yrcs[this.robotId];
  }

  get estop() {
    return this.plc.state === PLC_STATE.ESTOP || this.io.get('DI_02') === 0;
  }

  /** Servo có điện theo chế độ. REMOTE: pendant không quản servo. */
  get servoPower() {
    if (this.mode === MODE.REMOTE || !this.ready || this.estop) return false;
    return this.mode === MODE.PLAY || this.enable.position === ENABLE.LIGHT;
  }

  get moving() {
    return this.jog.active;
  }

  get runState() {
    if (this.estop) return RUN_STATE.ESTOP;
    if (this.yrc.fault) return RUN_STATE.ALARM;
    return this.yrc.jogging || this.plc.running ? RUN_STATE.RUN : RUN_STATE.STOP;
  }

  /** Dòng thông báo của Pendant. */
  say(kind, text, code = null) {
    this.message = { kind, text, code };
  }

  /** Từ chối một thao tác kèm lý do hiển thị. */
  refuse(reason) {
    this.say('warn', reason);
    return { ok: false, reason };
  }

  // ───────────── Chế độ, robot, hệ toạ độ, tốc độ ─────────────

  setMode(mode) {
    if (!Object.values(MODE).includes(mode)) throw new Error(`Chế độ không tồn tại: ${mode}`);
    if (mode === this.mode) return ok();
    if (mode !== MODE.REMOTE) {
      const gate = this._entryGate();
      if (gate) return this.refuse(`Không vào được ${mode}: ${gate}`);
    }
    const leavingRemote = this.mode === MODE.REMOTE;
    this._dropAll();
    if ((leavingRemote || mode === MODE.REMOTE) && this.onKeySwitch) this.onKeySwitch();
    if (leavingRemote) {
      this._take();
      this.plc.remote = false;
    }
    this.mode = mode;
    if (mode === MODE.REMOTE) {
      this._giveBack();
      this._clearManualOutputs();
      this.plc.remote = true;
    } else {
      this._syncServo();
    }
    this.say('info', `Chế độ ${mode}`);
    return ok();
  }

  _entryGate() {
    if (this.plc.state !== PLC_STATE.IDLE) return `PLC đang ${this.plc.state} (chỉ vào khi IDLE)`;
    if (this.mode !== MODE.REMOTE) return '';
    const st = this.idleStatus();
    if (!st.ok) return st.reason;
    return ROBOT_IDS.some((id) => this.yrcs[id].jogging) ? 'còn robot đang di chuyển tay' : '';
  }

  setRobot(id) {
    if (!this.yrcs[id]) throw new Error(`Robot không tồn tại: ${id}`);
    if (id === this.robotId) return ok();
    const teaching = this.mode !== MODE.REMOTE;
    if (teaching) {
      this._dropAll();
      this._giveBack();
    }
    this.robotId = id;
    if (teaching) {
      this._take();
      this._syncServo();
    }
    this.say('info', `Pendant gắn ${id}`);
    return ok();
  }

  _take() {
    this._savedServo = this.yrc.servoOn;
    this.yrc.cancelJog();
  }

  _giveBack() {
    this.yrc.cancelJog();
    this.yrc.servoOn = this._savedServo;
  }

  /** Thả Enable, huỷ SERVO ON READY và mọi chuyển động (đổi chế độ / robot). */
  _dropAll() {
    this.enable.releaseAll();
    this.highSpeed = false;
    this.ready = false;
    this.releaseMotion();
  }

  setCoord(coord) {
    if (!COORDS.includes(coord)) throw new Error(`Hệ toạ độ không tồn tại: ${coord}`);
    this.releaseMotion();
    this.coord = coord;
    this.enable.touch();
  }

  /** Phím COORD: JOINT → BASE → TOOL → USER → JOINT. */
  nextCoord() {
    this.setCoord(COORDS[(COORDS.indexOf(this.coord) + 1) % COORDS.length]);
    return this.coord;
  }

  setSpeed(speed) {
    if (!SPEEDS.includes(speed)) throw new Error(`Cấp tốc độ không tồn tại: ${speed}`);
    if (speed === 'INCH' || this.speed === 'INCH') this.releaseMotion();
    this.speed = speed;
    this.enable.touch();
  }

  /** Phím FAST (+1) / SLOW (−1). */
  changeSpeed(delta) {
    const i = Math.min(SPEEDS.length - 1, Math.max(0, SPEEDS.indexOf(this.speed) + delta));
    this.setSpeed(SPEEDS[i]);
    return this.speed;
  }

  setHighSpeed(on) {
    this.highSpeed = !!on;
    this.enable.touch();
  }

  /** Thông số tốc độ đang áp dụng (INCH đi bước nhỏ với tốc độ cấp LOW). */
  get rate() {
    if (this.speed === 'INCH') return TEACH.SPEED.LOW;
    return this.highSpeed ? TEACH.SPEED.FAST : TEACH.SPEED[this.speed];
  }

  // ───────────── Servo & Enable Switch ─────────────

  servoOnReady() {
    if (this.mode === MODE.REMOTE) return this.refuse('REMOTE: servo do PLC / HSES điều khiển');
    if (this.estop) return this.refuse('E-STOP đang chốt — nhả E-STOP rồi RESET');
    this.ready = true;
    this.enable.touch();
    this.say('info', this.mode === MODE.TEACH ? 'SERVO ON READY — giữ Enable Switch để cấp servo' : 'SERVO ON');
    this._syncServo();
    return ok();
  }

  /** Sự kiện Enable Switch. Servo cập nhật NGAY (không đợi bước mô phỏng kế). */
  enableKey(down, tMs = 0) {
    if (down) {
      if (this.mode !== MODE.TEACH) return;
      this.enable.keyDown(tMs);
    } else this.enable.keyUp();
    this._afterEnable();
  }

  enableMouse(down) {
    if (down) {
      if (this.mode !== MODE.TEACH) return;
      this.enable.mouseDown();
    } else this.enable.mouseUp();
    this._afterEnable();
  }

  squeeze() {
    if (this.mode !== MODE.TEACH) return;
    this.enable.squeeze();
    this.say('warn', SQUEEZE_TEXT);
    this._afterEnable();
  }

  /** Mất focus cửa sổ / ẩn trang: coi như thả hết. */
  releaseAll() {
    this.enable.releaseAll();
    this.highSpeed = false;
    this.releaseMotion();
    this._syncServo();
  }

  toggleLatch() {
    if (!this.enable.latched) {
      if (this.mode !== MODE.TEACH) return this.refuse(`🔒 Giữ Enable chỉ dùng được ở TEACH (đang ${this.mode})`);
      if (this.estop) return this.refuse('E-STOP đang chốt');
    }
    if (!this.enable.toggleLatch()) return this.refuse('Enable Switch đang bóp mạnh — thả hết trước');
    this.say('info', this.enable.latched
      ? `🔒 Giữ Enable BẬT — tự nhả sau ${TEACH.ENABLE_LATCH_TIMEOUT_S} s không thao tác` : '🔒 Giữ Enable tắt');
    this._afterEnable();
    return ok();
  }

  _afterEnable() {
    if (this.enable.position === ENABLE.SQUEEZED) this.say('warn', SQUEEZE_TEXT);
    this._syncServo();
  }

  /** Đặt servo robot theo trạng thái pendant; mất điện ⇒ huỷ chuyển động ngay (khớp đứng yên). */
  _syncServo() {
    if (this.mode === MODE.REMOTE) return;
    const power = this.servoPower;
    this.yrc.servoOn = power;
    if (!power) this.releaseMotion();
  }

  // ───────────── Phím trục ─────────────

  /** Nhãn + trạng thái khoá của 6 hàng phím trục theo hệ toạ độ hiện tại. */
  axisKeys() {
    return axisKeysFor(this.yrc.cfg, this.coord, this.frames.get(this.robotId) !== null);
  }

  /** Lý do chưa được chạy tay, hoặc '' nếu được. */
  motionGate() {
    if (this.mode !== MODE.TEACH) return `Chỉ vận hành tay ở TEACH (đang ${this.mode})`;
    if (this.estop) return 'E-STOP đang chốt — nhả E-STOP rồi RESET';
    if (this.yrc.fault) return 'Robot đang báo lỗi';
    if (!this.ready) return 'Servo OFF — nhấn SERVO ON READY';
    if (!this.servoPower) return 'Servo OFF — giữ Enable Switch (Shift) hoặc bật 🔒 Giữ Enable';
    return '';
  }

  pressAxis(axis, dir) {
    return this.jog.press(axis, dir);
  }

  releaseAxis(axis, dir) {
    this.jog.release(axis, dir);
  }

  /** Giữ để đi: 'HOME' (Work Home Pos), 'ALIGN' (dựng tool thẳng xuống) hoặc 'POINT' (FWD tới P###). */
  startGoto(kind, point) {
    return this.jog.startGoto(kind, point);
  }

  stopGoto() {
    this.jog.stopGoto();
  }

  /** Dừng mọi chuyển động tay (không đụng tới jog của Tab 2 khi đang REMOTE). */
  releaseMotion() {
    this.jog.clear();
    if (this.mode !== MODE.REMOTE) this.yrc.cancelJog();
  }

  // ───────────── Bước mô phỏng ─────────────

  update(dt) {
    this._watchEstop();
    if (this.mode === MODE.REMOTE) return;
    if (this.enable.tick(dt, this.moving)) this.say('warn', `🔒 Giữ Enable tự nhả sau ${TEACH.ENABLE_LATCH_TIMEOUT_S} s không thao tác`);
    this._syncServo();
    if (this.mode === MODE.TEACH && this.servoPower) this.jog.step(dt);
  }

  _watchEstop() {
    const now = this.estop;
    if (now && !this._estopSeen && this.mode !== MODE.REMOTE) {
      this.ready = false;
      this.enable.unlatch();
      this._syncServo();
      this.say('error', 'E-STOP: servo OFF — nhả, RESET rồi nhấn SERVO ON READY lại', 'ESTOP');
    }
    this._estopSeen = now;
  }

  // ───────────── IN/OUT ─────────────

  /** Bật/tắt OT#(n) bằng tay (chỉ ở TEACH). */
  toggleOutput(n) {
    if (this.mode !== MODE.TEACH) return this.refuse('Chỉ bật/tắt OT# bằng tay ở TEACH');
    if (this.estop) return this.refuse('E-STOP đang chốt');
    const y = this.yrc;
    if (!(n >= 1 && n < y.out.length)) return this.refuse(`OT#(${n}) không tồn tại`);
    this.enable.touch();
    this._manualOut.add(this.robotId);
    this.say('info', `OT#(${n}) = ${y.out[n] ? 'OFF' : 'ON'}`);
    y.setOutput(n, !y.out[n]);                           // có thể phát dropFault ⇒ thông báo ghi đè
    return ok();
  }

  /** Về REMOTE: tắt các ngõ ra đã bật tay. Tool đang giữ vật thì GIỮ NGUYÊN (không tự thả) — START sẽ bị chặn. */
  _clearManualOutputs() {
    for (const id of this._manualOut) {
      const y = this.yrcs[id];
      for (let n = y.tool.isHolding ? 3 : 1; n < y.out.length; n++) if (y.out[n]) y.setOutput(n, false);
    }
    this._manualOut.clear();
  }

  // ───────────── User Frame & vị trí hiện tại ─────────────

  /** Ghi TCP hiện tại làm điểm ORG / XX / XY. */
  recordFramePoint(name) {
    if (this.mode !== MODE.TEACH) return this.refuse('Chỉ dạy điểm ở TEACH');
    this.frames.setPoint(this.robotId, name, this.yrc.getTcp());
    this.enable.touch();
    this.say('info', `Đã ghi ${name}`);
    return ok();
  }

  /** Tính User Frame từ 3 điểm. Lỗi ⇒ giữ nguyên khung cũ. @returns {{ok:boolean, error?:string, warnings?:string[]}} */
  buildFrame() {
    if (this.mode !== MODE.TEACH) return this.refuse('Chỉ tạo User Frame ở TEACH');
    const missing = this.frames.missing(this.robotId);
    if (missing.length) return this.refuse(`Thiếu điểm ${missing.join(', ')}`);
    this.releaseMotion();
    const r = this.frames.build(this.robotId);
    if (!r.ok) {
      this.say('error', `User Frame lỗi ${r.error}`, r.error);
      return { ok: false, error: r.error, reason: r.error };
    }
    if (r.warnings.includes(FRAME_WARNING.XY_NEGATIVE_SIDE)) {
      this.say('warn', 'XY nằm phía Y âm — khung vẫn giữ tay phải (Y_U = Z × X)', FRAME_WARNING.XY_NEGATIVE_SIDE);
    } else this.say('info', `✔ Đã tạo User Frame (θ = ${(r.frame.theta / DEG).toFixed(2)}°)`);
    return { ok: true, warnings: r.warnings };
  }

  clearFrame() {
    if (this.mode !== MODE.TEACH) return this.refuse('Chỉ xoá User Frame ở TEACH');
    this.releaseMotion();
    this.frames.clear(this.robotId);
    this.say('info', 'Đã xoá User Frame');
    return ok();
  }

  currentPosition() {
    return currentPosition(this.yrc, this.frames.get(this.robotId));
  }
}
