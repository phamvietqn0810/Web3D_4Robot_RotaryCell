// Xử lý ảnh 2D thuần JS (Task 20): trừ nền → blob thân → tâm + góc bằng Image Moments → cắt ROI thẳng. Không THREE/DOM.
// Chỉ nhận ảnh `{ width, height, data: Uint8ClampedArray RGBA, hàng đầu = Bắc }` và ảnh nền; mọi bộ đệm cấp phát MỘT lần.
//
// Quy ước (khớp CLAUDE.md §4.10): u sang phải, v xuống dưới, tâm pixel = chỉ số + 0.5. Góc θ đo CCW nhìn từ trên (0° = +u).
//
// Image Moments (I = mặt nạ nhị phân):
//   m00 = ΣI, m10 = Σu·I, m01 = Σv·I;  u_c = m10/m00, v_c = m01/m00
//   μ20 = Σ(u−u_c)²I, μ02 = Σ(v−v_c)²I, μ11 = Σ(u−u_c)(v−v_c)I;  θ_trục = ½·atan2(2μ11, μ20 − μ02)   (v hướng xuống ⇒ CCW = −θ_trục)
// Đường viền thân VUÔNG có μ20 = μ02, μ11 = 0 nên θ_trục vô nghĩa; hướng thân lấy từ:
//   • mô-men bậc 4 của thân, M = Σ(x + iy)⁴ (x = u−u_c, y = −(v−v_c)): arg M = π + 4θ ⇒ θ mod 90° (chính xác dưới độ, dùng mọi pixel);
//   • tem 30×12 mm: mô-men bậc 2 cho trục dài (mod 180°) + vị trí khối mực lệch về đầu −x để chọn chiều (mod 360°).
//   θ cuối = θ mod 90° gần nhất với góc thô của tem ⇒ không bị ảnh hưởng khi tem dán lệch.
import { VISION } from '../config.js';
import { DEG } from '../utils/math.js';

const CV = VISION.CV;

/** RGB (0–255) → HSV: h độ [0,360), s và v ∈ [0,1]. */
export function rgbToHsv(r, g, b, out = {}) {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  out.h = h;
  out.s = max === 0 ? 0 : d / max;
  out.v = max / 255;
  return out;
}

/** Lệch tông màu (độ, 0–180) giữa hai góc hue. */
export function hueDiffDeg(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Đưa góc (độ) về (−180, 180]. */
export function wrap180(a) {
  let w = a % 360;
  if (w > 180) w -= 360;
  else if (w <= -180) w += 360;
  return w;
}

/** Công cụ trên mặt nạ w×h: giữ blob liên thông lớn nhất, lấp lỗ, mô-men. Bộ đệm nội bộ cấp một lần. */
export class BlobTools {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    const n = w * h;
    this._labels = new Int32Array(n);
    this._stack = new Int32Array(n);
    this._outside = new Uint8Array(n);
    this.m = { m00: 0, m10: 0, m01: 0, uc: 0, vc: 0, mu20: 0, mu02: 0, mu11: 0, axisCcw_deg: 0, anisotropy: 0 };
  }

  /** Chép blob 4-liên-thông lớn nhất của `src` (≠ 0) vào `dst` (0/1); trả số pixel của nó. */
  keepLargest(src, dst) {
    const { w, h, _labels: lab, _stack: st } = this;
    const n = w * h;
    lab.fill(0);
    dst.fill(0);
    let next = 0;
    let best = 0;
    let bestN = 0;
    for (let s = 0; s < n; s++) {
      if (!src[s] || lab[s]) continue;
      next++;
      let sp = 0;
      let cnt = 0;
      st[sp++] = s;
      lab[s] = next;
      while (sp) {
        const k = st[--sp];
        cnt++;
        const x = k % w;
        if (x > 0 && src[k - 1] && !lab[k - 1]) { lab[k - 1] = next; st[sp++] = k - 1; }
        if (x < w - 1 && src[k + 1] && !lab[k + 1]) { lab[k + 1] = next; st[sp++] = k + 1; }
        if (k >= w && src[k - w] && !lab[k - w]) { lab[k - w] = next; st[sp++] = k - w; }
        if (k < n - w && src[k + w] && !lab[k + w]) { lab[k + w] = next; st[sp++] = k + w; }
      }
      if (cnt > bestN) { bestN = cnt; best = next; }
    }
    if (best) for (let k = 0; k < n; k++) if (lab[k] === best) dst[k] = 1;
    return bestN;
  }

  /** Lấp mọi lỗ của mặt nạ (vùng 0 không nối được tới mép ảnh); sửa tại chỗ, trả diện tích mới. */
  fillHoles(mask) {
    const { w, h, _outside: out, _stack: st } = this;
    const n = w * h;
    out.fill(0);
    let sp = 0;
    const seed = (k) => { if (!mask[k] && !out[k]) { out[k] = 1; st[sp++] = k; } };
    for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    while (sp) {
      const k = st[--sp];
      const x = k % w;
      if (x > 0) seed(k - 1);
      if (x < w - 1) seed(k + 1);
      if (k >= w) seed(k - w);
      if (k < n - w) seed(k + w);
    }
    let area = 0;
    for (let k = 0; k < n; k++) { if (!out[k]) { mask[k] = 1; area++; } }
    return area;
  }

  /** Mô-men không gian + trung tâm bậc 2 của mặt nạ; kết quả ở `this.m`. */
  moments(mask) {
    const { w, h, m } = this;
    let m00 = 0; let m10 = 0; let m01 = 0;
    for (let v = 0, k = 0; v < h; v++) {
      for (let u = 0; u < w; u++, k++) if (mask[k]) { m00++; m10 += u + 0.5; m01 += v + 0.5; }
    }
    m.m00 = m00; m.m10 = m10; m.m01 = m01;
    if (m00 === 0) { m.uc = 0; m.vc = 0; m.mu20 = 0; m.mu02 = 0; m.mu11 = 0; m.axisCcw_deg = 0; m.anisotropy = 0; return m; }
    const uc = m10 / m00; const vc = m01 / m00;
    let mu20 = 0; let mu02 = 0; let mu11 = 0;
    for (let v = 0, k = 0; v < h; v++) {
      for (let u = 0; u < w; u++, k++) {
        if (!mask[k]) continue;
        const du = u + 0.5 - uc; const dv = v + 0.5 - vc;
        mu20 += du * du; mu02 += dv * dv; mu11 += du * dv;
      }
    }
    m.uc = uc; m.vc = vc; m.mu20 = mu20; m.mu02 = mu02; m.mu11 = mu11;
    m.axisCcw_deg = -0.5 * Math.atan2(2 * mu11, mu20 - mu02) / DEG;          // trục chính, góc CCW (mod 180°)
    m.anisotropy = Math.hypot(mu20 - mu02, 2 * mu11) / (mu20 + mu02);        // 0 = đẳng hướng (hình vuông), → 1 = que dài
    return m;
  }

  /** θ mod 90° (độ, [−45, 45)) của hình có đối xứng 4 lần, từ mô-men bậc 4 quanh (uc, vc); `.strength` = |M| / Σr⁴. */
  fourFold(mask, uc, vc) {
    const { w, h } = this;
    let re = 0; let im = 0; let r4 = 0;
    for (let v = 0, k = 0; v < h; v++) {
      for (let u = 0; u < w; u++, k++) {
        if (!mask[k]) continue;
        const x = u + 0.5 - uc; const y = -(v + 0.5 - vc);
        const a = x * x - y * y; const b = 2 * x * y;       // z² = a + ib
        re += a * a - b * b; im += 2 * a * b;                // z⁴
        r4 += (x * x + y * y) ** 2;
      }
    }
    let th = (Math.atan2(im, re) - Math.PI) / 4;             // hình vuông thẳng: M thực âm ⇒ arg = π ⇒ θ = 0
    if (th < -Math.PI / 4) th += Math.PI / 2;
    if (th >= Math.PI / 4) th -= Math.PI / 2;
    return { theta_deg: th / DEG, strength: r4 > 0 ? Math.hypot(re, im) / r4 : 0 };
  }
}

/**
 * Cắt và XOAY THẲNG vùng quanh thân: ROI có +x = hướng +x thân, +y (phía trên ảnh) = hướng +y thân (Bắc khi θ = 0).
 * Nội suy song tuyến; ngoài ảnh lấy pixel biên. Cùng tỉ lệ pixel với ảnh gốc.
 * @param {{width:number,height:number,data:Uint8ClampedArray}} img
 * @param {number} uc  tâm thân (px, tâm pixel = chỉ số + 0.5)
 * @param {number} vc
 * @param {number} theta_deg hướng thân CCW
 * @param {Uint8ClampedArray} out RGBA roi×roi
 * @param {number} roi cạnh ROI (px)
 */
export function cropUpright(img, uc, vc, theta_deg, out, roi) {
  const { width: W, height: H, data } = img;
  const c = Math.cos(theta_deg * DEG);
  const s = Math.sin(theta_deg * DEG);
  const half = roi / 2;
  for (let i = 0; i < roi; i++) {
    const ly = -(i + 0.5 - half);
    for (let j = 0; j < roi; j++) {
      const lx = j + 0.5 - half;
      const fu = uc + c * lx - s * ly - 0.5;
      const fv = vc - (s * lx + c * ly) - 0.5;
      let u0 = Math.floor(fu); let v0 = Math.floor(fv);
      const tu = fu - u0; const tv = fv - v0;
      let u1 = u0 + 1; let v1 = v0 + 1;
      u0 = u0 < 0 ? 0 : u0 > W - 1 ? W - 1 : u0; u1 = u1 < 0 ? 0 : u1 > W - 1 ? W - 1 : u1;
      v0 = v0 < 0 ? 0 : v0 > H - 1 ? H - 1 : v0; v1 = v1 < 0 ? 0 : v1 > H - 1 ? H - 1 : v1;
      const a = (v0 * W + u0) * 4; const b = (v0 * W + u1) * 4; const cc = (v1 * W + u0) * 4; const d = (v1 * W + u1) * 4;
      const o = (i * roi + j) * 4;
      for (let ch = 0; ch < 3; ch++) {
        out[o + ch] = (data[a + ch] * (1 - tu) + data[b + ch] * tu) * (1 - tv) + (data[cc + ch] * (1 - tu) + data[d + ch] * tu) * tv;
      }
      out[o + 3] = 255;
    }
  }
}

/** Bộ xử lý ảnh camera P1. Một thể hiện giữ ảnh nền và các bộ đệm; `process()` không cấp phát. */
export class CvProcessor {
  /** @param {{res?:number, roi?:number}} [o] cạnh ảnh vuông (px) và cạnh ROI (px) */
  constructor({ res = VISION.RES, roi = CV.ROI_PX } = {}) {
    this.res = res;
    this.roiPx = roi;
    const n = res * res;
    this.bg = new Uint8ClampedArray(n * 4);
    this.hasBackground = false;
    this._fg = new Uint8Array(n);
    this.mask = new Uint8Array(n);          // blob thân đã lấp lỗ (để hiển thị "mặt nạ nhị phân")
    this._white = new Uint8Array(n);
    this._tem = new Uint8Array(n);
    this._ink = new Uint8Array(n);
    this.roi = new Uint8ClampedArray(roi * roi * 4);
    this.tools = new BlobTools(res, res);
    this.result = {
      found: false, reason: 'no-background', u: 0, v: 0, theta_deg: 0, theta90_deg: 0, areaPx: 0,
      thetaResolved: false, outlineAnisotropy: 0, fourFoldStrength: 0,
      tem: { found: false, u: 0, v: 0, axisCcw_deg: 0, theta_deg: 0, areaPx: 0 },
      moments: { mu20: 0, mu02: 0, mu11: 0 },
    };
  }

  /** Lưu ảnh nền tham chiếu (băng tải trống) — tương đương `Get Background`. */
  setBackground(img) {
    if (img.width !== this.res || img.height !== this.res) throw new Error('Ảnh nền sai kích thước');
    this.bg.set(img.data);
    this.hasBackground = true;
  }

  /**
   * Tìm thân trong ảnh. Kết quả (đối tượng dùng lại, ghi đè ở lần gọi sau) ở `this.result`:
   * `found`, tâm `(u, v)` px, `theta_deg` (CCW, 360°), `tem`, và ROI thẳng ở `this.roi`.
   */
  process(img) {
    const r = this.result;
    r.found = false;
    r.thetaResolved = false;
    r.tem.found = false;
    if (!this.hasBackground) { r.reason = 'no-background'; return r; }
    if (img.width !== this.res || img.height !== this.res) throw new Error('Ảnh sai kích thước');
    const { data } = img;
    const bg = this.bg;
    const n = this.res * this.res;

    // 1) Trừ nền: chỉ tính phần SÁNG HƠN nền ⇒ bóng đổ (tối hơn nền) không lọt vào mặt nạ.
    const fg = this._fg;
    for (let k = 0, i = 0; k < n; k++, i += 4) {
      const sum = data[i] + data[i + 1] + data[i + 2];
      fg[k] = sum - (bg[i] + bg[i + 1] + bg[i + 2]) > CV.FG_DELTA && sum >= CV.FG_MIN_SUM ? 1 : 0;
    }
    // 2) Blob thân lớn nhất, lấp lỗ (vết xước tối, khối mực…).
    const area = this.tools.keepLargest(fg, this.mask);
    if (area < CV.MIN_BLOB_PX) { r.reason = 'no-object'; return r; }
    r.areaPx = this.tools.fillHoles(this.mask);

    // 3) Tâm thân + mô-men (hình vuông ⇒ gần đẳng hướng).
    const m = this.tools.moments(this.mask);
    r.u = m.uc; r.v = m.vc;
    r.outlineAnisotropy = m.anisotropy;
    r.moments.mu20 = m.mu20; r.moments.mu02 = m.mu02; r.moments.mu11 = m.mu11;

    // 4) θ mod 90° từ mô-men bậc 4 của thân.
    const f = this.tools.fourFold(this.mask, m.uc, m.vc);
    r.theta90_deg = f.theta_deg;
    r.fourFoldStrength = f.strength;

    // 5) Tem (trắng trong HSV) bên trong thân → trục dài + chiều từ khối mực ⇒ góc thô 360°.
    const white = this._white;
    const vMin = CV.WHITE_V_MIN * 255;
    for (let k = 0, i = 0; k < n; k++, i += 4) {
      white[k] = 0;
      if (!this.mask[k]) continue;
      const mx = Math.max(data[i], data[i + 1], data[i + 2]);
      const mn = Math.min(data[i], data[i + 1], data[i + 2]);
      if (mx >= vMin && mx - mn <= CV.WHITE_S_MAX * mx) white[k] = 1;
    }
    const temArea = this.tools.keepLargest(white, this._tem);
    let coarse = null;
    if (temArea >= CV.TEM_MIN_PX) {
      const white2 = this._ink;                       // dùng tạm làm bản sao khối trắng (trước khi lấp lỗ)
      white2.set(this._tem);
      this.tools.fillHoles(this._tem);
      const t = this.tools.moments(this._tem);
      let inkU = 0; let inkV = 0; let inkN = 0;
      for (let k = 0; k < n; k++) {
        if (this._tem[k] && !white2[k]) { inkN++; inkU += (k % this.res) + 0.5; inkV += Math.floor(k / this.res) + 0.5; }
      }
      let a = t.axisCcw_deg;
      if (inkN > 0) {
        const dx = inkU / inkN - t.uc; const dy = -(inkV / inkN - t.vc);       // từ tâm tem tới trọng tâm mực (CCW)
        if (dx * Math.cos(a * DEG) + dy * Math.sin(a * DEG) > 0) a += 180;    // mực phải nằm ở đầu −x
      }
      r.tem.found = true;
      r.tem.u = t.uc; r.tem.v = t.vc; r.tem.areaPx = t.m00;
      r.tem.axisCcw_deg = t.axisCcw_deg;
      r.tem.theta_deg = wrap180(a);
      coarse = r.tem.theta_deg;
    }
    // 6) Chốt θ: θ mod 90° gần góc thô của tem nhất (tem lệch tới 15° vẫn đúng quadrant).
    if (coarse !== null) {
      r.theta_deg = wrap180(r.theta90_deg + 90 * Math.round((coarse - r.theta90_deg) / 90));
      r.thetaResolved = true;
    } else {
      r.theta_deg = r.theta90_deg;               // không thấy tem: chỉ biết mod 90°, báo `thetaResolved = false`
    }

    // 7) ROI thẳng cho bộ phân loại.
    cropUpright(img, r.u, r.v, r.theta_deg, this.roi, this.roiPx);
    r.found = true;
    r.reason = 'ok';
    return r;
  }
}
