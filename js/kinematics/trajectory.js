// Quỹ đạo: MOVJ (nội suy khớp), MOVL (đường thẳng TCP) và MOVC (cung tròn TCP). Hàm/lớp thuần, thời gian mô phỏng.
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
    this.dyaw = wrapAngle(poseB.yaw - poseA.yaw);
    this._retime(Math.hypot(this.dx, this.dy, this.dz), v_ms);
    this._pose = { x: 0, y: 0, z: 0, yaw: 0 };
    this._ik = { ok: false, error: null, q: q0 ? q0.slice() : [] };
  }

  /** Đặt thời gian chạy theo chiều dài đường đi (m) và tốc độ v_ms; yaw không quay nhanh hơn YAW_RATE. */
  _retime(length, v_ms) {
    this.length = length;
    const TL = length > 1e-12 ? length / v_ms + ACCEL_TIME_L : 0;
    const TY = Math.abs(this.dyaw) > 1e-12 ? Math.abs(this.dyaw) / YAW_RATE + ACCEL_TIME_L : 0;
    this.duration = Math.max(TL, TY);
    this.profile = new TrapezoidProfile(this.duration, ACCEL_TIME_L);
    /** Tốc độ TCP đỉnh (m/s). */
    this.peakLinearSpeed = length * this.profile.vpk;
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

/**
 * Đường tròn qua 3 điểm {x,y,z} trong không gian. Hệ trục (u, w) nằm trong mặt phẳng tròn, chọn sao cho đi
 * p0 → p1 → p2 là chiều góc TĂNG.
 * @param {number} minGap hai điểm gần nhau hơn, hoặc 3 điểm lệch khỏi đường thẳng ít hơn mức này (m) ⇒ null
 * @returns {{c:number[], r:number, u:number[], w:number[], angleOf:(p:object)=>number}|null}
 */
export function circleThrough(p0, p1, p2, minGap = 1e-6) {
  const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const a = sub(p1, p0);
  const b = sub(p2, p0);
  const sides = [Math.hypot(...a), Math.hypot(...b), Math.hypot(...sub(p2, p1))];
  const n = cross(a, b);
  const nLen = Math.hypot(...n);
  // nLen / cạnh dài nhất = chiều cao nhỏ nhất của tam giác (khoảng cách từ điểm thứ ba tới đường thẳng).
  if (!(Math.min(...sides) >= minGap && nLen / Math.max(...sides) >= minGap)) return null;
  const t1 = cross(b, n);
  const t2 = cross(n, a);
  const k = 2 * nLen * nLen;
  const aa = dot(a, a);
  const bb = dot(b, b);
  const off = [0, 1, 2].map((i) => (aa * t1[i] + bb * t2[i]) / k);   // tâm tính từ p0
  const c = [p0.x + off[0], p0.y + off[1], p0.z + off[2]];
  const r = Math.hypot(...off);
  const u = off.map((v) => -v / r);
  const w = cross(n.map((v) => v / nLen), u);
  const angleOf = (p) => {
    const d = [p.x - c[0], p.y - c[1], p.z - c[2]];
    return Math.atan2(dot(d, w), dot(d, u));
  };
  return { c, r, u, w, angleOf };
}

/**
 * MOVC: TCP đi theo CUNG TRÒN từ poseA tới poseB trên đường tròn qua 3 điểm `arc` (poseA, poseB thuộc 3 điểm đó),
 * theo đúng chiều arc[0] → arc[1] → arc[2]; yaw nội suy như MOVL; IK ở từng mẫu.
 */
export class MoveC extends MoveL {
  /**
   * @param {object} poseA điểm đầu đoạn
   * @param {object} poseB điểm cuối đoạn
   * @param {object[]} arc 3 pose xác định đường tròn
   * @param {number} v_ms tốc độ TCP dọc cung (m/s)
   * @param {(pose:object, out:object)=>object} ikFn
   * @param {number[]|null} [q0]
   * @param {number} [minGap] ngưỡng 3 điểm trùng / thẳng hàng (m)
   */
  constructor(poseA, poseB, arc, v_ms, ikFn, q0 = null, minGap = 1e-6) {
    super(poseA, poseB, v_ms, ikFn, q0);
    this.circle = circleThrough(arc[0], arc[1], arc[2], minGap);
    /** false ⇒ không dựng được cung (3 điểm trùng hoặc thẳng hàng) — không được dùng quỹ đạo này. */
    this.valid = this.circle !== null;
    if (!this.valid) return;
    const TWO_PI = 2 * Math.PI;
    this.theta0 = this.circle.angleOf(poseA);
    const sweep = (((this.circle.angleOf(poseB) - this.theta0) % TWO_PI) + TWO_PI) % TWO_PI;
    this.sweep = sweep > TWO_PI - 1e-9 ? 0 : sweep;
    this._retime(this.circle.r * this.sweep, v_ms);
  }

  samplePose(t, out = this._pose) {
    const s = this.profile.s(t);
    const { c, r, u, w } = this.circle;
    const ang = this.theta0 + this.sweep * s;
    const cs = r * Math.cos(ang);
    const sn = r * Math.sin(ang);
    out.x = c[0] + cs * u[0] + sn * w[0];
    out.y = c[1] + cs * u[1] + sn * w[1];
    out.z = c[2] + cs * u[2] + sn * w[2];
    out.yaw = this.A.yaw + this.dyaw * s;
    return out;
  }
}
