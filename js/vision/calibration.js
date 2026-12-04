// Hiệu chuẩn camera P1: pixel (u, v) + góc ảnh θ → Robot World → Base Frame R1 (mm, độ). Toán thuần, không THREE/DOM.
//
// Quy ước ảnh: u sang phải (Đông), v xuống dưới (Nam); pixel (0,0) là góc trên trái, tâm pixel ở (u + 0.5, v + 0.5).
// Đặt p = (u, −v) (trục "lên" trùng Bắc) thì ảnh → Robot World là một phép đồng dạng thuận (không phản chiếu):
//     [X]   [cos φ  −sin φ] [u ]       [tx]
//     [Y] = s [sin φ   cos φ] [−v] +  [ty]          (mm)
// Danh định: s = FOV/RES (mm/px), φ = 0, (tx, ty) đưa tâm ảnh về tâm ống kính. `fit()` ước lượng lại 4 tham số này
// từ các cặp điểm đã biết (như bước hiệu chuẩn tay–mắt ở Bài 5) và trả sai số RMS.
import { VISION, INFEED, ROBOTS } from '../config.js';
import { DEG } from '../utils/math.js';
import { tToRxyz, robotWorldToBf } from '../utils/coords.js';

/** Đưa góc về (−180, 180]. */
export function wrapDeg(a) {
  let w = a % 360;
  if (w > 180) w -= 360;
  else if (w <= -180) w += 360;
  return w;
}

/** Góc ảnh (độ, CCW nhìn từ trên) của vectơ pixel (du, dv): dv hướng xuống nên đảo dấu. */
export function imageAngleDeg(du, dv) {
  return Math.atan2(-dv, du) / DEG;
}

export class VisionCalibration {
  /**
   * @param {{s_mm_px:number, phi_deg:number, tx_mm:number, ty_mm:number, robotId?:string, res?:number}} p
   */
  constructor({ s_mm_px, phi_deg, tx_mm, ty_mm, robotId = 'R1', res = VISION.RES }) {
    this.s = s_mm_px;
    this.phi = phi_deg;
    this.tx = tx_mm;
    this.ty = ty_mm;
    this.res = res;
    this.robotId = robotId;
    this.rmsError_mm = 0;           // chỉ có nghĩa với bản `fit`
  }

  /** Hiệu chuẩn danh định từ `config.js` (camera đặt đúng thiết kế). */
  static nominal(robotId = 'R1') {
    const s = (VISION.FOV * 1000) / VISION.RES;
    const lens = tToRxyz(INFEED.camera.lensX, 0, INFEED.camera.lensZ);
    const half = VISION.RES / 2;
    // tâm ảnh (u = v = RES/2) ↔ tâm ống kính ⇒ t = lens − s·(half, −half)
    return new VisionCalibration({ s_mm_px: s, phi_deg: 0, tx_mm: lens.x_mm - s * half, ty_mm: lens.y_mm + s * half, robotId });
  }

  /**
   * Ước lượng s, φ, t theo bình phương tối thiểu (đồng dạng 2D, Umeyama) từ ≥ 2 cặp (pixel ↔ Robot World mm).
   * @param {{u:number, v:number, X_mm:number, Y_mm:number}[]} pairs
   * @returns {VisionCalibration}
   */
  static fit(pairs, { robotId = 'R1', res = VISION.RES } = {}) {
    if (pairs.length < 2) throw new Error('Hiệu chuẩn cần ít nhất 2 cặp điểm');
    const n = pairs.length;
    let pu = 0; let pv = 0; let qx = 0; let qy = 0;
    for (const c of pairs) { pu += c.u; pv += -c.v; qx += c.X_mm; qy += c.Y_mm; }
    pu /= n; pv /= n; qx /= n; qy /= n;
    let dot = 0; let cross = 0; let norm = 0;
    for (const c of pairs) {
      const ax = c.u - pu; const ay = -c.v - pv;
      const bx = c.X_mm - qx; const by = c.Y_mm - qy;
      dot += ax * bx + ay * by;
      cross += ax * by - ay * bx;
      norm += ax * ax + ay * ay;
    }
    if (norm < 1e-12) throw new Error('Các điểm hiệu chuẩn trùng nhau');
    const phi = Math.atan2(cross, dot);
    const s = Math.hypot(dot, cross) / norm;
    const c = Math.cos(phi); const sn = Math.sin(phi);
    const cal = new VisionCalibration({
      s_mm_px: s, phi_deg: phi / DEG, robotId, res,
      tx_mm: qx - s * (c * pu - sn * pv), ty_mm: qy - s * (sn * pu + c * pv),
    });
    let sq = 0;
    const o = {};
    for (const q of pairs) {
      cal.pixelToWorldMm(q.u, q.v, o);
      sq += (o.X_mm - q.X_mm) ** 2 + (o.Y_mm - q.Y_mm) ** 2;
    }
    cal.rmsError_mm = Math.sqrt(sq / n);
    return cal;
  }

  /** Pixel (có thể lẻ) → Robot World (mm). Toạ độ pixel dùng quy ước tâm pixel = chỉ số + 0.5 (người gọi tự cộng). */
  pixelToWorldMm(u, v, out = {}) {
    const c = Math.cos(this.phi * DEG);
    const sn = Math.sin(this.phi * DEG);
    out.X_mm = this.tx + this.s * (c * u + sn * v);          // (−v) đã khai triển: −sinφ·(−v) = +sinφ·v
    out.Y_mm = this.ty + this.s * (sn * u - c * v);
    return out;
  }

  /** Robot World (mm) → pixel (nghịch đảo của `pixelToWorldMm`). */
  worldMmToPixel(X_mm, Y_mm, out = {}) {
    const c = Math.cos(this.phi * DEG);
    const sn = Math.sin(this.phi * DEG);
    const dx = (X_mm - this.tx) / this.s;
    const dy = (Y_mm - this.ty) / this.s;
    out.u = c * dx + sn * dy;
    out.v = sn * dx - c * dy;
    return out;
  }

  /** Góc trong ảnh (độ, CCW nhìn từ trên) → góc trong Robot World. */
  imageToWorldAngleDeg(theta_img_deg) {
    return wrapDeg(theta_img_deg + this.phi);
  }

  /**
   * Pixel + góc ảnh → toạ độ trong Base Frame của robot (mm, độ): đúng thứ R1 cần để gắp có xoay.
   * @param {number} u hoành độ pixel (tâm pixel = chỉ số + 0.5)
   * @param {number} v tung độ pixel
   * @param {number} theta_img_deg hướng vật trong ảnh (CCW nhìn từ trên)
   * @returns {{x_mm:number, y_mm:number, rz_deg:number, X_mm:number, Y_mm:number, theta_world_deg:number}}
   */
  pixelToBf(u, v, theta_img_deg = 0, out = {}) {
    this.pixelToWorldMm(u, v, out);
    return this.worldMmToBf(out.X_mm, out.Y_mm, this.imageToWorldAngleDeg(theta_img_deg), out);
  }

  /**
   * Robot World (mm) + hướng thế giới (độ, CCW) → Base Frame của robot. Dùng cho cả đường "oracle" (không qua ảnh).
   * @returns {{x_mm:number, y_mm:number, rz_deg:number, X_mm:number, Y_mm:number, theta_world_deg:number}}
   */
  worldMmToBf(X_mm, Y_mm, theta_world_deg, out = {}) {
    const cfg = ROBOTS[this.robotId];
    const b = tToRxyz(cfg.base.x, 0, cfg.base.z);
    out.X_mm = X_mm;
    out.Y_mm = Y_mm;
    robotWorldToBf(b.x_mm, b.y_mm, cfg.yawDeg, X_mm, Y_mm, out);
    out.theta_world_deg = theta_world_deg;
    out.rz_deg = wrapDeg(theta_world_deg - cfg.yawDeg);   // yaw của tool trong BF để trùng hướng vật
    return out;
  }
}
