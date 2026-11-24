// Quỹ đạo: MOVJ (nội suy không gian khớp) và MOVL (đường thẳng TCP). Hàm/lớp thuần, thời gian mô phỏng.
// Profile hình thang đối xứng: gia tốc đều trong `accelTime`, đi đều, giảm tốc đều — vận tốc đầu/cuối = 0.
import { clamp, wrapAngle } from '../utils/math.js';

export const ACCEL_TIME_J = 0.15;   // s — thời gian tăng/giảm tốc của MOVJ
export const ACCEL_TIME_L = 0.10;   // s — thời gian tăng/giảm tốc của MOVL
export const YAW_RATE = 2 * Math.PI; // rad/s — tốc độ xoay yaw tối đa trong MOVL

/**
 * Profile chuẩn hoá s(t) ∈ [0,1] với tổng thời gian T và thời gian tăng tốc Ta.
 * Vận tốc đỉnh (chuẩn hoá) = 1/(T − Ta).
 */
export class TrapezoidProfile {
  constructor(T, Ta) {
    this.T = T;
    this.Ta = Math.min(Ta, T / 2);
    this.vpk = T > 0 ? 1 / (T - this.Ta) : 0;
  }

  /** s(t): 0 → 1. */
  s(t) {
    const { T, Ta, vpk } = this;
    if (t <= 0) return 0;
    if (t >= T) return 1;
    if (t < Ta) return (0.5 * vpk * t * t) / Ta;
    if (t <= T - Ta) return 0.5 * vpk * Ta + vpk * (t - Ta);
    const u = T - t;
    return 1 - (0.5 * vpk * u * u) / Ta;
  }
}

/** MOVJ: các khớp cùng xuất phát và cùng về đích; tốc độ mỗi khớp ≤ maxSpeed·VJ%. */
export class MoveJ {
  /**
   * @param {number[]} qA khớp đầu (rad / m)
   * @param {number[]} qB khớp cuối
   * @param {{maxSpeed:number[]}} lim limitsOf(robot)
   * @param {number} vjPct VJ = 0.01…100 (% tốc độ tối đa)
   */
  constructor(qA, qB, lim, vjPct = 100) {
    this.qA = qA.slice();
    this.qB = qB.slice();
    this.dq = qB.map((v, i) => v - qA[i]);
    const pct = clamp(vjPct, 0.01, 100) / 100;
    let T = 0;
    let moving = false;
    for (let i = 0; i < this.dq.length; i++) {
      const d = Math.abs(this.dq[i]);
      if (d < 1e-12) continue;
      moving = true;
      T = Math.max(T, d / (lim.maxSpeed[i] * pct) + ACCEL_TIME_J);
    }
    this.duration = moving ? T : 0;
    this.profile = new TrapezoidProfile(this.duration, ACCEL_TIME_J);
    /** Tốc độ đỉnh mỗi khớp (rad/s hoặc m/s). */
    this.peakSpeed = this.dq.map((d) => Math.abs(d) * this.profile.vpk);
  }

  /** Ghi q(t) vào out. */
  sample(t, out = new Array(this.qA.length)) {
    const s = this.profile.s(t);
    for (let i = 0; i < out.length; i++) out[i] = this.qA[i] + this.dq[i] * s;
    return out;
  }
}

/**
 * MOVL: nội suy thẳng vị trí TCP (x,y,z) và yaw theo đường ngắn nhất; IK ở từng mẫu.
 * Pose = {x, y, z, yaw} (BF, m, rad).
 */
export class MoveL {
  /**
   * @param {object} poseA
   * @param {object} poseB
   * @param {number} v_ms tốc độ TCP (m/s) — V = mm/s ÷ 1000
   * @param {(pose:object, out:object)=>object} ikFn trả {ok,q,error}
   * @param {number[]|null} [q0] khớp hiện tại — làm "gợi ý" để IK chọn nghiệm liên tục (J4/J6 qua ±π)
   */
  constructor(poseA, poseB, v_ms, ikFn, q0 = null) {
    this.A = { ...poseA };
    this.B = { ...poseB };
    this.ikFn = ikFn;
    this.dx = poseB.x - poseA.x;
    this.dy = poseB.y - poseA.y;
    this.dz = poseB.z - poseA.z;
    this.length = Math.hypot(this.dx, this.dy, this.dz);
    this.dyaw = wrapAngle(poseB.yaw - poseA.yaw);
    const TL = this.length > 1e-12 ? this.length / v_ms + ACCEL_TIME_L : 0;
    const TY = Math.abs(this.dyaw) > 1e-12 ? Math.abs(this.dyaw) / YAW_RATE + ACCEL_TIME_L : 0;
    this.duration = Math.max(TL, TY);
    this.profile = new TrapezoidProfile(this.duration, ACCEL_TIME_L);
    /** Tốc độ TCP đỉnh (m/s). */
    this.peakLinearSpeed = this.length * this.profile.vpk;
    this._pose = { x: 0, y: 0, z: 0, yaw: 0 };
    this._ik = { ok: false, error: null, q: q0 ? q0.slice() : [] };
  }

  samplePose(t, out = this._pose) {
    const s = this.profile.s(t);
    out.x = this.A.x + this.dx * s;
    out.y = this.A.y + this.dy * s;
    out.z = this.A.z + this.dz * s;
    out.yaw = this.A.yaw + this.dyaw * s;
    return out;
  }

  /**
   * Ghi q(t) vào outQ.
   * @returns {boolean} false nếu IK lỗi tại mẫu này (this.lastError có mã lỗi)
   */
  sampleQ(t, outQ) {
    this.samplePose(t, this._pose);
    const r = this.ikFn(this._pose, this._ik);
    if (!r.ok) {
      this.lastError = r.error;
      return false;
    }
    for (let i = 0; i < r.q.length; i++) outQ[i] = r.q[i];
    return true;
  }
}
