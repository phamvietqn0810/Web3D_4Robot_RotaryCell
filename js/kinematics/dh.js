// Bảng Denavit–Hartenberg chuẩn tương đương chuỗi FK của dự án (CLAUDE.md §3.3). Hàm thuần, m / rad.
// Quy ước:  T_i = Rz(θ_i) · Tz(d_i) · Tx(a_i) · Rx(α_i)  — dùng cho tab "Nguyên lý" (kiểm số bằng dhFK ≡ kin.fk).
import { DEG } from '../utils/math.js';

const H = Math.PI / 2;

/** Hàng DH: θ = (joint ≠ null ? sign·q[joint] : 0) + theta0 ; d = d0 + (dJoint ≠ null ? q[dJoint] : 0). */
function row(theta, d, a, alpha) {
  return { joint: null, sign: 1, theta0: 0, d0: 0, dJoint: null, a, alpha, ...theta, ...d };
}

/**
 * @param {{dof:number, spec:object}} cfg phần tử ROBOTS[id]
 * @returns {{joint:number|null,sign:number,theta0:number,d0:number,dJoint:number|null,a:number,alpha:number,
 *   dName:string,aName:string}[]} 4 hàng (SCARA) hoặc 6 hàng (6-DOF); dName/aName là tên tham số trong spec.
 */
export function dhTable(cfg) {
  const s = cfg.spec;
  if (cfg.dof === 4) {
    return [
      row({ joint: 0 }, { d0: s.armPlaneH, dName: 'H' }, s.L1, 0),
      row({ joint: 1 }, { d0: 0, dName: '0' }, s.L2, Math.PI),     // lật trục z xuống: J3 đi xuống là dương
      row({}, { d0: 0, dName: 'J3', dJoint: 2 }, 0, 0),
      row({ joint: 3, sign: -1 }, { d0: s.toolLength, dName: 'Lt' }, 0, 0),
    ].map((r, i) => ({ ...r, aName: ['L1', 'L2', '0', '0'][i] }));
  }
  return [
    row({ joint: 0 }, { d0: s.d1, dName: 'd1' }, 0, -H),
    row({ joint: 1, theta0: -H }, { d0: 0, dName: '0' }, s.a2, 0),
    row({ joint: 2 }, { d0: 0, dName: '0' }, 0, -H),
    row({ joint: 3 }, { d0: s.d4, dName: 'd4' }, 0, H),
    row({ joint: 4 }, { d0: 0, dName: '0' }, 0, -H),
    row({ joint: 5 }, { d0: s.d6 + s.toolLength, dName: 'd6+Lt' }, 0, 0),
  ].map((r, i) => ({ ...r, aName: ['0', 'a2', '0', '0', '0', '0'][i] }));
}

/** Góc/đoạn thực của một hàng với bộ khớp q. */
export function dhValues(r, q) {
  const theta = (r.joint === null ? 0 : r.sign * q[r.joint]) + r.theta0;
  return { theta, d: r.d0 + (r.dJoint === null ? 0 : q[r.dJoint]), a: r.a, alpha: r.alpha };
}

/** Động học thuận theo bảng DH → vị trí TCP (m). Dùng để đối chiếu với kin.fk. */
export function dhFK(rows, q) {
  let T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of rows) {
    const { theta, d, a, alpha } = dhValues(r, q);
    const ct = Math.cos(theta); const st = Math.sin(theta);
    const ca = Math.cos(alpha); const sa = Math.sin(alpha);
    const A = [ct, -st * ca, st * sa, a * ct, st, ct * ca, -ct * sa, a * st, 0, sa, ca, d, 0, 0, 0, 1];
    const M = new Array(16).fill(0);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        for (let k = 0; k < 4; k++) M[i * 4 + j] += T[i * 4 + k] * A[k * 4 + j];
      }
    }
    T = M;
  }
  return { x: T[3], y: T[7], z: T[11] };
}

/**
 * Bán kính tầm với (m) dùng cho hình chiếu bằng.
 *   max = tổng 2 khâu chính (tầm ngang tối đa); min = khoảng cách vai–cổ tay nhỏ nhất mà GIỚI HẠN KHỚP cho phép.
 * Góc gập giữa 2 khâu: SCARA = J2; 6-DOF = 90° + J3 (J3 = 0 ⇔ cẳng tay vuông góc cánh tay trên).
 */
export function reachRadii(cfg) {
  const s = cfg.spec;
  const scara = cfg.dof === 4;
  const [L1, L2] = scara ? [s.L1, s.L2] : [s.a2, s.d4];
  const j = scara ? 1 : 2;
  const off = scara ? 0 : H;
  const lo = cfg.limits.min[j] * DEG + off;
  const hi = cfg.limits.max[j] * DEG + off;
  const cosMin = (lo <= Math.PI && hi >= Math.PI) || (lo <= -Math.PI && hi >= -Math.PI)
    ? -1 : Math.min(Math.cos(lo), Math.cos(hi));
  const min = Math.sqrt(Math.max(0, L1 * L1 + L2 * L2 + 2 * L1 * L2 * cosMin));
  return { max: L1 + L2, min };
}
