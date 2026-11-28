// Chuyển động tay của Teach Pendant (Model thuần): phím trục đang giữ, bước INCH, giữ-để-đi (Work Home Pos,
// dựng tool thẳng xuống). PendantModel quyết định CÓ ĐƯỢC chạy hay không (host.motionGate); lớp này chỉ lo ĐI THẾ NÀO.
import { TEACH } from '../../config.js';
import { MM, DEG } from '../../utils/math.js';
import { BASE_FRAME, toolFrame, addAxisDirection } from '../../kinematics/frames.js';
import { violation } from '../../kinematics/limits.js';
import { stepJoint, stepToward, stepCartesian, cartesianReady, toolDownTarget } from './manualJog.js';

const ok = () => ({ ok: true });
const SCALE_DONE = 1 - 1e-6;

export class JogController {
  /** @param {import('./pendantModel.js').PendantModel} host */
  constructor(host) {
    this.host = host;
    this._held = new Map();      // "trục:dấu" → { axis, dir } đang giữ
    this._inch = null;           // bước INCH đang đi dở
    this._goto = null;           // { kind:'HOME'|'ALIGN'|'POINT', q, label } — giữ để đi
  }

  get active() {
    return this._held.size > 0 || this._inch !== null || this._goto !== null;
  }

  /**
   * Nhấn (giữ) phím trục. Cấp INCH: mỗi lần nhấn đi đúng một bước.
   * @param {number} axis 0…5 (JOINT: J1…J6 · Descartes: X, Y, Z, Rx, Ry, Rz)
   * @param {1|-1} dir
   */
  press(axis, dir) {
    const h = this.host;
    const gate = h.motionGate();
    if (gate) return h.refuse(gate);
    const key = h.axisKeys()[axis];
    if (!key || key.locked) return h.refuse(key ? `${key.label}: ${key.reason}` : 'Trục không tồn tại');
    if (h.coord !== 'JOINT') {
      const ready = cartesianReady(h.yrc);
      if (!ready.ok) return h.refuse(`${h.coord}: ${ready.reason}`);
    }
    h.enable.touch();
    h.say('info', '');
    this._goto = null;
    if (h.speed !== 'INCH') this._held.set(`${axis}:${dir}`, { axis, dir });
    else if (!this._inch) return this._startInch(axis, dir);
    return ok();
  }

  release(axis, dir) {
    if (!this._held.delete(`${axis}:${dir}`)) return;
    this.host.enable.touch();
    if (!this._held.size) this.host.yrc.cancelJog();
  }

  /** Quên mọi chuyển động đang yêu cầu (không đụng tới yrc). */
  clear() {
    this._held.clear();
    this._inch = null;
    this._goto = null;
  }

  _startInch(axis, dir) {
    const h = this.host;
    const y = h.yrc;
    if (h.coord === 'JOINT') {
      const q = y.q.slice();
      const slide = y.lim.kinds[axis] === 'p';
      q[axis] += dir * (slide ? TEACH.INCH.linear_mm * MM : TEACH.INCH.angle_deg * DEG);
      if (violation(q, y.lim) !== -1) return h.refuse(`J${axis + 1} đã tới giới hạn khớp`);
      this._inch = { kind: 'joint', q };
    } else {
      const rest = this._direction([{ axis, dir }]);
      for (const k of ['x', 'y', 'z']) rest[k] *= TEACH.INCH.linear_mm * MM;
      rest.yaw *= TEACH.INCH.angle_deg * DEG;
      this._inch = { kind: 'cart', rest };
    }
    return ok();
  }

  /**
   * Giữ để đi tới Work Home Pos ('HOME'), dựng tool thẳng xuống ('ALIGN') hoặc tới một điểm P### ('POINT', MOVJ).
   * Buông = stopGoto().
   * @param {'HOME'|'ALIGN'|'POINT'} kind
   * @param {{pose:{x:number,y:number,z:number,yaw:number}, label:string}} [point] đích của 'POINT' (BF, m, rad)
   */
  startGoto(kind, point = null) {
    const h = this.host;
    const gate = h.motionGate();
    if (gate) return h.refuse(gate);
    const y = h.yrc;
    if (kind === 'ALIGN' && y.cfg.dof !== 6) return h.refuse('SCARA: tool luôn thẳng đứng');
    let q;
    if (kind === 'POINT') {
      const r = y.kin.ik(point.pose, { ok: false, error: null, q: y.q.slice() });   // gợi ý = khớp hiện tại
      if (!r.ok) return h.refuse(`${point.label}: IK ${r.error}`);
      q = r.q.slice();
    } else q = kind === 'HOME' ? y.homeQ.slice() : toolDownTarget(y.q);
    const bad = violation(q, y.lim);
    if (bad !== -1) return h.refuse(`J${bad + 1} đích vượt giới hạn khớp — chỉnh J2/J3 trước`);
    this.clear();
    y.cancelJog();
    this._goto = { kind, q, label: point ? point.label : '' };
    h.enable.touch();
    h.say('info', {
      HOME: 'Đang về Work Home Pos (giữ phím)',
      ALIGN: 'Đang dựng tool thẳng xuống (giữ phím)',
      POINT: `FWD: đang MOVJ tới ${this._goto.label} (giữ phím)`,
    }[kind]);
    return ok();
  }

  stopGoto() {
    if (!this._goto) return;
    this._goto = null;
    this.host.yrc.cancelJog();
    this.host.enable.touch();
  }

  /** Một bước mô phỏng (chỉ gọi khi servo đang có điện ở TEACH). */
  step(dt) {
    if (this._goto) this._stepGoto(dt);
    else if (this._inch) this._stepInch(dt);
    else if (this._held.size) this._stepHeld(dt);
  }

  /** Dừng vì không đi tiếp được; người dùng phải nhấn lại phím. */
  _halt(reason) {
    this.clear();
    this.host.yrc.cancelJog();
    this.host.say('warn', `Jog dừng: ${reason}`);
  }

  _jointRates() {
    const r = this.host.rate;
    return this.host.yrc.lim.kinds.map((k) => (k === 'p' ? r.slide_mm_s * MM : r.joint_deg_s * DEG));
  }

  /** Hệ toạ độ Descartes hiện hành (TOOL đi theo yaw tool tức thời). */
  _frame() {
    const h = this.host;
    if (h.coord === 'TOOL') return toolFrame(h.yrc.getTcp());
    return h.coord === 'USER' ? h.frames.get(h.robotId) : BASE_FRAME;
  }

  /** Tổng hướng đơn vị (BF) của các phím; tịnh tiến được chuẩn hoá để đi chéo không nhanh hơn. */
  _direction(keys) {
    const frame = this._frame();
    const d = { x: 0, y: 0, z: 0, yaw: 0 };
    for (const k of keys) addAxisDirection(frame, k.axis, k.dir, d);
    const n = Math.hypot(d.x, d.y, d.z);
    for (const k of ['x', 'y', 'z']) d[k] = n > 1e-9 ? d[k] / n : 0;
    d.yaw = Math.sign(d.yaw);
    return d;
  }

  _stepHeld(dt) {
    const h = this.host;
    let r;
    if (h.coord === 'JOINT') {
      const rates = this._jointRates();
      const vel = rates.map(() => 0);
      for (const k of this._held.values()) vel[k.axis] += k.dir * rates[k.axis];
      r = stepJoint(h.yrc, vel, dt);
    } else {
      const d = this._direction(this._held.values());
      const v = h.rate.linear_mm_s * MM * dt;
      r = stepCartesian(h.yrc, { x: d.x * v, y: d.y * v, z: d.z * v, yaw: d.yaw * h.rate.yaw_deg_s * DEG * dt }, dt);
    }
    if (!r.ok) this._halt(r.reason);
  }

  _stepInch(dt) {
    const inch = this._inch;
    if (inch.kind === 'joint') {
      const r = stepToward(this.host.yrc, inch.q, this._jointRates(), dt);
      if (!r.ok) this._halt(r.reason);
      else if (r.done) this._inch = null;
      return;
    }
    // Bước 0.1 mm / 0.1° thường xong trong một bước servo; nếu phải thu nhỏ (gần kỳ dị) thì đi nốt ở bước sau.
    const r = stepCartesian(this.host.yrc, inch.rest, dt);
    if (!r.ok) { this._halt(r.reason); return; }
    if (r.scale >= SCALE_DONE) { this._inch = null; return; }
    for (const k of ['x', 'y', 'z', 'yaw']) inch.rest[k] *= 1 - r.scale;
  }

  _stepGoto(dt) {
    const r = stepToward(this.host.yrc, this._goto.q, this._jointRates(), dt);
    if (!r.ok) { this._halt(r.reason); return; }
    if (!r.done) return;
    this.host.say('info', {
      HOME: '✔ Đã tới Work Home Pos', ALIGN: '✔ Tool đã thẳng đứng', POINT: `✔ Đã tới ${this._goto.label}`,
    }[this._goto.kind]);
    this._goto = null;
  }
}
