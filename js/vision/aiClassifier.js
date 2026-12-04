// Bộ phân loại khuyết tật từ ảnh (Task 20). Chỉ nhận ROI RGBA đã xoay thẳng của `CvProcessor` — không biết gì về model/PLC.
//   Lớp: OK · NG_SCRATCH (xước) · NG_MISALIGN (tem dán lệch) · NG_COLOR (đáy sai màu)
// Hai chế độ:
//   'features' (mặc định, JS thuần, không mạng): đo đặc trưng trên pixel — màu đáy (HSV của trung vị), vết xước (pixel lệch
//              độ sáng khỏi trung vị đáy), tem lệch/xoay so với vị trí danh định trong khung thân.
//   'onnx'     (tuỳ chọn): onnxruntime-web nạp bằng import() động (CLAUDE.md §1) + mô hình .onnx của người dùng
//              (đầu vào [1,3,64,64] float32 ∈ [0,1] = ảnh cắt giữa ROI; đầu ra 4 logit theo CLASSES). Lỗi bất kỳ ⇒ về 'features'.
import { VISION, PRODUCT } from '../config.js';
import { DEG, MM } from '../utils/math.js';
import { BlobTools, rgbToHsv, hueDiffDeg } from './cvProcessor.js';

const CL = VISION.CLASSIFY;
const CV = VISION.CV;
export const CLASSES = CL.CLASSES;
/** Mã lớp → tên loại lỗi (dùng chung với bên gọi). */
export const KIND_OF_CODE = Object.freeze({ OK: null, NG_SCRATCH: 'scratch', NG_MISALIGN: 'misalign', NG_COLOR: 'color' });

const FLOOR_HALF_MM = (PRODUCT.body.w / 2 - PRODUCT.body.wall) / MM;

/** Phân loại bằng đặc trưng ảnh (JS thuần). Bộ đệm cấp một lần; kết quả là đối tượng dùng lại. */
export class FeatureClassifier {
  /** @param {{roi?:number, mmPerPx?:number}} [o] cạnh ROI (px) và kích thước pixel (mm) */
  constructor({ roi = CV.ROI_PX, mmPerPx = (VISION.FOV * 1000) / VISION.RES } = {}) {
    this.roi = roi;
    this.s = mmPerPx;
    const n = roi * roi;
    this.tools = new BlobTools(roi, roi);
    this._white = new Uint8Array(n);
    this._tem = new Uint8Array(n);
    this._keep = new Uint8Array(n);
    this._hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
    this._hsv = { h: 0, s: 0, v: 0 };
    const ok = rgbToHsv(...hexRgb(VISION.FLOOR_OK), {});
    this.okHue = ok.h;
    this.result = {
      code: 'OK', ng: false, kind: null, mode: 'features', confidence: 1,
      scores: { scratch: 0, misalign: 0, color: 0 },
      features: {
        temFound: false, temDx_mm: 0, temDy_mm: 0, temRot_deg: 0, temShift_mm: 0,
        floorRgb: [0, 0, 0], floorHue: 0, floorSat: 0, hueDiff: 0, scratchPx: 0,
      },
    };
  }

  /** @param {Uint8ClampedArray} rgba ROI roi×roi đã xoay thẳng (tem danh định ở phía trên) */
  classify(rgba) {
    const { roi, s, tools, _white: white, _tem: tem, _keep: keep, _hist: hist } = this;
    const half = roi / 2;
    const lim = FLOOR_HALF_MM / s;                        // nửa đáy lòng (px)
    const inner = (FLOOR_HALF_MM - CL.FLOOR_MARGIN_MM) / s;
    const f = this.result.features;

    // 1) Tem: pixel trắng (HSV) trong lòng thân → khối đặc → tâm + góc (khung thân, y lên).
    white.fill(0);
    for (let i = 0; i < roi; i++) {
      for (let j = 0; j < roi; j++) {
        if (Math.abs(j + 0.5 - half) > lim || Math.abs(i + 0.5 - half) > lim) continue;
        const o = (i * roi + j) * 4;
        const mx = Math.max(rgba[o], rgba[o + 1], rgba[o + 2]);
        const mn = Math.min(rgba[o], rgba[o + 1], rgba[o + 2]);
        if (mx >= CV.WHITE_V_MIN * 255 && mx - mn <= CV.WHITE_S_MAX * mx) white[i * roi + j] = 1;
      }
    }
    const temPx = tools.keepLargest(white, tem);
    let cx = 0; let cy = 0; let rot = 0;
    f.temFound = temPx >= CV.TEM_MIN_PX;
    if (f.temFound) {
      tools.fillHoles(tem);
      const m = tools.moments(tem);
      cx = (m.uc - half) * s;                              // mm, +x phải
      cy = -(m.vc - half) * s;                             // mm, +y lên (phía trên ROI)
      rot = m.axisCcw_deg;                                 // mod 180°, trục dài ≈ +x thân
      rot = ((rot + 90) % 180 + 180) % 180 - 90;
    }
    const nomY = VISION.TEM.y_mm;
    f.temDx_mm = cx; f.temDy_mm = f.temFound ? cy - nomY : 0; f.temRot_deg = rot;
    f.temShift_mm = f.temFound ? Math.hypot(cx, cy - nomY) : 0;

    // 2) Vùng đáy cần xét: trong lòng (bỏ dải sát thành), loại chỗ tem (hình chữ nhật xoay, nới TEM_PAD).
    const padX = (VISION.TEM.w_mm / 2 + CL.TEM_PAD_MM) / s;
    const padY = (VISION.TEM.h_mm / 2 + CL.TEM_PAD_MM) / s;
    const tcx = f.temFound ? cx / s : 0; const tcy = f.temFound ? cy / s : nomY / s;
    const c = Math.cos(rot * DEG); const sn = Math.sin(rot * DEG);
    hist[0].fill(0); hist[1].fill(0); hist[2].fill(0);
    let nFloor = 0;
    keep.fill(0);
    for (let i = 0; i < roi; i++) {
      const y = -(i + 0.5 - half);
      for (let j = 0; j < roi; j++) {
        const x = j + 0.5 - half;
        if (Math.abs(x) > inner || Math.abs(y) > inner) continue;
        const dx = x - tcx; const dy = y - tcy;
        if (Math.abs(c * dx + sn * dy) <= padX && Math.abs(-sn * dx + c * dy) <= padY) continue;   // dưới / sát tem
        const o = (i * roi + j) * 4;
        hist[0][rgba[o]]++; hist[1][rgba[o + 1]]++; hist[2][rgba[o + 2]]++;
        keep[i * roi + j] = 1;
        nFloor++;
      }
    }

    // 3) Màu đáy = trung vị từng kênh (bền với vết xước), đổi sang HSV.
    const med = f.floorRgb;
    for (let ch = 0; ch < 3; ch++) {
      let acc = 0; let v = 0;
      const target = nFloor / 2;
      for (; v < 255; v++) { acc += hist[ch][v]; if (acc >= target) break; }
      med[ch] = v;
    }
    const hsv = rgbToHsv(med[0], med[1], med[2], this._hsv);
    f.floorHue = hsv.h; f.floorSat = hsv.s;
    f.hueDiff = hueDiffDeg(hsv.h, this.okHue);

    // 4) Vết xước = pixel lệch độ sáng ≥ ngưỡng so với độ sáng trung vị.
    const medL = 0.299 * med[0] + 0.587 * med[1] + 0.114 * med[2];
    let scratch = 0;
    for (let k = 0; k < roi * roi; k++) {
      if (!keep[k]) continue;
      const o = k * 4;
      if (Math.abs(0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2] - medL) >= CL.SCRATCH_DELTA_L) scratch++;
    }
    f.scratchPx = scratch;

    // 5) Điểm (≥ 1 ⇒ lỗi) và quyết định; nhiều lỗi cùng lúc thì lấy điểm cao nhất.
    const sc = this.result.scores;
    sc.color = hsv.s >= CL.COLOR_S_MIN ? f.hueDiff / CL.COLOR_HUE_DEG : 0;
    sc.misalign = f.temFound ? Math.max(f.temShift_mm / CL.TEM_SHIFT_MM, Math.abs(rot) / CL.TEM_ROT_DEG) : 9;   // mất tem = lỗi
    sc.scratch = scratch / CL.SCRATCH_MIN_PX;
    let code = 'OK'; let top = 1;
    if (sc.color >= top) { code = 'NG_COLOR'; top = sc.color; }
    if (sc.misalign >= top) { code = 'NG_MISALIGN'; top = sc.misalign; }
    if (sc.scratch >= top) { code = 'NG_SCRATCH'; top = sc.scratch; }
    if (code === 'OK') top = Math.max(sc.color, sc.misalign, sc.scratch);      // OK: điểm của lỗi "gần nhất" với ngưỡng
    return this._set(code, 'features', top);
  }

  /**
   * Độ tin cậy = 0.5 + 0.5·|log₂(điểm)| kẹp ≤ 1: điểm là tỉ số so với ngưỡng nên 1 = sát ngưỡng (0.5), ≥ 2× hoặc ≤ ½ ngưỡng = 1.
   */
  _set(code, mode, top) {
    const r = this.result;
    r.code = code; r.ng = code !== 'OK'; r.kind = KIND_OF_CODE[code]; r.mode = mode;
    r.confidence = Math.min(1, 0.5 + 0.5 * Math.abs(Math.log2(Math.max(top, 1e-3))));
    return r;
  }
}

/** Dạng nhập mặc định của onnxruntime-web: mục `onnxruntime-web` trong importmap (Task 20 thêm vào index.html). */
const defaultLoadOrt = () => import('onnxruntime-web');

/**
 * Bộ phân loại tổng: dùng ONNX nếu nạp được, nếu không (hoặc suy luận lỗi) thì đặc trưng ảnh.
 * `classify()` luôn đồng bộ và dùng đặc trưng; `classifyAsync()` ưu tiên ONNX.
 */
export class AiClassifier {
  /**
   * @param {{roi?:number}} [o]
   */
  constructor({ roi = CV.ROI_PX } = {}) {
    this.roi = roi;
    this.features = new FeatureClassifier({ roi });
    this.session = null;
    this.ort = null;
    this.onnxError = null;                  // lý do không dùng ONNX (null = chưa thử hoặc đang dùng)
    const n = CL.ONNX_INPUT_PX;
    this._input = new Float32Array(3 * n * n);
    this._out = { code: 'OK', ng: false, kind: null, mode: 'features', confidence: 1, scores: [0, 0, 0, 0], features: this.features.result.features };
  }

  /** Chế độ hiện tại: 'onnx' khi đã có phiên làm việc, ngược lại 'features'. */
  get mode() {
    return this.session ? 'onnx' : 'features';
  }

  /**
   * Thử nạp ONNX; mọi lỗi (offline, thiếu mô hình, sai định dạng) chỉ ghi `onnxError` và giữ chế độ 'features'.
   * @param {{modelUrl?:string, loadOrt?:()=>Promise<object>}} o `loadOrt` cho phép tiêm runtime giả khi test
   * @returns {Promise<'onnx'|'features'>}
   */
  async enableOnnx({ modelUrl, loadOrt = defaultLoadOrt } = {}) {
    this.session = null;
    this.onnxError = null;
    try {
      if (!modelUrl) throw new Error('chưa có modelUrl');
      const ort = await loadOrt();
      const lib = ort.InferenceSession ? ort : ort.default;
      this.session = await lib.InferenceSession.create(modelUrl);
      this.ort = lib;
    } catch (e) {
      this.session = null;
      this.onnxError = e && e.message ? e.message : String(e);
    }
    return this.mode;
  }

  /** Đồng bộ, JS thuần (ưu tiên cho chu trình mô phỏng: kết quả có ngay trong khung hình). */
  classify(roiRgba) {
    return this.features.classify(roiRgba);
  }

  /** ONNX nếu có (kèm đặc trưng ảnh để chẩn đoán), lỗi suy luận ⇒ về đặc trưng ảnh. */
  async classifyAsync(roiRgba) {
    const feat = this.features.classify(roiRgba);
    if (!this.session) return feat;
    try {
      const n = CL.ONNX_INPUT_PX;
      const off = (this.roi - n) >> 1;
      const plane = n * n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const o = ((i + off) * this.roi + (j + off)) * 4;
          const k = i * n + j;
          this._input[k] = roiRgba[o] / 255;
          this._input[plane + k] = roiRgba[o + 1] / 255;
          this._input[2 * plane + k] = roiRgba[o + 2] / 255;
        }
      }
      const tensor = new this.ort.Tensor('float32', this._input, [1, 3, n, n]);
      const out = await this.session.run({ [this.session.inputNames[0]]: tensor });
      const logits = out[this.session.outputNames[0]].data;
      if (logits.length < CLASSES.length) throw new Error(`mô hình trả ${logits.length} giá trị, cần ${CLASSES.length}`);
      let best = 0;
      let sum = 0;
      const mx = Math.max(...logits);
      for (let i = 0; i < CLASSES.length; i++) { this._out.scores[i] = Math.exp(logits[i] - mx); sum += this._out.scores[i]; }
      for (let i = 0; i < CLASSES.length; i++) { this._out.scores[i] /= sum; if (this._out.scores[i] > this._out.scores[best]) best = i; }
      const code = CLASSES[best];
      Object.assign(this._out, { code, ng: code !== 'OK', kind: KIND_OF_CODE[code], mode: 'onnx', confidence: this._out.scores[best] });
      return this._out;
    } catch (e) {
      this.session = null;                  // một lần lỗi là bỏ ONNX, báo lý do
      this.onnxError = `suy luận lỗi: ${e && e.message ? e.message : e}`;
      return feat;
    }
  }
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
