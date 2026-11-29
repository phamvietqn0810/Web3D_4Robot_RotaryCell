// Chuyển động của job NGƯỜI DÙNG trên một bộ điều khiển YRC (Model thuần): gắn bộ thông dịch riêng cho TEST / PLAY,
// HOLD, bước FWD / BWD và bước nội suy CÓ CHẶN. Các phương thức này được gắn vào YRC (xem cuối yrc.js).
// Có chặn = quỹ đạo hình học giữ nguyên, chỉ co giãn THỜI GIAN để TCP ≤ tcpLimit (TEACH) và không khớp nào quá tốc
// độ tối đa; khớp mới chỉ được đặt khi TCP còn trong vùng AABB ⇒ không bao giờ tạo ZONE VIOLATION.
import { violation } from '../kinematics/limits.js';
import { sampleMotion } from './inform/motion.js';
import { ERR } from './inform/interpreter.js';

const MAX_SHRINK = 8;
const MARGIN = 0.999;       // thu nhỏ dư một chút để hội tụ nhanh

/**
 * @param {import('./yrc.js').YRC} yrc
 * @param {{kind:string, m:object, t:number, duration:number, guard:{tcpLimit:number|null}}} c
 * @param {number} dt bước mô phỏng (s)
 * @param {number[]} cand vùng nhớ tạm cho khớp ứng viên
 * @returns {{ok:boolean, done?:boolean, reason?:string, zone?:boolean}}
 */
function advanceGuarded(yrc, c, dt, cand) {
  const here = yrc.getTcp();
  const limit = c.guard.tcpLimit;
  const { maxSpeed } = yrc.lim;
  let step = dt;
  let t = 0;
  for (let k = 0; k < MAX_SHRINK; k++) {
    t = Math.min(c.t + step, c.duration);
    if (!sampleMotion(c, t, cand)) return { ok: false, reason: `IK ${c.m.lastError} giữa đường đi` };
    let over = 0;
    for (let i = 0; i < cand.length; i++) over = Math.max(over, Math.abs(cand[i] - yrc.q[i]) / (maxSpeed[i] * dt));
    if (limit !== null) {
      const f = yrc.kin.fk(cand);
      over = Math.max(over, Math.hypot(f.x - here.x, f.y - here.y, f.z - here.z) / (limit * dt));
    }
    if (over <= 1 + 1e-9) break;
    step *= MARGIN / over;
  }
  if (violation(cand, yrc.lim) !== -1) return { ok: false, reason: 'khớp vượt giới hạn' };
  if (!yrc.tcpInZone(yrc.kin.fk(cand))) {
    return { ok: false, zone: true, reason: `đã dừng trước khi TCP ra ngoài vùng của ${yrc.id}` };
  }
  for (let i = 0; i < cand.length; i++) yrc.q[i] = cand[i];
  c.t = t;
  return { ok: true, done: t >= c.duration };
}

export const USER_MOTION = {
  // ───────────── Lượt chạy TEST / PLAY ─────────────

  /**
   * Gắn bộ thông dịch riêng cho job người dùng. Bộ thông dịch của chu trình được cất nguyên trạng.
   * @param {Object<string,object>} jobs
   * @param {{tcpLimit:number|null}} guard tcpLimit (m/s): trần tốc độ TCP ở TEACH; chuyển động ra khỏi vùng bị chặn
   */
  attachRun(jobs, guard) {
    if (this.run) this.detachRun();
    this.run = { guard, base: this.interp, baseMotion: this._motion, parked: null };
    this._motion = null;
    this.runHeld = false;
    this.interp = this._makeInterp(jobs);
    return this.interp;
  },

  detachRun() {
    if (!this.run) return;
    this.interp.stopPulses();
    this.interp = this.run.base;
    this._motion = this.run.baseMotion;
    this.run = null;
    this.runHeld = false;
  },

  /** HOLD lượt chạy: khớp đứng yên ngay; quỹ đạo đang dở được cất để chạy tiếp đúng chỗ. */
  holdRun() {
    if (!this.run || this.runHeld) return;
    this.run.parked = this._motion;
    this._motion = null;
    this.runHeld = true;
  },

  releaseRun() {
    if (!this.run || !this.runHeld) return;
    this.cancelJog();
    this._motion = this.run.parked;
    this.run.parked = null;
    this.runHeld = false;
  },

  // ───────────── Bước FWD / BWD ─────────────

  /**
   * Chạy một quỹ đạo đã dựng sẵn (inform/motion.js) ở chế độ có chặn.
   * @returns {{ok:boolean, reason?:string}}
   */
  startStep(motion, guard) {
    if (this.fault) return { ok: false, reason: 'robot đang báo lỗi' };
    if (!this.servoOn) return { ok: false, reason: 'servo đang OFF' };
    if (this._motion || this._jog) return { ok: false, reason: 'robot đang chuyển động' };
    this.jogMessage = null;
    motion.guard = guard;
    this._motion = motion;
    return { ok: true };
  },

  /** Dừng bước FWD / BWD (quỹ đạo giữ nguyên để giữ tiếp thì đi nốt). */
  stopStep(motion) {
    if (this._motion === motion) this._motion = null;
  },

  isMoving(motion) {
    return this._motion === motion;
  },

  /** Một bước của chuyển động có chặn; lỗi chỉ dừng job người dùng, không đặt yrc.fault. */
  _advanceChecked(dt, c) {
    const r = advanceGuarded(this, c, dt, this._cand);
    if (r.ok) {
      if (r.done) this._motion = null;
      return;
    }
    this._motion = null;
    if (this.run && !this.runHeld) this.interp.abort(r.zone ? ERR.ZONE_BLOCKED : ERR.MOVE_FAILED, r.reason);
    else this.jogMessage = r.reason;
  },
};
