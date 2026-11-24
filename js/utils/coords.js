// Đổi hệ trục — DUY NHẤT nơi được phép chuyển giữa Robot (Z-up, mm) và Three.js (Y-up, m).
// Phép ánh xạ robot → Three:  x_T = X·0.001,  y_T = Z·0.001,  z_T = −Y·0.001  (tay phải, det = +1).
import * as THREE from 'three';
import { DEG, MM } from './math.js';

// Hằng đơn vị đặt ở math.js (thuần, dùng được cho kinematics không cần Three); re-export để tiện dùng.
export { DEG, MM };

/** Ma trận đổi cơ sở robot → Three (hàng = trục Three theo trục robot). */
export const M_R2T = Object.freeze([
  Object.freeze([1, 0, 0]),
  Object.freeze([0, 0, 1]),
  Object.freeze([0, -1, 0]),
]);

/** Định thức ma trận 3×3 (kiểm tra phép đổi hệ không phản xạ gương). */
export function det3(m) {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
}

/**
 * Robot (mm) → Three (m), trả đối tượng thuần {x,y,z}.
 * Dùng `0 -` thay cho dấu trừ để tránh sinh ra −0.
 */
export function rToTxyz(x_mm, y_mm, z_mm) {
  return { x: x_mm * MM, y: z_mm * MM, z: 0 - y_mm * MM };
}

/** Three (m) → Robot (mm), trả {x_mm,y_mm,z_mm}. */
export function tToRxyz(x, y, z) {
  return { x_mm: x / MM, y_mm: 0 - z / MM, z_mm: y / MM };
}

/** Robot (mm) → THREE.Vector3 (m). Truyền `out` để tái sử dụng vector (không cấp phát). */
export function rToT(x_mm, y_mm, z_mm, out = new THREE.Vector3()) {
  return out.set(x_mm * MM, z_mm * MM, 0 - y_mm * MM);
}

/** THREE.Vector3 (m) → {x_mm,y_mm,z_mm}. */
export function tToR(v, out = {}) {
  out.x_mm = v.x / MM;
  out.y_mm = 0 - v.z / MM;
  out.z_mm = v.y / MM;
  return out;
}

/** Yaw robot (độ, CCW quanh +Z_robot) → `Object3D.rotation.y` (rad). Cùng chiều, đã kiểm chứng. */
export function yawRtoT(yawDeg) {
  return yawDeg * DEG;
}

/** Quaternion robot → Three:  q_T = M q_R M⁻¹ ⇒ phần vector đổi như một vector, w giữ nguyên. */
export function quatRtoT(q, out = new THREE.Quaternion()) {
  return out.set(q.x, q.z, 0 - q.y, q.w);
}

/**
 * Điểm trong Base Frame (BF, mm) → Robot World (mm, mặt phẳng XY).
 * @param {number} baseX_mm toạ độ đế (Robot World)
 * @param {number} baseY_mm
 * @param {number} yawDeg   yaw đế, CCW quanh +Z_robot
 */
export function bfToRobotWorld(baseX_mm, baseY_mm, yawDeg, x_mm, y_mm, out = {}) {
  const c = Math.cos(yawDeg * DEG);
  const s = Math.sin(yawDeg * DEG);
  out.X_mm = baseX_mm + c * x_mm - s * y_mm;
  out.Y_mm = baseY_mm + s * x_mm + c * y_mm;
  return out;
}

/** Robot World (mm, XY) → Base Frame (mm). Nghịch đảo của `bfToRobotWorld`. */
export function robotWorldToBf(baseX_mm, baseY_mm, yawDeg, X_mm, Y_mm, out = {}) {
  const c = Math.cos(yawDeg * DEG);
  const s = Math.sin(yawDeg * DEG);
  const dx = X_mm - baseX_mm;
  const dy = Y_mm - baseY_mm;
  out.x_mm = c * dx + s * dy;
  out.y_mm = -s * dx + c * dy;
  return out;
}
