// Một bước jog tay của Teach Pendant (Model thuần): tính khớp đích cho đúng MỘT bước SIM_DT rồi giao cho YRC.jogTo
// (giữ nguyên kiểm tra giới hạn khớp + vùng AABB ⇒ jog không bao giờ gây ZONE VIOLATION).
// Mọi bước đều bị kẹp tốc độ TCP ≤ TEACH.MAX_TCP_SPEED_MM_S.
import { TEACH } from '../../config.js';
import { MM, DEG, clamp } from '../../utils/math.js';
import { IK_ERROR, violation } from '../../kinematics/limits.js';

const MAX_TCP_SPEED = TEACH.MAX_TCP_SPEED_MM_S * MM;   // m/s
const CAP_MARGIN = 1 - 1e-9;                           // bù làm tròn để không vượt giới hạn dù một ulp
const JUMP_RATIO = 1.5;                                // sau khi đã thu nhỏ bước mà khớp vẫn đòi đi xa ⇒ nghiệm gián đoạn
const DONE_EPS = 1e-12;

const IK_TEXT = Object.freeze({
  [IK_ERROR.UNREACHABLE]: 'điểm đích ngoài tầm với',
  [IK_ERROR.SINGULAR]: 'gần điểm kỳ dị',
  [IK_ERROR.JOINT_LIMIT]: 'chạm giới hạn khớp',
});

const fkPos = (yrc, q) => {
  const f = yrc.kin.fk(q);
  return { x: f.x, y: f.y, z: f.z, yaw: f.yaw };
};

const ikNear = (yrc, pose) => yrc.kin.ik(pose, { ok: false, error: null, q: yrc.q.slice() });

/** Thu nhỏ bước q → cand (tại chỗ) cho tới khi TCP đi không quá MAX_TCP_SPEED·dt. */
function capTcpStep(yrc, cand, dt) {
  const from = fkPos(yrc, yrc.q);
  const max = MAX_TCP_SPEED * dt;
  for (let k = 0; k < 4; k++) {
    const to = fkPos(yrc, cand);
    const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    if (d <= max) return;
    const s = (max / d) * CAP_MARGIN;
    for (let i = 0; i < cand.length; i++) cand[i] = yrc.q[i] + (cand[i] - yrc.q[i]) * s;
  }
}

/**
 * Jog JOINT liên tục: `vel[i]` (rad/s hoặc m/s). Khớp tới giới hạn mềm thì dừng đúng tại giới hạn.
 * @returns {{ok:boolean, reason?:string}}
 */
export function stepJoint(yrc, vel, dt) {
  const { min, max } = yrc.lim;
  const cand = yrc.q.slice();
  let blocked = -1;
  let moved = false;
  for (let i = 0; i < cand.length; i++) {
    if (!vel[i]) continue;
    cand[i] = clamp(yrc.q[i] + vel[i] * dt, min[i], max[i]);
    if (Math.abs(cand[i] - yrc.q[i]) > DONE_EPS) moved = true;
    else blocked = i;
  }
  if (!moved) return blocked < 0 ? { ok: true } : { ok: false, reason: `J${blocked + 1} đã tới giới hạn khớp` };
  capTcpStep(yrc, cand, dt);
  return yrc.jogTo(cand, 1);
}

/**
 * Đi dần tới khớp đích (các khớp tới cùng lúc) với tốc độ `rates[i]`. Dùng cho INCH khớp, Work Home Pos, dựng tool.
 * @returns {{ok:boolean, reason?:string, done?:boolean}}
 */
export function stepToward(yrc, target, rates, dt) {
  let need = 0;
  for (let i = 0; i < target.length; i++) need = Math.max(need, Math.abs(target[i] - yrc.q[i]) / (rates[i] * dt));
  if (need <= DONE_EPS) return { ok: true, done: true };
  const cand = target.map((v, i) => (need <= 1 ? v : yrc.q[i] + (v - yrc.q[i]) / need));
  capTcpStep(yrc, cand, dt);
  const r = yrc.jogTo(cand, 1);
  return { ...r, done: r.ok && cand.every((v, i) => Math.abs(target[i] - v) <= DONE_EPS) };
}

/**
 * Jog Descartes chỉ hợp lệ khi khớp hiện tại CHÍNH LÀ nghiệm IK của pose hiện tại (khuỷu hướng lên, tool thẳng
 * đứng, SCARA J2 < 0). Nếu không, bước IK đầu tiên sẽ làm khớp nhảy sang cấu hình khác.
 * @returns {{ok:boolean, reason?:string}}
 */
export function cartesianReady(yrc) {
  const r = ikNear(yrc, fkPos(yrc, yrc.q));
  const same = r.ok && r.q.every((v, i) => Math.abs(v - yrc.q[i]) <= TEACH.CONFIG_TOL);
  if (same) return { ok: true };
  if (yrc.cfg.dof === 4) {
    return { ok: false, reason: 'SCARA đang ở cấu hình tay ngược (cần J2 < 0) — dùng JOINT đưa J2 về âm' };
  }
  const tilted = Math.abs(yrc.q[3]) > TEACH.CONFIG_TOL
    || Math.abs(yrc.kin.fk(yrc.q).axis[2] + 1) > TEACH.CONFIG_TOL;
  return {
    ok: false,
    reason: tilted
      ? 'tool không thẳng đứng — dùng ROBOT → "Dựng tool thẳng xuống" (J4 = 0, J5 = 90° − J2 − J3)'
      : 'khớp không đúng cấu hình khuỷu hướng lên — dùng JOINT hoặc Work Home Pos',
  };
}

function ikFailure(yrc, r) {
  if (r.error !== IK_ERROR.JOINT_LIMIT) return IK_TEXT[r.error] || r.error;
  const j = violation(r.q, yrc.lim);
  return j < 0 ? IK_TEXT[r.error] : `J${j + 1} chạm giới hạn khớp`;
}

/** Khớp nào đòi đi nhiều nhất so với trần tốc độ jog Descartes: { need, joint }. need ≤ 1 là đi kịp. */
function jointDemand(yrc, q, dt) {
  let need = 0;
  let joint = 0;
  for (let i = 0; i < q.length; i++) {
    const n = Math.abs(q[i] - yrc.q[i]) / (yrc.lim.maxSpeed[i] * TEACH.CART_JOINT_FRAC * dt);
    if (n > need) { need = n; joint = i; }
  }
  return { need, joint };
}

/**
 * Dịch TCP một bước `delta` {x,y,z (m), yaw (rad)} theo đường thẳng. Gần kỳ dị thì thu nhỏ bước (TCP chậm lại).
 * @returns {{ok:boolean, reason?:string, scale?:number}} scale = tỉ lệ bước thực sự đi được (0…1]
 */
export function stepCartesian(yrc, delta, dt) {
  const f = fkPos(yrc, yrc.q);
  const at = (s) => ikNear(yrc, { x: f.x + delta.x * s, y: f.y + delta.y * s, z: f.z + delta.z * s, yaw: f.yaw + delta.yaw * s });
  const len = Math.hypot(delta.x, delta.y, delta.z);
  let scale = len > 0 ? Math.min(1, (MAX_TCP_SPEED * dt * CAP_MARGIN) / len) : 1;
  let r = at(scale);
  if (!r.ok) return { ok: false, reason: ikFailure(yrc, r) };
  let d = jointDemand(yrc, r.q, dt);
  if (d.need > 1) {
    scale /= d.need;
    r = at(scale);
    if (!r.ok) return { ok: false, reason: ikFailure(yrc, r) };
    d = jointDemand(yrc, r.q, dt);
    if (d.need > JUMP_RATIO) return { ok: false, reason: `J${d.joint + 1} tới giới hạn / gần kỳ dị — không đi tiếp theo hướng này` };
  }
  const res = yrc.jogTo(r.q, 1);
  return res.ok ? { ok: true, scale } : res;
}

/** Khớp đích "tool thẳng xuống" (6-DOF): giữ J1, J2, J3, J6; J4 = 0, J5 = 90° − J2 − J3. */
export function toolDownTarget(q) {
  const t = q.slice();
  t[3] = 0;
  let j5 = (90 * DEG - q[1] - q[2]) % (360 * DEG);
  if (j5 > 180 * DEG) j5 -= 360 * DEG;
  if (j5 <= -180 * DEG) j5 += 360 * DEG;
  t[4] = j5;
  return t;
}
