// Điểm dạy P100–P199 phải qua cùng các kiểm tra như validateLayout() (CLAUDE.md §6.4.1): IK giải được, khớp trong
// giới hạn, TCP trong vùng AABB của robot, tầm với ≤ 85 %. Hàm thuần — dùng khi dạy, khi nạp tệp và khi mở lại trang.
import { ROBOTS, TEACH, MAX_REACH_RATIO, bfToWorld, zoneOf } from '../../config.js';
import { MM, DEG } from '../../utils/math.js';
import { getKin } from '../../kinematics/robotKin.js';
import { IK_ERROR } from '../../kinematics/limits.js';
import { positionToPose } from '../inform/positions.js';

const EPS = 1e-9;
const POINT_ID = /^P[0-9]{3}$/;
const [USER_LO, USER_HI] = TEACH.USER_P_RANGE;

export const pointName = (n) => `P${String(n).padStart(3, '0')}`;

/** @returns {number} số thứ tự của P###, hoặc NaN nếu tên sai */
export const pointNumber = (id) => (POINT_ID.test(id) ? Number(id.slice(1)) : NaN);

export const isUserPointId = (id) => {
  const n = pointNumber(id);
  return n >= USER_LO && n <= USER_HI;
};

/** Tên mọi ô điểm người dùng, tăng dần. */
export const USER_POINT_IDS = Object.freeze(
  Array.from({ length: USER_HI - USER_LO + 1 }, (_, i) => pointName(USER_LO + i)),
);

/** Lý do KHÔNG được ghi vào điểm `id`, hoặc null nếu là điểm người dùng. */
export function pointIdError(id) {
  const n = pointNumber(id);
  if (n >= 1 && n < USER_LO) {
    return { code: 'READ_ONLY', reason: `${id} là điểm nhà máy chỉ đọc (chỉ ghi được P${USER_LO}–P${USER_HI})` };
  }
  return isUserPointId(id) ? null
    : { code: 'BAD_ID', reason: `"${id}" không phải điểm người dùng P${USER_LO}–P${USER_HI}` };
}

const bad = (code, reason) => ({ ok: false, code, reason });

const IK_TEXT = Object.freeze({
  [IK_ERROR.UNREACHABLE]: 'ngoài tầm với của tay (IK không có nghiệm)',
  [IK_ERROR.SINGULAR]: 'ở sát điểm kỳ dị (IK không có nghiệm)',
  [IK_ERROR.JOINT_LIMIT]: 'nghiệm IK vượt giới hạn khớp',
});

/**
 * @param {string} robotId
 * @param {{x:number,y:number,z:number,rz:number}} p Base Frame, mm / độ
 * @returns {{ok:boolean, code?:string, reason?:string}}
 */
export function checkUserPoint(robotId, p) {
  const cfg = ROBOTS[robotId];
  if (!p || ![p.x, p.y, p.z, p.rz].every(Number.isFinite)) return bad('INVALID_POINT', 'toạ độ thiếu hoặc không phải số');
  const w = bfToWorld(cfg, p.x, p.y, p.z);
  const zone = zoneOf(robotId);
  const inside = (v, lo, hi) => v >= lo - EPS && v <= hi + EPS;
  if (!inside(w.x, zone.xMin, zone.xMax) || !inside(w.y, zone.yMin, zone.yMax) || !inside(w.z, zone.zMin, zone.zMax)) {
    return bad('OUT_OF_ZONE', `TCP (${w.x.toFixed(3)}, ${w.y.toFixed(3)}, ${w.z.toFixed(3)}) m nằm ngoài vùng ${zone.id} của ${robotId}`);
  }
  const kin = getKin(cfg);
  const ratio = (Math.hypot(p.x, p.y) * MM) / kin.reach;
  if (ratio > MAX_REACH_RATIO + EPS) {
    return bad('OVER_REACH', `tầm với ${(ratio * 100).toFixed(1)} % vượt ${MAX_REACH_RATIO * 100} %`);
  }
  const r = kin.ik(positionToPose(p));
  return r.ok ? { ok: true } : bad(r.error, IK_TEXT[r.error] || r.error);
}

/**
 * Tư thế hiện tại của robot dưới dạng điểm P### (đúng bằng FK tại lúc gọi, không làm tròn).
 * Điểm P chỉ lưu {x, y, z, rz} với tool hướng xuống ⇒ tool đang nghiêng thì từ chối, tránh lưu sai tư thế.
 * @returns {{ok:boolean, point?:{x:number,y:number,z:number,rz:number}, code?:string, reason?:string}}
 */
export function pointFromRobot(yrc) {
  const f = yrc.kin.fk(yrc.q);
  if (f.axis && (Math.hypot(f.axis[0], f.axis[1]) > TEACH.VERTICAL_TOL || f.axis[2] > 0)) {
    return bad('TOOL_TILTED', 'tool không thẳng đứng — dùng ROBOT → "Dựng tool thẳng xuống" rồi dạy lại');
  }
  return { ok: true, point: { x: f.x / MM, y: f.y / MM, z: f.z / MM, rz: f.yaw / DEG } };
}
