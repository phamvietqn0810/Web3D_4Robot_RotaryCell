// Dữ liệu mà màn hình Teach Pendant hiển thị (hàm thuần): nhãn/khoá phím trục và CURRENT POSITION.
import { MM, DEG } from '../../utils/math.js';
import { toFrame } from '../../kinematics/frames.js';

const CART_LABELS = Object.freeze(['X', 'Y', 'Z', 'Rx', 'Ry', 'Rz']);
const AXIS_NAMES_6 = 'SLURBT';       // tên trục Yaskawa ↔ J1…J6
const RX = 3;
const RY = 4;

const free = (label) => ({ label, locked: false, reason: '' });
const locked = (label, reason) => ({ label, locked: true, reason });

/**
 * Nhãn + trạng thái khoá của 6 hàng phím trục.
 * @param {{dof:number}} cfg
 * @param {'JOINT'|'BASE'|'TOOL'|'USER'} coord
 * @param {boolean} hasUserFrame
 */
export function axisKeysFor(cfg, coord, hasUserFrame) {
  const six = cfg.dof === 6;
  if (coord === 'JOINT') {
    return CART_LABELS.map((_, i) => {
      if (i >= cfg.dof) return locked('—', `SCARA chỉ có ${cfg.dof} trục`);
      return free(six ? `${AXIS_NAMES_6[i]} · J${i + 1}` : `J${i + 1}`);
    });
  }
  return CART_LABELS.map((label, i) => {
    if (i === RX || i === RY) {
      return locked(label, six ? 'Mô hình 6-DOF giữ tool hướng xuống (J4 = 0, J5 = 90° − J2 − J3) ⇒ khoá Rx/Ry'
        : 'SCARA 4 bậc chỉ xoay quanh Z ⇒ không có Rx/Ry');
    }
    if (coord === 'USER' && !hasUserFrame) return locked(label, 'Chưa có User Frame — ROBOT → User Frame (ORG / XX / XY)');
    return free(label);
  });
}

const toMmDeg = (p) => ({ x: p.x / MM, y: p.y / MM, z: p.z / MM, rz: p.yaw / DEG });

/**
 * CURRENT POSITION: khớp (° · mm với J3 SCARA), pose BF và pose trong User Frame (mm, °).
 * @returns {{joints:{value:number,unit:string}[], base:object, user:object|null}}
 */
export function currentPosition(yrc, userFrame) {
  const tcp = yrc.getTcp();
  return {
    joints: yrc.q.map((v, i) => (yrc.lim.kinds[i] === 'p' ? { value: v / MM, unit: 'mm' } : { value: v / DEG, unit: '°' })),
    base: toMmDeg(tcp),
    user: userFrame ? toMmDeg(toFrame(userFrame, tcp)) : null,
  };
}
