// Mô hình băng tải vào / ra (Model thuần, chạy theo thời gian mô phỏng).
// PLC (Task 9) sẽ tắt `autoRun/autoFeed/...` và tự điều khiển; ở Task 3 các cờ auto giúp chạy độc lập để kiểm thử.
import { INFEED, OUTFEED, PRODUCT, TIMING } from '../config.js';
import { OWNER } from './cellModel.js';

const HALF = PRODUCT.body.w / 2;
const CONTACT_GAP = PRODUCT.body.w + 0.015;   // khoảng cách tâm tối thiểu khi hai thân chạm nhau trên băng
export const SPAWN_GAP = 0.20;                 // sinh thân mới chỉ khi cách điểm sinh ≥ 0.20 m
export const MAX_ON_BELT = 3;
const EPS = 1e-9;

/** Băng tải vào: sinh thân, chạy tới cảm biến quang DI_11, cữ chặn giữ thân tại P1, camera chấm OK/NG. */
export class InfeedBelt {
  /**
   * @param {import('./cellModel.js').CellModel} model
   * @param {{autoRun?:boolean, autoSpawn?:boolean, autoVision?:boolean}} [o]
   */
  constructor(model, { autoRun = true, autoSpawn = false, autoVision = false } = {}) {
    this.model = model;
    this.autoRun = autoRun;       // true: băng tự chạy khi cảm biến chưa bị che (không cần PLC)
    this.autoSpawn = autoSpawn;
    this.autoVision = autoVision;
    this.speed = TIMING.INFEED_SPEED;
    this.running = false;         // DO_00 (khi autoRun = false do PLC ghi)
    this.sensorActive = false;    // DI_11
    this.visionBusy = false;
    this.visionId = null;
    this._visionT = 0;
    this.vision = null;           // VisionPipeline (Task 21): có ⇒ kết luận OK/NG lấy từ thị giác, không đọc cờ isNG
    this.travelled = 0;          // tổng quãng băng đã chạy (m) — để cuộn texture
  }

  /** Gắn bộ thị giác (chỉ có tác dụng với băng do PLC điều khiển). */
  attachVision(pipeline) {
    this.vision = pipeline;
  }

  /** Sinh thân mới ở đầu băng nếu còn chỗ. */
  trySpawn() {
    const belt = this.model.beltBodies();
    if (belt.length >= MAX_ON_BELT) return null;
    for (const p of belt) if (p.x < INFEED.spawnX + SPAWN_GAP - EPS) return null;
    return this.model.spawnBody(INFEED.spawnX);
  }

  /** Thân đang đứng đúng tại P1 (nếu có). */
  leadAtP1() {
    for (const p of this.model.beltBodies()) if (Math.abs(p.x - INFEED.p1.x) < 1e-6) return p;
    return null;
  }

  /** Bắt đầu chấm camera cho thân đang ở P1 (tương đương DO_08). */
  startInspection() {
    const lead = this.leadAtP1();
    if (!lead || this.visionBusy || lead.inspected) return false;
    this.visionBusy = true;
    this.visionId = lead.id;
    this._visionT = TIMING.T_VISION;
    this.model.events.emit('visionTrigger', { id: lead.id });   // DO_08: View chụp ảnh từ camera P1 (Task 19)
    return true;
  }

  update(dt) {
    if (this.autoSpawn) this.trySpawn();
    if (this.autoRun) this.running = !this.sensorActive;
    if (this.running) {
      this._advance(dt);
      this.travelled += this.speed * dt;
    }
    this._updateSensor();
    this._updateVision(dt);
  }

  _advance(dt) {
    const step = this.speed * dt;
    let aheadX = null;
    for (const p of this.model.beltBodies()) {
      let nx = p.x + step;
      if (aheadX !== null) nx = Math.min(nx, aheadX - CONTACT_GAP);       // không xuyên thân phía trước
      if (nx + HALF >= INFEED.sensorX - 1e-12) nx = INFEED.p1.x;          // cữ chặn: giữ chính xác tại P1
      p.x = nx;
      aheadX = nx;
    }
  }

  /** Cập nhật DI_11 khi vật được đặt lên băng lúc băng không chạy (cấp vật chạy thử). */
  refreshSensor() {
    this._updateSensor();
  }

  _updateSensor() {
    let active = false;
    for (const p of this.model.beltBodies()) {
      // tia tại x = sensorX bị che khi thân phủ qua vị trí đó
      if (p.x - HALF <= INFEED.sensorX + EPS && p.x + HALF >= INFEED.sensorX - EPS) { active = true; break; }
    }
    if (active !== this.sensorActive) {
      this.sensorActive = active;
      this.model.events.emit('sensor', { name: 'DI_11', value: active });
    }
  }

  _updateVision(dt) {
    if (this.autoVision && this.sensorActive && !this.visionBusy) this.startInspection();
    if (!this.visionBusy) return;
    // Thân bị gắp đi giữa chừng → huỷ phép chấm.
    const p = this.model.products.get(this.visionId);
    if (!p || p.owner.kind !== OWNER.ON_BELT) {
      this.visionBusy = false;
      this.visionId = null;
      return;
    }
    this._visionT -= dt;
    if (this._visionT > 0) return;
    if (!this.vision) {                         // đường cũ (không có thị giác): cờ gán sẵn lộ ra sau T_VISION
      p.inspected = true;
      this.visionBusy = false;
      this.model.events.emit('visionDone', { id: p.id, isNG: p.isNG });
      this.visionId = null;
      return;
    }
    const r = this.vision.take(p);              // hết phơi sáng: lấy kết quả thị giác (chế độ ảnh: có thể phải chờ View giao ảnh)
    if (!r) return;
    this.visionBusy = false;
    this.visionId = null;
    if (r.retry) return;                        // PLC thấy `inspected = false` ⇒ trigger lại DO_08
    if (r.discard) {                            // hết số lần thử: không thấy thân ⇒ dọn thân, báo qua sự kiện
      this.model.visionStats.notFound++;
      this.model.events.emit('visionFault', { id: p.id, reason: r.reason });
      this.model.debugDiscard(p.id);
      return;
    }
    p.vision = r;
    this.model.setVerdict(p, { ng: r.ng, code: r.code, confidence: r.confidence, plan: r.plan, mode: r.mode });
  }
}

/** Băng tải ra: cấp thùng rỗng, dừng thùng tại C4 (DI_14), chạy thùng ra khi `release()`. */
export class OutfeedBelt {
  /**
   * @param {import('./cellModel.js').CellModel} model
   * @param {{autoFeed?:boolean}} [o]
   */
  constructor(model, { autoFeed = true } = {}) {
    this.model = model;
    this.autoFeed = autoFeed;     // true: tự cấp thùng rỗng (không cần PLC)
    this.speed = TIMING.OUTFEED_SPEED;
    this.running = false;         // DO_02
    this.dispatching = false;     // đang đưa thùng đầy ra
    this.travelled = 0;
    /** Khoảng từ điểm sinh tới C4: thùng mới sinh khi thùng cũ còn cách đầu ra đúng bằng đoạn này. */
    this._feedDistance = OUTFEED.c4.x - OUTFEED.spawnX;
  }

  /** Cảm biến thùng tại C4 (DI_14): có thùng nằm đúng C4 và đứng yên. */
  get di14() {
    return this.carton() !== null && !(this.running && this.dispatching);
  }

  /** Thùng đang nằm đúng tại C4 (hoặc null). */
  carton() {
    for (const c of this.model.cartons.values()) if (c.atFill) return c; // atFill chỉ bật khi đã chốt đúng C4
    return null;
  }

  /** Cấp thùng rỗng tại điểm sinh (DO_03) nếu vùng sinh còn trống. */
  spawnCarton() {
    for (const c of this.model.cartons.values()) if (c.x < OUTFEED.spawnX + this._feedDistance - EPS) return null;
    return this.model.spawnCarton(OUTFEED.spawnX);
  }

  /** Đưa thùng tại C4 ra ngoài (băng chạy). */
  release() {
    if (!this.carton()) return false;
    this.dispatching = true;
    this.running = true;
    return true;
  }

  update(dt) {
    const m = this.model;
    if (this.autoFeed) {
      const list = m.cartonList();
      if (list.length === 0) {
        this.spawnCarton();
        this.running = true;
      } else if (this.dispatching && list.length === 1
        && list[0].x >= OUTFEED.exitX - this._feedDistance + 1e-3) {
        // Thùng mới tới C4 chậm hơn một chút so với lúc thùng cũ ra khỏi đầu băng (dư 1 mm để không bao giờ tới trước).
        this.spawnCarton();
      }
    }
    if (!this.running) return;

    const step = this.speed * dt;
    const list = m.cartonList();
    const prev = list.map((c) => c.x);
    for (const c of list) { c.x += step; c.atFill = false; }
    this.travelled += step;

    // 1) Thùng tới cuối băng → rời khỏi dây chuyền.
    for (const c of list) if (c.x >= OUTFEED.exitX) m.shipCarton(c.id);

    // 2) Thùng vừa tới C4 → chốt chính xác tại C4 và dừng băng.
    list.forEach((c, i) => {
      if (!m.cartons.has(c.id)) return;
      if (prev[i] < OUTFEED.c4.x && c.x >= OUTFEED.c4.x) {
        c.x = OUTFEED.c4.x;
        c.atFill = true;
        this.running = false;
        this.dispatching = false;
      }
    });
  }
}
