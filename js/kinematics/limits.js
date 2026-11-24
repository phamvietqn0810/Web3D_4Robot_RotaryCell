// Giới hạn khớp, tốc độ khớp và các tiện ích kiểm tra. Hàm thuần.
// Quy ước: khớp quay → rad, khớp tịnh tiến (J3 của SCARA) → mét; tốc độ → rad/s, m/s.
import { DEG, TWO_PI, clamp, wrapAngle } from '../utils/math.js';

/** Mã lỗi IK dùng chung. */
export const IK_ERROR = Object.freeze({
  UNREACHABLE: 'UNREACHABLE',   // vượt tầm với tối đa
  SINGULAR: 'SINGULAR',         // sát trục J1 / gập hoàn toàn (dưới tầm với tối thiểu)
  JOINT_LIMIT: 'JOINT_LIMIT',   // nghiệm vượt giới hạn khớp
});

const cache = new WeakMap();

/**
 * Chuyển cấu hình robot (độ, m, °/s) sang đơn vị nội bộ (rad, m, rad/s).
 * @param {{dof:number, limits:{min:number[],max:number[]}, maxSpeed:number[]}} robotCfg
 * @returns {{kinds:string[], min:number[], max:number[], maxSpeed:number[]}}
 */
export function limitsOf(robotCfg) {
  let l = cache.get(robotCfg);
  if (l) return l;
  const kinds = robotCfg.dof === 4 ? ['r', 'r', 'p', 'r'] : ['r', 'r', 'r', 'r', 'r', 'r'];
  const conv = (arr) => arr.map((v, i) => (kinds[i] === 'p' ? v : v * DEG));
  l = Object.freeze({
    kinds: Object.freeze(kinds),
    min: Object.freeze(conv(robotCfg.limits.min)),
    max: Object.freeze(conv(robotCfg.limits.max)),
    maxSpeed: Object.freeze(conv(robotCfg.maxSpeed)),
  });
  cache.set(robotCfg, l);
  return l;
}

/**
 * Chọn góc tương đương (mod 2π) gần `hint` nhất mà vẫn trong [lo, hi] — giữ IK LIÊN TỤC khi khớp quay
 * đi qua ±π (SCARA J4 giới hạn ±200°, J6 6-DOF). Không có `hint` hợp lệ thì trả nguyên `a`.
 */
export function unwrapNear(a, hint, lo = -Infinity, hi = Infinity) {
  if (!Number.isFinite(hint)) return a;
  let b = hint + wrapAngle(a - hint);
  if (b > hi && b - TWO_PI >= lo) b -= TWO_PI;
  else if (b < lo && b + TWO_PI <= hi) b += TWO_PI;
  return b;
}

/** Chỉ số khớp đầu tiên vi phạm giới hạn, hoặc −1 nếu hợp lệ. */
export function violation(q, lim, eps = 1e-9) {
  for (let i = 0; i < lim.min.length; i++) {
    if (q[i] < lim.min[i] - eps || q[i] > lim.max[i] + eps) return i;
  }
  return -1;
}

export function isInside(q, lim, eps = 1e-9) {
  return violation(q, lim, eps) === -1;
}

/** Kẹp q vào giới hạn khớp (ghi vào `out`). */
export function clampQ(q, lim, out = new Array(q.length)) {
  for (let i = 0; i < q.length; i++) out[i] = clamp(q[i], lim.min[i], lim.max[i]);
  return out;
}

/** Bước khớp tối đa cho phép mỗi `dt` giây (rad hoặc m) — dùng để assert không "nhảy khớp". */
export function maxJointStep(lim, dt, out = new Array(lim.maxSpeed.length)) {
  for (let i = 0; i < lim.maxSpeed.length; i++) out[i] = lim.maxSpeed[i] * dt;
  return out;
}
