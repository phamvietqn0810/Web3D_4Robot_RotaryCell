// Ghép thị giác cho PLC (Task 21, Model thuần): ảnh → xử lý → kết luận OK/NG + toạ độ + kế hoạch gắp cho R1.
//
// Hai chế độ (CLAUDE.md §4.10):
//   'image'  — có View chụp ảnh: `deliver(ảnh, id)` chạy CvProcessor + AiClassifier trên pixel; `take()` chờ tới khi có kết quả.
//   'oracle' — headless (không có View, không có ảnh): kết luận và toạ độ lấy từ sự thật nền (độ chính xác tuyệt đối) —
//              dùng để kiểm mô hình điều khiển / robot mà không cần WebGL.
// Đây là NƠI DUY NHẤT trong vision/ được đọc sự thật nền (cho chế độ oracle và để so sánh thống kê); cvProcessor / aiClassifier thì không.
import { VISION } from '../config.js';
import { groundTruthMm } from './poseModel.js';
import { KIND_OF_CODE } from './aiClassifier.js';

const CODE_OF_KIND = Object.freeze({ scratch: 'NG_SCRATCH', label: 'NG_MISALIGN', color: 'NG_COLOR' });

const defaultNow = () => (typeof performance !== 'undefined' ? performance.now() : 0);

export class VisionPipeline {
  /**
   * @param {{calibration:object, processor:object, classifier:object, planner:object, now?:()=>number}} o
   */
  constructor({ calibration, processor, classifier, planner, now = defaultNow }) {
    this.cal = calibration;
    this.cv = processor;
    this.cls = classifier;
    this.planner = planner;
    this.now = now;
    this.imageMode = false;            // true khi có View cấp ảnh (main.js); false = oracle
    this.last = null;                  // kết quả gần nhất (cho Vision Monitor)
    this.lastImage = new Uint8ClampedArray(VISION.RES * VISION.RES * 4);   // ảnh + mặt nạ gần nhất (bản sao cho UI)
    this.lastMask = new Uint8Array(VISION.RES * VISION.RES);
    this.lastCount = 0;
    this._ready = new Map();           // id thân → kết quả đang chờ PLC lấy
  }

  get mode() {
    return this.imageMode ? 'image' : 'oracle';
  }

  /** Kích thước ảnh tham chiếu (nền) đã có chưa — chế độ ảnh cần có nền mới xử lý được. */
  get hasBackground() {
    return this.cv.hasBackground;
  }

  /**
   * View giao một ảnh (RGBA 256×256) chụp cho thân `id`: xử lý ngay và cất kết quả cho `take()`.
   * Gọi cả cho ảnh chụp thử (bàn thử thị giác, không có PLC nhận) — khi đó kết quả chỉ để hiển thị.
   * @returns {object} kết quả
   */
  deliver(image, id) {
    const t0 = this.now();
    const cvRes = this.cv.process(image);
    const r = this._makeResult(id);
    r.mode = 'image';
    r.found = cvRes.found;
    r.reason = cvRes.reason;
    if (cvRes.found) {
      const cls = this.cls.classify(this.cv.roi);
      r.ng = cls.ng;
      r.code = cls.code;
      r.kind = cls.kind;
      r.confidence = cls.confidence;
      r.classifier = cls.mode;
      r.u = cvRes.u;
      r.v = cvRes.v;
      r.theta_img_deg = cvRes.theta_deg;
      this.cal.pixelToBf(cvRes.u, cvRes.v, cvRes.theta_deg, r.bf);
      r.theta_deg = r.bf.theta_world_deg;
      r.scores = { ...cls.scores };
      this._fillPlan(r);
    }
    r.ms = this.now() - t0;
    this.lastImage.set(image.data);
    this.lastMask.set(this.cv.mask);
    this._publish(r);
    if (id !== undefined && id !== null) {
      this._ready.set(id, r);
      if (this._ready.size > 8) this._ready.delete(this._ready.keys().next().value);   // ảnh chụp thử không ai lấy: không để phình
    }
    return r;
  }

  /**
   * PLC hỏi kết quả của thân `body` (đã quá thời gian phơi sáng). Trả:
   *   `null` — chưa có (chế độ ảnh: chờ View giao ảnh) · `{ retry: true }` — không thấy thân, chụp lại ·
   *   `{ discard: true }` — hết số lần thử · kết quả hợp lệ (có `ng`, `code`, `confidence`, `plan`, …).
   */
  take(body) {
    if (!this.imageMode) return this._oracle(body);
    const r = this._ready.get(body.id);
    if (!r) return null;
    this._ready.delete(body.id);
    if (r.found) return r;
    body.visionTries = (body.visionTries || 0) + 1;
    return body.visionTries >= VISION.PICK.MAX_TRIES ? { discard: true, reason: r.reason } : { retry: true, reason: r.reason };
  }

  /** Quên kết quả chờ của thân đã rời băng. */
  forget(id) {
    this._ready.delete(id);
  }

  // ───────────── Nội bộ ─────────────

  _makeResult(id) {
    return {
      id, found: false, reason: 'ok', mode: 'oracle', classifier: 'truth', ng: false, code: 'OK', kind: null, confidence: 1,
      u: 0, v: 0, theta_img_deg: 0, theta_deg: 0, ms: 0, scores: null, plan: null,
      bf: { x_mm: 0, y_mm: 0, rz_deg: 0, X_mm: 0, Y_mm: 0, theta_world_deg: 0 },
      x_mm: 0, y_mm: 0, rz_deg: 0,
    };
  }

  _fillPlan(r) {
    const bf = r.bf;
    r.x_mm = bf.x_mm;
    r.y_mm = bf.y_mm;
    r.rz_deg = bf.rz_deg;
    const p = this.planner.plan(bf.x_mm, bf.y_mm, bf.theta_world_deg);
    r.plan = { ...p };
  }

  _oracle(body) {
    const t0 = this.now();
    const gt = groundTruthMm(body);
    const r = this._makeResult(body.id);
    r.found = true;
    r.mode = 'oracle';
    r.ng = !!body.isNG;
    r.code = body.look.defect ? CODE_OF_KIND[body.look.defect] : 'OK';
    r.kind = KIND_OF_CODE[r.code];
    r.theta_deg = gt.theta_deg;
    this.cal.worldMmToBf(gt.X_mm, gt.Y_mm, gt.theta_deg, r.bf);
    r.scores = null;
    this._fillPlan(r);
    r.ms = this.now() - t0;
    this._publish(r);
    return r;
  }

  _publish(r) {
    this.last = r;
    this.lastCount++;
  }
}
