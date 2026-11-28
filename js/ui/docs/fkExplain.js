// Diễn giải FK/IK THAY SỐ cho tab "Nguyên lý": tính từng bước theo đúng công thức hiển thị (độc lập với kin.fk;
// tests/theory.html đối chiếu hai bên). Hàm thuần (không DOM). Đầu vào rad/m, đầu ra chuỗi mm / độ.
import { DEG, MM, wrapAngle, clamp } from '../../utils/math.js';
import { getKin } from '../../kinematics/robotKin.js';

const TOOL_DOWN_EPS = 1e-4;   // rad — coi tool hướng xuống khi trục tool lệch (−Z) ít hơn chừng này
const SAME_Q_EPS = 1e-4;      // rad / m — nghiệm IK trùng khớp hiện tại

export const fmtMm = (m) => (m / MM).toFixed(3);
export const fmtDeg = (r) => (r / DEG).toFixed(3);
/** Số trong ngoặc khi âm để công thức thay số đọc được. */
const p = (s) => (s.startsWith('-') ? `(${s})` : s);
const D = (r) => p(`${fmtDeg(r)}°`);
const L = (m) => p(fmtMm(m));
const R4 = (v) => p(v.toFixed(4));

/** @returns {{key:string,formula:string,sub:string,result:string}} */
const line = (key, formula, sub, result) => ({ key, formula, sub, result });

/** FK từng bước. @returns {{lines:object[], x:number, y:number, z:number, yaw:number, toolDown:boolean}} */
export function explainFK(cfg, q) {
  return cfg.dof === 4 ? scaraFk(cfg.spec, q) : sixFk(cfg.spec, q);
}

function scaraFk(s, q) {
  const [j1, j2, j3, j4] = q;
  const j12 = j1 + j2;
  const x = s.L1 * Math.cos(j1) + s.L2 * Math.cos(j12);
  const y = s.L1 * Math.sin(j1) + s.L2 * Math.sin(j12);
  const z = s.armPlaneH - s.toolLength - j3;
  const yaw = j1 + j2 + j4;
  const lines = [
    line('x', 'x = L1·cos J1 + L2·cos(J1+J2)', `${L(s.L1)}·cos ${D(j1)} + ${L(s.L2)}·cos(${D(j1)} + ${D(j2)})`, `${fmtMm(x)} mm`),
    line('y', 'y = L1·sin J1 + L2·sin(J1+J2)', `${L(s.L1)}·sin ${D(j1)} + ${L(s.L2)}·sin(${D(j1)} + ${D(j2)})`, `${fmtMm(y)} mm`),
    line('z', 'z = H − Lt − J3', `${L(s.armPlaneH)} − ${L(s.toolLength)} − ${L(j3)}`, `${fmtMm(z)} mm`),
    line('yaw', 'yaw = J1 + J2 + J4', `${D(j1)} + ${D(j2)} + ${D(j4)}`, `${fmtDeg(yaw)}°`),
  ];
  return { lines, x, y, z, yaw, toolDown: true };
}

function sixFk(s, q) {
  const [j1, j2, j3, j4, j5, j6] = q;
  const psi = j2 + j3;
  const rhoW = s.a2 * Math.sin(j2) + s.d4 * Math.cos(psi);
  const zW = s.d1 + s.a2 * Math.cos(j2) - s.d4 * Math.sin(psi);
  const L6 = s.d6 + s.toolLength;
  const [c4, s4, c5, s5] = [Math.cos(j4), Math.sin(j4), Math.cos(j5), Math.sin(j5)];
  const ua = c5 * Math.cos(psi) - c4 * s5 * Math.sin(psi);
  const ub = s4 * s5;
  const uc = -(c5 * Math.sin(psi) + c4 * s5 * Math.cos(psi));
  const radial = rhoW + L6 * ua;
  const side = L6 * ub;
  const x = Math.cos(j1) * radial - Math.sin(j1) * side;
  const y = Math.sin(j1) * radial + Math.cos(j1) * side;
  const z = zW + L6 * uc;
  // Trục z của mặt bích: Rz(J1)·Ry(ψ)·Rx(J4)·Ry(J5)·Rx(J6)·ẑ
  const [c6, s6] = [Math.cos(j6), Math.sin(j6)];
  const vx0 = c6 * s5;
  const vy0 = -s6 * c4 - c6 * c5 * s4;
  const vz0 = -s6 * s4 + c6 * c5 * c4;
  const vxa = vx0 * Math.cos(psi) + vz0 * Math.sin(psi);
  const vX = Math.cos(j1) * vxa - Math.sin(j1) * vy0;
  const vY = Math.sin(j1) * vxa + Math.cos(j1) * vy0;
  const yaw = Math.atan2(vY, vX);
  const toolDown = Math.hypot(ua, ub, uc + 1) < TOOL_DOWN_EPS;

  const lines = [
    line('psi', 'ψ = J2 + J3  (góc cúi cẳng tay)', `${D(j2)} + ${D(j3)}`, `${fmtDeg(psi)}°`),
    line('rhoW', 'ρw = a2·sin J2 + d4·cos ψ  (tâm cổ tay, ngang)', `${L(s.a2)}·sin ${D(j2)} + ${L(s.d4)}·cos ${D(psi)}`, `${fmtMm(rhoW)} mm`),
    line('zW', 'zw = d1 + a2·cos J2 − d4·sin ψ  (tâm cổ tay, cao)', `${L(s.d1)} + ${L(s.a2)}·cos ${D(j2)} − ${L(s.d4)}·sin ${D(psi)}`, `${fmtMm(zW)} mm`),
    line('ua', 'ua = cos J5·cos ψ − cos J4·sin J5·sin ψ', `cos ${D(j5)}·cos ${D(psi)} − cos ${D(j4)}·sin ${D(j5)}·sin ${D(psi)}`, ua.toFixed(4)),
    line('ub', 'ub = sin J4·sin J5', `sin ${D(j4)}·sin ${D(j5)}`, ub.toFixed(4)),
    line('uc', 'uc = −(cos J5·sin ψ + cos J4·sin J5·cos ψ)', `−(cos ${D(j5)}·sin ${D(psi)} + cos ${D(j4)}·sin ${D(j5)}·cos ${D(psi)})`, uc.toFixed(4)),
    line('x', 'x = cos J1·(ρw + L6·ua) − sin J1·(L6·ub),  L6 = d6 + Lt', `cos ${D(j1)}·(${L(rhoW)} + ${L(L6)}·${R4(ua)}) − sin ${D(j1)}·(${L(L6)}·${R4(ub)})`, `${fmtMm(x)} mm`),
    line('y', 'y = sin J1·(ρw + L6·ua) + cos J1·(L6·ub)', `sin ${D(j1)}·(${L(rhoW)} + ${L(L6)}·${R4(ua)}) + cos ${D(j1)}·(${L(L6)}·${R4(ub)})`, `${fmtMm(y)} mm`),
    line('z', 'z = zw + L6·uc', `${L(zW)} + ${L(L6)}·${R4(uc)}`, `${fmtMm(z)} mm`),
    line('yaw', toolDown ? 'yaw = J1 − J6  (tool hướng xuống)' : 'yaw = atan2(vY, vX), v = trục z mặt bích',
      toolDown ? `${D(j1)} − ${D(j6)}` : `atan2(${R4(vY)}, ${R4(vX)})`, `${fmtDeg(toolDown ? wrapAngle(j1 - j6) : yaw)}°`),
  ];
  return { lines, x, y, z, yaw, toolDown };
}

/**
 * IK từng bước từ pose TCP hiện tại (kin.fk(q)) — chỉ áp dụng khi tool hướng xuống (6-DOF).
 * @returns {{applicable:boolean, reason:string, lines:object[], q:number[]|null, matches:boolean}}
 */
export function explainIK(cfg, q) {
  const kin = getKin(cfg);
  const t = kin.fk(q);
  const target = { x: t.x, y: t.y, z: t.z, yaw: t.yaw };
  const out = { applicable: false, reason: '', lines: [], q: null, matches: false };
  if (cfg.dof === 6 && !explainFK(cfg, q).toolDown) {
    out.reason = 'Tool không hướng xuống (cần J4 = 0 và J5 = 90° − J2 − J3) — IK giải tích chỉ áp dụng cho tư thế tool-down.';
    return out;
  }
  const r = kin.ik(target, { ok: false, error: null, q: q.slice() });   // gợi ý q hiện tại (J4/J6 liên tục)
  if (!r.ok) {
    out.reason = `IK trả lỗi ${r.error} tại pose này.`;
    return out;
  }
  out.applicable = true;
  out.q = r.q.slice();
  out.lines = cfg.dof === 4 ? scaraIkLines(cfg.spec, target, out.q) : sixIkLines(cfg.spec, target, out.q);
  out.matches = out.q.every((v, i) => Math.abs(kin.limits.kinds[i] === 'p' ? v - q[i] : wrapAngle(v - q[i])) < SAME_Q_EPS);
  return out;
}

function scaraIkLines(s, t, q) {
  const r = Math.hypot(t.x, t.y);
  const theta = Math.atan2(t.y, t.x);
  const alpha = Math.acos(clamp((s.L1 * s.L1 + r * r - s.L2 * s.L2) / (2 * s.L1 * r), -1, 1));
  return [
    line('r', 'r = √(x² + y²)', `√(${L(t.x)}² + ${L(t.y)}²)`, `${fmtMm(r)} mm`),
    line('theta', 'θ = atan2(y, x)', `atan2(${L(t.y)}, ${L(t.x)})`, `${fmtDeg(theta)}°`),
    line('alpha', 'α = acos((L1² + r² − L2²) / (2·L1·r))', `acos((${L(s.L1)}² + ${L(r)}² − ${L(s.L2)}²) / (2·${L(s.L1)}·${L(r)}))`, `${fmtDeg(alpha)}°`),
    line('J1', 'J1 = θ + α  (cấu hình cố định)', `${D(theta)} + ${D(alpha)}`, `${fmtDeg(q[0])}°`),
    line('J2', 'J2 = atan2(y − L1·sin J1, x − L1·cos J1) − J1', `atan2(${L(t.y)} − ${L(s.L1)}·sin ${D(q[0])}, ${L(t.x)} − ${L(s.L1)}·cos ${D(q[0])}) − ${D(q[0])}`, `${fmtDeg(q[1])}°`),
    line('J3', 'J3 = H − Lt − z', `${L(s.armPlaneH)} − ${L(s.toolLength)} − ${L(t.z)}`, `${fmtMm(q[2])} mm`),
    line('J4', 'J4 = yaw − J1 − J2', `${D(t.yaw)} − ${D(q[0])} − ${D(q[1])}`, `${fmtDeg(q[3])}°`),
  ];
}

function sixIkLines(s, t, q) {
  const L6 = s.d6 + s.toolLength;
  const rho = Math.hypot(t.x, t.y);
  const h = t.z + L6 - s.d1;
  const dist = Math.hypot(rho, h);
  const beta = Math.atan2(h, rho);
  const gamma = Math.acos(clamp((s.a2 * s.a2 + dist * dist - s.d4 * s.d4) / (2 * s.a2 * dist), -1, 1));
  const e1 = beta + gamma;
  const e2 = Math.atan2(h - s.a2 * Math.sin(e1), rho - s.a2 * Math.cos(e1));
  return [
    line('rho', 'ρ = √(x² + y²)', `√(${L(t.x)}² + ${L(t.y)}²)`, `${fmtMm(rho)} mm`),
    line('h', 'h = z + (d6 + Lt) − d1  (cao cổ tay so với vai)', `${L(t.z)} + ${L(L6)} − ${L(s.d1)}`, `${fmtMm(h)} mm`),
    line('D', 'D = √(ρ² + h²)  (vai → cổ tay)', `√(${L(rho)}² + ${L(h)}²)`, `${fmtMm(dist)} mm`),
    line('beta', 'β = atan2(h, ρ)', `atan2(${L(h)}, ${L(rho)})`, `${fmtDeg(beta)}°`),
    line('gamma', 'γ = acos((a2² + D² − d4²) / (2·a2·D))', `acos((${L(s.a2)}² + ${L(dist)}² − ${L(s.d4)}²) / (2·${L(s.a2)}·${L(dist)}))`, `${fmtDeg(gamma)}°`),
    line('e1', 'e1 = β + γ  (góc ngẩng cánh tay trên — khuỷu hướng lên)', `${D(beta)} + ${D(gamma)}`, `${fmtDeg(e1)}°`),
    line('e2', 'e2 = atan2(h − a2·sin e1, ρ − a2·cos e1)  (góc ngẩng cẳng tay, âm = cúi)', `atan2(${L(h)} − ${L(s.a2)}·sin ${D(e1)}, ${L(rho)} − ${L(s.a2)}·cos ${D(e1)})`, `${fmtDeg(e2)}°`),
    line('J1', 'J1 = atan2(y, x)', `atan2(${L(t.y)}, ${L(t.x)})`, `${fmtDeg(q[0])}°`),
    line('J2', 'J2 = 90° − e1', `90° − ${D(e1)}`, `${fmtDeg(q[1])}°`),
    line('J3', 'J3 = −e2 − J2', `−${D(e2)} − ${D(q[1])}`, `${fmtDeg(q[2])}°`),
    line('J4', 'J4 = 0  (tool hướng xuống)', '—', `${fmtDeg(q[3])}°`),
    line('J5', 'J5 = 90° − J2 − J3', `90° − ${D(q[1])} − ${D(q[2])}`, `${fmtDeg(q[4])}°`),
    line('J6', 'J6 = J1 − yaw', `${D(q[0])} − ${D(t.yaw)}`, `${fmtDeg(q[5])}°`),
  ];
}
