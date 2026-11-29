// Dựng quỹ đạo cho một lệnh MOVJ / MOVL / MOVC (hàm thuần). NGUỒN DUY NHẤT cho cả bộ điều khiển (yrc.js), bước
// FWD/BWD và xem trước quỹ đạo (teach/pathPlan.js) ⇒ đường xem trước không thể khác đường chạy thật.
import { INFORM } from '../../config.js';
import { MM } from '../../utils/math.js';
import { MoveJ, MoveL, MoveC } from '../../kinematics/trajectory.js';
import { positionToPose } from './positions.js';
import { ERR } from './interpreter.js';

const fail = (error, code = ERR.MOVE_FAILED) => ({ ok: false, error, code });
const poseOf = (f) => ({ x: f.x, y: f.y, z: f.z, yaw: f.yaw });

/** Khớp nghiệm của điểm P### với gợi ý `q0` (nghiệm gần nhất, không quay thừa 360°). */
export function solvePoint(kin, pose, q0) {
  return kin.ik(pose, { ok: false, error: null, q: q0.slice() });
}

/**
 * @param {object} node lệnh di chuyển {op, pos, from?, arc?}
 * @param {{kin:object, lim:object, positions:Map<string,object>, q:number[], vj?:number, v_ms?:number}} ctx
 *   q: khớp lúc bắt đầu; vj: % cho MOVJ; v_ms: tốc độ TCP (m/s) cho MOVL / MOVC
 * @returns {{ok:true, kind:'J'|'L'|'C', m:object, duration:number}|{ok:false, error:string, code:string}}
 */
export function buildMotion(node, { kin, lim, positions, q, vj, v_ms }) {
  const pos = positions.get(node.pos);
  if (!pos) return fail(`không có vị trí ${node.pos}`, ERR.NO_POSITION);
  const pose = positionToPose(pos);
  if (node.op === 'MOVJ') {
    const r = solvePoint(kin, pose, q);
    if (!r.ok) return fail(`IK ${r.error} tại ${node.pos}`);
    const m = new MoveJ(q, r.q, lim, vj);
    return { ok: true, kind: 'J', m, duration: m.duration };
  }
  const ik = (p, o) => kin.ik(p, o);
  const here = poseOf(kin.fk(q));
  if (!node.arc) {
    // MOVL, và lệnh MOVC đầu nhóm (đi thẳng tới điểm đầu cung).
    const m = new MoveL(here, pose, v_ms, ik, q);
    return { ok: true, kind: 'L', m, duration: m.duration };
  }
  // Đoạn cung của MOVC: chỉ chạy khi TCP đang ở điểm đầu đoạn (chốt chặn, tránh nhảy khớp sang cung).
  const ids = [node.from, ...node.arc];
  const missing = ids.find((id) => !positions.has(id));
  if (missing) return fail(`không có vị trí ${missing}`, ERR.NO_POSITION);
  const [from, ...arc] = ids.map((id) => positionToPose(positions.get(id)));
  if (Math.hypot(here.x - from.x, here.y - from.y, here.z - from.z) > INFORM.ARC_START_TOL) {
    return fail(`MOVC ${node.pos}: TCP không ở điểm đầu cung ${node.from}`);
  }
  from.yaw = here.yaw;
  const m = new MoveC(from, pose, arc, v_ms, ik, q, INFORM.ARC_MIN_GAP);
  if (!m.valid) return fail(`MOVC: ${node.arc.join(', ')} trùng hoặc thẳng hàng, không dựng được cung`);
  return { ok: true, kind: 'C', m, duration: m.duration };
}

/** Ghi khớp tại thời điểm t của quỹ đạo vào `out`. @returns {boolean} false nếu IK lỗi giữa đường */
export function sampleMotion(motion, t, out) {
  if (motion.kind !== 'J') return motion.m.sampleQ(t, out);
  motion.m.sample(t, out);
  return true;
}
