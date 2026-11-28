// Hệ toạ độ BASE / USER / TOOL trong Base Frame của robot (toán thuần, đơn vị m / rad).
// Mô hình giữ tool thẳng đứng (chỉ có Rz) nên mọi hệ đều có trục Z song song Z_BF:
//   BASE  : ex = +X, ey = +Y, ez = +Z                      Rz+ cùng chiều yaw BF
//   USER  : nằm ngang, xoay θ quanh Z tại gốc ORG          Rz+ cùng chiều yaw BF
//   TOOL  : gốc tại TCP, Z_T theo hướng tool (xuống), X_T theo yaw tool, Y_T = Z_T × X_T
//           ⇒ Rz+ (bàn tay phải quanh Z_T) NGƯỢC chiều yaw BF, trùng chiều J6 của 6-DOF.
// Một hệ = { origin:{x,y,z}, theta, ex, ey, ez, rzSign }.
import { wrapAngle } from '../utils/math.js';

export const FRAME_ERROR = Object.freeze({
  INVALID_POINT: 'INVALID_POINT',           // thiếu điểm hoặc toạ độ không phải số hữu hạn
  POINTS_COINCIDENT: 'POINTS_COINCIDENT',   // XX' gần trùng ORG
  POINTS_COLLINEAR: 'POINTS_COLLINEAR',     // XY' trùng ORG hoặc gần nằm trên đường ORG–XX'
});

export const FRAME_WARNING = Object.freeze({ XY_NEGATIVE_SIDE: 'XY_NEGATIVE_SIDE' });

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const finitePoint = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

function makeFrame(origin, theta, ex, ey, rzSign) {
  return { origin: { x: origin.x, y: origin.y, z: origin.z }, theta, ex, ey, ez: cross(ex, ey), rzSign };
}

export const BASE_FRAME = Object.freeze(makeFrame({ x: 0, y: 0, z: 0 }, 0, [1, 0, 0], [0, 1, 0], 1));

/**
 * Dựng User Frame từ 3 điểm dạy. XX và XY được CHIẾU lên mặt phẳng ngang Z = Z_ORG trước khi tính.
 * @param {{x:number,y:number,z:number}} org gốc (BF, m)
 * @param {{x:number,y:number,z:number}} xx điểm trên trục +X_U
 * @param {{x:number,y:number,z:number}} xy điểm chỉ phía +Y_U
 * @param {number} minGap ngưỡng trùng / thẳng hàng (m)
 * @returns {{ok:boolean, error:string|null, frame:object|null, warnings:string[]}} không bao giờ chứa NaN
 */
export function buildUserFrame(org, xx, xy, minGap) {
  const fail = (error) => ({ ok: false, error, frame: null, warnings: [] });
  if (!finitePoint(org) || !finitePoint(xx) || !finitePoint(xy) || !(minGap > 0)) return fail(FRAME_ERROR.INVALID_POINT);
  const ux = xx.x - org.x;
  const uy = xx.y - org.y;
  const len = Math.hypot(ux, uy);
  if (len < minGap) return fail(FRAME_ERROR.POINTS_COINCIDENT);
  const ex = [ux / len, uy / len, 0];
  const ey = [-ex[1], ex[0], 0];                   // Z_U × X_U: luôn tay phải
  // Thành phần của ORG→XY' vuông góc X_U (Gram–Schmidt) = khoảng cách có dấu tới đường ORG–XX'.
  const side = (xy.x - org.x) * ey[0] + (xy.y - org.y) * ey[1];
  if (Math.abs(side) < minGap) return fail(FRAME_ERROR.POINTS_COLLINEAR);
  const warnings = side < 0 ? [FRAME_WARNING.XY_NEGATIVE_SIDE] : [];
  return { ok: true, error: null, frame: makeFrame(org, Math.atan2(ex[1], ex[0]), ex, ey, 1), warnings };
}

/** Tool Frame theo pose TCP hiện tại (gốc tại TCP, Z_T hướng xuống). */
export function toolFrame(tcp) {
  const c = Math.cos(tcp.yaw);
  const s = Math.sin(tcp.yaw);
  return makeFrame(tcp, tcp.yaw, [c, s, 0], [s, -c, 0], -1);
}

/** Pose BF {x,y,z,yaw} → pose trong hệ `frame`. */
export function toFrame(frame, p, out = { x: 0, y: 0, z: 0, yaw: 0 }) {
  const dx = p.x - frame.origin.x;
  const dy = p.y - frame.origin.y;
  const dz = p.z - frame.origin.z;
  const { ex, ey, ez } = frame;
  out.x = dx * ex[0] + dy * ex[1] + dz * ex[2];
  out.y = dx * ey[0] + dy * ey[1] + dz * ey[2];
  out.z = dx * ez[0] + dy * ez[1] + dz * ez[2];
  out.yaw = wrapAngle(frame.rzSign * (p.yaw - frame.theta));
  return out;
}

/** Pose trong hệ `frame` → pose BF. */
export function fromFrame(frame, p, out = { x: 0, y: 0, z: 0, yaw: 0 }) {
  const { ex, ey, ez, origin } = frame;
  const { x, y, z, yaw } = p;
  out.x = origin.x + x * ex[0] + y * ey[0] + z * ez[0];
  out.y = origin.y + x * ex[1] + y * ey[1] + z * ez[1];
  out.z = origin.z + x * ex[2] + y * ey[2] + z * ez[2];
  out.yaw = wrapAngle(frame.theta + frame.rzSign * yaw);
  return out;
}

/**
 * Cộng vào `out` hướng đơn vị (biểu diễn trong BF) của một phím trục Descartes, nhân dấu `sign`.
 * @param {object} frame
 * @param {number} axis 0 = X, 1 = Y, 2 = Z, 5 = Rz
 * @param {1|-1} sign
 * @param {{x:number,y:number,z:number,yaw:number}} out
 */
export function addAxisDirection(frame, axis, sign, out) {
  if (axis === 5) {
    out.yaw += sign * frame.rzSign;
    return out;
  }
  const e = axis === 0 ? frame.ex : axis === 1 ? frame.ey : frame.ez;
  out.x += sign * e[0];
  out.y += sign * e[1];
  out.z += sign * e[2];
  return out;
}
