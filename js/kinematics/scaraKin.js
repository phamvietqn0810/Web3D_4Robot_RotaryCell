// Động học SCARA 4-DOF (R1) trong Base Frame (Z-up, +X_BF hướng về tâm mâm). Hàm thuần, đơn vị m / rad.
//
//   q = [J1, J2, J3, J4]   J1,J2,J4 quanh +Z (rad) · J3 = hành trình quill (m), 0…quillStroke
//   x = L1·cos J1 + L2·cos(J1+J2)      y = L1·sin J1 + L2·sin(J1+J2)
//   z_TCP = armPlaneH − toolLength − J3         yaw_tool = J1 + J2 + J4
//   IK cố định cấu hình  J1 = θ + α  (α = acos((L1²+r²−L2²)/(2·L1·r)))  ⇒ J2 < 0.
import { clamp, wrapAngle } from '../utils/math.js';
import { IK_ERROR, violation, unwrapNear } from './limits.js';

const EPS = 1e-9;

/**
 * Động học thuận.
 * @param {number[]} q [J1,J2,J3,J4]
 * @param {{L1:number,L2:number,armPlaneH:number,toolLength:number}} spec
 * @param {{x:number,y:number,z:number,yaw:number}} [out]
 */
export function scaraFK(q, spec, out = { x: 0, y: 0, z: 0, yaw: 0 }) {
  const a1 = q[0];
  const a12 = q[0] + q[1];
  out.x = spec.L1 * Math.cos(a1) + spec.L2 * Math.cos(a12);
  out.y = spec.L1 * Math.sin(a1) + spec.L2 * Math.sin(a12);
  out.z = spec.armPlaneH - spec.toolLength - q[2];
  out.yaw = a12 + q[3];
  return out;
}

/**
 * Động học nghịch.
 * @param {{x:number,y:number,z:number,yaw:number}} t đích (BF, m, rad)
 * @param {object} spec
 * @param {object} [lim] giới hạn khớp (limitsOf) — nếu có sẽ trả JOINT_LIMIT khi vi phạm
 * @param {{ok:boolean,error:string|null,q:number[]}} [out]
 */
export function scaraIK(t, spec, lim, out = { ok: false, error: null, q: [0, 0, 0, 0] }) {
  const { L1, L2 } = spec;
  const r = Math.hypot(t.x, t.y);
  out.ok = false;
  out.error = null;
  if (!Number.isFinite(r) || !Number.isFinite(t.z) || !Number.isFinite(t.yaw)) {
    out.error = IK_ERROR.UNREACHABLE;
    return out;
  }
  if (r > L1 + L2 - EPS) {
    out.error = IK_ERROR.UNREACHABLE;
    return out;
  }
  if (r < Math.abs(L1 - L2) + EPS || r < EPS) {
    out.error = IK_ERROR.SINGULAR;
    return out;
  }
  const theta = Math.atan2(t.y, t.x);
  const alpha = Math.acos(clamp((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1));
  const j1 = wrapAngle(theta + alpha);
  const ex = L1 * Math.cos(j1);
  const ey = L1 * Math.sin(j1);
  const phi = Math.atan2(t.y - ey, t.x - ex);
  const j2 = wrapAngle(phi - j1);
  const j3 = spec.armPlaneH - spec.toolLength - t.z;
  // Liên tục theo mẫu trước (out.q[3]) để J4 đi qua ±π không nhảy 2π giữa hai bước MOVL.
  const j4 = unwrapNear(wrapAngle(t.yaw - j1 - j2), out.q[3], lim ? lim.min[3] : -Infinity, lim ? lim.max[3] : Infinity);
  const q = out.q;
  q[0] = j1; q[1] = j2; q[2] = j3; q[3] = j4;
  if (lim && violation(q, lim) !== -1) {
    out.error = IK_ERROR.JOINT_LIMIT;
    return out;
  }
  out.ok = true;
  return out;
}
