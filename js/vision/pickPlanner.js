// Kế hoạch gắp / đặt của R1 theo tư thế đo được (Task 21, CLAUDE.md §6.4.1). Toán thuần, không THREE/DOM.
//
// Thân vuông đối xứng 90° nên đầu hút gắp ở yaw θ_eff = θ − 90°·k cũng đúng. Với SCARA R1 tại P1, J4 ≈ J4_nom + θ_eff
// (J4_nom ≈ 171.7° ở θ = 0), nên θ > ~13° sẽ đẩy J4 sát/vượt giới hạn +200°: khi đó gắp ở θ − 90°.
// Thân cầm lệch δ = 90°·k so với đầu hút ⇒ đặt tại Ô1 với yaw đầu hút = yaw danh định − δ để thân vào nest đúng hướng.
import { VISION } from '../config.js';
import { DEG } from '../utils/math.js';
import { wrapDeg } from './calibration.js';

const P = VISION.PICK;

export class PickPlanner {
  /**
   * @param {{ik:Function}} kin động học của robot
   * @param {{min:number[], max:number[]}} limits giới hạn khớp (rad / m)
   * @param {{x:number,y:number,z:number,yaw:number}} nominal điểm gắp danh định (BF, m, rad)
   * @param {number[]} homeQ khớp tại HOME (gợi ý IK để nhận nghiệm liên tục từ HOME)
   * @param {number} yawCfg_deg yaw của đế robot (độ) — đổi θ thế giới ↔ yaw BF
   * @param {number} alignedRz_deg yaw BF làm thân/đầu hút trùng hướng thế giới 0° (yaw đặt danh định)
   * @param {number} j4Index chỉ số khớp quay đầu công tác (SCARA: 3)
   */
  constructor({ kin, limits, nominal, homeQ, yawCfg_deg, alignedRz_deg, j4Index = 3 }) {
    this.kin = kin;
    this.nominal = nominal;
    this.yawCfg = yawCfg_deg;
    this.alignedRz = alignedRz_deg;
    this.j4 = j4Index;
    this.j4Max = (limits.max[j4Index] / DEG) - P.J4_MARGIN_DEG;
    this.j4Min = (limits.min[j4Index] / DEG) + P.J4_MARGIN_DEG;
    const r = kin.ik(nominal, { ok: false, error: null, q: homeQ.slice() });
    if (!r.ok) throw new Error(`PickPlanner: IK điểm gắp danh định thất bại: ${r.error}`);
    this.qNom = r.q.slice();
    this.j4Nom = r.q[j4Index] / DEG;        // J4 liên tục tại θ_eff = 0 (nghiệm gần HOME)
    this._ik = { ok: false, error: null, q: [] };
    this.out = { x_mm: 0, y_mm: 0, rzPick_deg: 0, rzPlace_deg: 0, k: 0, grip_deg: 0, theta_eff_deg: 0, j4Pick_deg: 0, ok: true };
  }

  /**
   * @param {number} x_mm tâm thân trong BF (mm)
   * @param {number} y_mm
   * @param {number} theta_deg hướng thân trong thế giới (độ, CCW)
   * @returns {{x_mm:number,y_mm:number,rzPick_deg:number,rzPlace_deg:number,k:number,grip_deg:number,theta_eff_deg:number,j4Pick_deg:number,ok:boolean}}
   *   `ok = false` khi không có k nào cho J4 an toàn (không xảy ra với θ ∈ [−45°, +45°])
   */
  plan(x_mm, y_mm, theta_deg) {
    const o = this.out;
    o.x_mm = x_mm;
    o.y_mm = y_mm;
    o.ok = false;
    for (const k of [0, 1, -1]) {
      const thEff = wrapDeg(theta_deg - P.FOLD_DEG * k);
      const rz = wrapDeg(thEff - this.yawCfg);
      this._ik.q = this.qNom.slice();                       // gợi ý = nghiệm liên tục tại điểm danh định
      const r = this.kin.ik({ x: x_mm * 0.001, y: y_mm * 0.001, z: this.nominal.z, yaw: rz * DEG }, this._ik);
      if (!r.ok) continue;
      const j4 = r.q[this.j4] / DEG;
      const expect = this.j4Nom + thEff;                    // J4 liên tục dự đoán khi chỉ xoay yaw
      if (j4 < this.j4Min || j4 > this.j4Max || Math.abs(j4 - expect) > P.J4_TRACK_TOL_DEG) continue;
      o.k = k;
      o.grip_deg = P.FOLD_DEG * k;
      o.theta_eff_deg = thEff;
      o.rzPick_deg = rz;
      o.rzPlace_deg = wrapDeg(this.alignedRz - o.grip_deg);
      o.j4Pick_deg = j4;
      o.ok = true;
      return o;
    }
    return o;
  }
}
