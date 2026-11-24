// Bảng vị trí P### của từng robot — SINH TỪ config.js (không hard-code toạ độ, CLAUDE.md §5.1).
// Mỗi vị trí: { id, name, x, y, z (mm, Base Frame), rz (°) } — z = chiều cao so với mặt làm việc.
//
// Quy ước đánh số: P001 = HOME. Điểm làm việc thứ i (theo `workPoints(robot)`) dùng P0(i+1)0 / P0(i+1)1 / P0(i+1)2:
//   …0 = phía TRÊN (Z_travel), …1 = tiếp cận (H_APP), …2 = điểm làm việc.
//   R1: P010-012 = P1 (băng) · P020-022 = S1 (nest) · P030-032 = thùng phế
//   R2: P010-012 = LP (khay nắp) · P020-022 = S2
//   R3: P010-012 = tâm Ô3 · P020/021/022 = góc 1 · P030… = góc 2 · P040… = góc 3 · P050… = góc 4
//   R4: P010-012 = S4 · P020-022 = C4 (tâm thùng) · P030… = ô k0 · P040… = k1 · P050… = k2 · P060… = k3
import {
  ROBOTS, WORK_Y, workPoints, worldToBf, approachZ_mm, travelZ_mm, alignedYaw, BIN_YAW_OFFSET_DEG,
} from '../../config.js';
import { MM, DEG } from '../../utils/math.js';

const pid = (n) => `P${String(n).padStart(3, '0')}`;

/**
 * @param {string} robotId
 * @returns {Map<string,{id:string,name:string,x:number,y:number,z:number,rz:number}>}
 */
export function buildPositions(robotId) {
  const cfg = ROBOTS[robotId];
  const yawDeg = alignedYaw(cfg) / DEG;
  const map = new Map();
  const add = (n, name, x, y, z, rz) => map.set(pid(n), { id: pid(n), name, x, y, z, rz });

  add(1, 'HOME', cfg.home_mm.x, cfg.home_mm.y, cfg.home_mm.z, yawDeg);
  workPoints(robotId).forEach((p, i) => {
    const base = (i + 1) * 10;
    const zWork = p.zBF_mm;
    const zApp = approachZ_mm(cfg, zWork);
    const zAbove = Math.max(travelZ_mm(cfg, zWork), zApp);
    const rz = yawDeg + (p.id === 'BIN' ? BIN_YAW_OFFSET_DEG : 0);
    [[0, zAbove, 'trên'], [1, zApp, 'tiếp cận'], [2, zWork, 'làm việc']].forEach(([k, z, label]) => {
      const bf = worldToBf(cfg, p.x, WORK_Y + z * MM, p.z);
      add(base + k, `${p.id} ${label}`, bf.x_mm, bf.y_mm, z, rz);
    });
  });
  return map;
}

/** Pose đích (BF, m, rad) cho quỹ đạo từ một vị trí P###. */
export function positionToPose(pos) {
  return { x: pos.x * MM, y: pos.y * MM, z: pos.z * MM, yaw: pos.rz * DEG };
}
