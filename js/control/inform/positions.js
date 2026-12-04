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
  if (robotId === 'R1') addVisionPoints(map);
  return map;
}

/**
 * Điểm động của thị giác (chỉ R1, CLAUDE.md §6.4.1): P090-092 = gắp tại P1 (trên / tiếp cận / gắp),
 * P093-095 = đặt tại Ô1. Mặc định là bản sao P010-012 / P020-022; chỉ PLC ghi (`applyVisionPlan`).
 */
export const VISION_POINTS = Object.freeze({
  pick: Object.freeze({ ids: ['P090', 'P091', 'P092'], from: ['P010', 'P011', 'P012'] }),
  place: Object.freeze({ ids: ['P093', 'P094', 'P095'], from: ['P020', 'P021', 'P022'] }),
});

const VISION_LABEL = ['trên', 'tiếp cận', 'làm việc'];

function addVisionPoints(map) {
  for (const [kind, label] of [['pick', 'VISION gắp'], ['place', 'VISION đặt']]) {
    VISION_POINTS[kind].ids.forEach((id, i) => {
      const f = map.get(VISION_POINTS[kind].from[i]);
      map.set(id, { id, name: `${label} ${VISION_LABEL[i]}`, x: f.x, y: f.y, z: f.z, rz: f.rz });
    });
  }
}

/**
 * Ghi kế hoạch gắp của thị giác vào các điểm động; `plan = null` ⇒ trả về giá trị nhà máy.
 * @param {Map<string,object>} map bảng vị trí của R1
 * @param {{x_mm:number,y_mm:number,rzPick_deg:number,rzPlace_deg:number}|null} plan
 * @returns {boolean} true nếu có điểm đổi giá trị
 */
export function applyVisionPlan(map, plan) {
  let changed = false;
  for (const kind of ['pick', 'place']) {
    VISION_POINTS[kind].ids.forEach((id, i) => {
      const f = map.get(VISION_POINTS[kind].from[i]);
      const d = map.get(id);
      const x = plan && kind === 'pick' ? plan.x_mm : f.x;
      const y = plan && kind === 'pick' ? plan.y_mm : f.y;
      const rz = plan ? (kind === 'pick' ? plan.rzPick_deg : plan.rzPlace_deg) : f.rz;
      if (d.x !== x || d.y !== y || d.rz !== rz) { d.x = x; d.y = y; d.rz = rz; changed = true; }
    });
  }
  return changed;
}

/** Pose đích (BF, m, rad) cho quỹ đạo từ một vị trí P###. */
export function positionToPose(pos) {
  return { x: pos.x * MM, y: pos.y * MM, z: pos.z * MM, yaw: pos.rz * DEG };
}
