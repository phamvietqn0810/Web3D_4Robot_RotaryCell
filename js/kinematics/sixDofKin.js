// Động học 6-DOF (R2, R3 MotoMINI; R4 cỡ lớn) trong Base Frame (Z-up). Hàm thuần, đơn vị m / rad.
// Mô hình rút gọn (CLAUDE.md §3.3): a1 = 0, cổ tay cầu không offset.
//
// Chuỗi (pose 0 = cánh tay trên thẳng đứng, cẳng tay nằm ngang hướng +X, mặt bích hướng +X):
//   T = Rz(J1)·Tz(d1)·Ry(J2)·Tz(a2)·Ry(J3)·Tx(d4)·Rx(J4)·Ry(J5)·Rx(J6)·Tx(d6 + tool)
// Tool luôn hướng xuống (−Z):  J4 = 0,  J5 = 90° − J2 − J3,  yaw_tool = J1 − J6.
// IK giải tích, khuỷu hướng lên (elbow-up), trong mặt phẳng đứng qua trục J1.
import { clamp, wrapAngle } from '../utils/math.js';
import { IK_ERROR, violation, unwrapNear } from './limits.js';

const EPS = 1e-9;

// R ma trận 3×3 hàng-chính (9 phần tử); phép nhân phải R ← R·Rot(trục, góc) làm tại chỗ, không cấp phát.
function mulRotZ(R, th) {
  const c = Math.cos(th); const s = Math.sin(th);
  for (let i = 0; i < 9; i += 3) {
    const a = R[i]; const b = R[i + 1];
    R[i] = a * c + b * s;
    R[i + 1] = -a * s + b * c;
  }
}
function mulRotY(R, th) {
  const c = Math.cos(th); const s = Math.sin(th);
  for (let i = 0; i < 9; i += 3) {
    const a = R[i]; const d = R[i + 2];
    R[i] = a * c - d * s;
    R[i + 2] = a * s + d * c;
  }
}
function mulRotX(R, th) {
  const c = Math.cos(th); const s = Math.sin(th);
  for (let i = 0; i < 9; i += 3) {
    const b = R[i + 1]; const d = R[i + 2];
    R[i + 1] = b * c + d * s;
    R[i + 2] = -b * s + d * c;
  }
}
/** p += R · (tx,ty,tz) */
function translate(p, R, tx, ty, tz) {
  p[0] += R[0] * tx + R[1] * ty + R[2] * tz;
  p[1] += R[3] * tx + R[4] * ty + R[5] * tz;
  p[2] += R[6] * tx + R[7] * ty + R[8] * tz;
}

const _R = new Float64Array(9);
const _p = new Float64Array(3);

/** Đặt R = I, p = 0 (không cấp phát). */
function resetFrame() {
  _R.fill(0);
  _R[0] = 1; _R[4] = 1; _R[8] = 1;
  _p.fill(0);
}

/**
 * Động học thuận (tổng quát, không giả định tool-down).
 * @param {number[]} q [J1…J6] rad
 * @param {{d1:number,a2:number,d4:number,d6:number,toolLength:number}} spec
 * @returns {{x:number,y:number,z:number,yaw:number,axis:number[],R:number[]}}
 *   yaw = góc trục z của mặt bích trong mặt phẳng ngang (= J1 − J6 khi tool-down); axis = trục tool (cột 0 của R).
 */
export function sixDofFK(q, spec, out = { x: 0, y: 0, z: 0, yaw: 0, axis: [0, 0, 0], R: new Array(9).fill(0) }) {
  resetFrame();
  mulRotZ(_R, q[0]);
  translate(_p, _R, 0, 0, spec.d1);
  mulRotY(_R, q[1]);
  translate(_p, _R, 0, 0, spec.a2);
  mulRotY(_R, q[2]);
  translate(_p, _R, spec.d4, 0, 0);
  mulRotX(_R, q[3]);
  mulRotY(_R, q[4]);
  mulRotX(_R, q[5]);
  translate(_p, _R, spec.d6 + spec.toolLength, 0, 0);

  out.x = _p[0]; out.y = _p[1]; out.z = _p[2];
  out.yaw = Math.atan2(_R[5], _R[2]);      // hướng (cột 2 = trục z mặt bích) trong mặt phẳng ngang
  out.axis[0] = _R[0]; out.axis[1] = _R[3]; out.axis[2] = _R[6];
  for (let i = 0; i < 9; i++) out.R[i] = _R[i];
  return out;
}

/** Vị trí khuỷu (mốc giữa cánh tay trên và cẳng tay) trong BF — dùng để kiểm tra khuỷu hướng lên. */
export function sixDofElbow(q, spec, out = [0, 0, 0]) {
  resetFrame();
  mulRotZ(_R, q[0]);
  translate(_p, _R, 0, 0, spec.d1);
  mulRotY(_R, q[1]);
  translate(_p, _R, 0, 0, spec.a2);
  out[0] = _p[0]; out[1] = _p[1]; out[2] = _p[2];
  return out;
}

/**
 * Động học nghịch giải tích, tool-down, elbow-up.
 * @param {{x:number,y:number,z:number,yaw:number}} t TCP đích (BF, m, rad)
 * @param {object} spec
 * @param {object} [lim] giới hạn khớp (limitsOf)
 * @param {{ok:boolean,error:string|null,q:number[]}} [out]
 */
export function sixDofIK(t, spec, lim, out = { ok: false, error: null, q: [0, 0, 0, 0, 0, 0] }) {
  const { d1, a2, d4 } = spec;
  out.ok = false;
  out.error = null;
  if (!Number.isFinite(t.x) || !Number.isFinite(t.y) || !Number.isFinite(t.z) || !Number.isFinite(t.yaw)) {
    out.error = IK_ERROR.UNREACHABLE;
    return out;
  }
  const rho = Math.hypot(t.x, t.y);
  if (rho < 1e-6) {
    out.error = IK_ERROR.SINGULAR; // sát trục J1: J1 không xác định
    return out;
  }
  // Tâm cổ tay cao hơn TCP một đoạn d6 + tool (tool hướng xuống), so với vai là h.
  const h = t.z + spec.d6 + spec.toolLength - d1;
  const D = Math.hypot(rho, h);
  if (D > a2 + d4 - EPS) {
    out.error = IK_ERROR.UNREACHABLE;
    return out;
  }
  if (D < Math.abs(a2 - d4) + EPS) {
    out.error = IK_ERROR.SINGULAR;
    return out;
  }
  const beta = Math.atan2(h, rho);
  const gamma = Math.acos(clamp((a2 * a2 + D * D - d4 * d4) / (2 * a2 * D), -1, 1));
  const e1 = beta + gamma;                         // góc ngẩng cánh tay trên (khuỷu hướng lên)
  const e2 = Math.atan2(h - a2 * Math.sin(e1), rho - a2 * Math.cos(e1)); // góc ngẩng cẳng tay (< 0 = cúi)
  const j1 = Math.atan2(t.y, t.x);
  const j2 = wrapAngle(Math.PI / 2 - e1);
  const j3 = wrapAngle(-e2 - j2);                  // chuẩn hoá để khớp giới hạn khi cẳng tay gập ra sau
  const q = out.q;
  q[0] = j1;
  q[1] = j2;
  q[2] = j3;
  q[3] = 0;                                        // tool-down ⇒ J4 = 0
  q[4] = wrapAngle(Math.PI / 2 - j2 - j3);         // J5 = 90° − J2 − J3 (mod 2π)
  // yaw = J1 − J6; chọn nghiệm gần mẫu trước (q[5]) để J6 liên tục khi đi qua ±π.
  q[5] = unwrapNear(wrapAngle(j1 - t.yaw), q[5], lim ? lim.min[5] : -Infinity, lim ? lim.max[5] : Infinity);
  if (lim && violation(q, lim) !== -1) {
    out.error = IK_ERROR.JOINT_LIMIT;
    return out;
  }
  out.ok = true;
  return out;
}
