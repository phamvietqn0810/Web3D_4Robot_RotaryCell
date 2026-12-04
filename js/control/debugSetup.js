// Tiện ích debug "đặt sẵn" vật cho từng trạm để thử riêng từng robot (Shift+1…4, các phím kịch bản).
// Đi qua đúng chuỗi chuyển chủ hợp lệ của CellModel (không sửa owner bằng tay) — chỉ dùng khi debug/test.
import { INFEED, OUTFEED, STATIONS } from '../config.js';
import { OWNER, TOOL_IDS } from './cellModel.js';
import { ZERO_POSE } from '../vision/poseModel.js';

export class DebugSetup {
  /**
   * @param {{model:object, table:object, outfeed?:object}} deps
   *   outfeed (OutfeedBelt) tùy chọn: dùng để tìm thùng đang tại C4.
   */
  constructor({ model, table, outfeed = null }) {
    this.model = model;
    this.table = table;
    this.outfeed = outfeed;
    this.benchId = null;       // thân của bàn thử thị giác (xem visionBench)
  }

  /** Nest đang đứng ở trạm `Sn` (n = 1…4). */
  nestAt(n) {
    return this.table.nestAtStation(STATIONS.findIndex((s) => s.id === `S${n}`));
  }

  /**
   * Bàn thử thị giác (phím V): đặt một thân mới tại P1 với tư thế NGẪU NHIÊN và báo `visionTrigger` để camera chụp.
   * Chỉ để xem ảnh/hiệu chuẩn — R1 chưa bù tư thế (Task 21) nên thân này bị dọn khi PLC bắt đầu chạy (`clearBench`).
   * @param {{ng?:boolean}} [o] bỏ trống ⇒ OK/NG tung đồng xu 50/50
   */
  visionBench({ ng } = {}) {
    const m = this.model;
    this.clearBench();
    const old = m.beltBodies().find((b) => Math.abs(b.x - INFEED.p1.x) < 1e-6);
    if (old) m.debugDiscard(old.id);
    const body = m.spawnBody(INFEED.p1.x, { pose: m.sampleBodyPose() });
    m.setNG(body, ng === undefined ? m.lookChance(0.5) : ng);
    this.benchId = body.id;
    m.events.emit('visionTrigger', { id: body.id, bench: true });
    return body;
  }

  /** Dọn thân của bàn thử thị giác nếu nó còn trên băng. */
  clearBench() {
    const id = this.benchId;
    this.benchId = null;
    const p = id && this.model.products.get(id);
    if (p && p.owner.kind === OWNER.ON_BELT) this.model.debugDiscard(id);
  }

  /** Bảo đảm có một thân (OK/NG theo `ng`) đứng tại P1 trên băng tải; trả về thân đó. */
  prepareP1(ng) {
    const m = this.model;
    let body = m.beltBodies().find((b) => Math.abs(b.x - INFEED.p1.x) < 1e-6);
    // Thân "đặt sẵn" luôn thẳng đúng P1 danh định (job tay / Pendant dùng điểm nhà máy, không có kết quả ảnh).
    if (!body) body = m.spawnBody(INFEED.p1.x, { pose: { ...ZERO_POSE } });
    else body.pose = { ...ZERO_POSE };
    m.setNG(body, ng);
    body.inspected = true;     // camera đã chấm
    return body;
  }

  /** Đặt một thân OK (chưa có nắp) vào nest ở trạm S`n`; xoá vật cũ nếu nest đã có. */
  _bodyInNest(n, { withLid = false } = {}) {
    const m = this.model;
    const j = this.nestAt(n);
    const old = m.nestBody(j);
    if (old) {
      const o = m.get(old);
      if (!!o.lidId === withLid && !o.isNG) return o;
      m.debugDiscard(old);
    }
    const body = m.spawnBody();
    m.setNG(body, false);
    body.inspected = true;
    m.transfer(body.id, OWNER.IN_TOOL, { tool: this._freeTool() });
    m.transfer(body.id, OWNER.IN_NEST, { nest: j });
    if (withLid) {
      const lid = m.ensureLid();
      m.transfer(lid.id, OWNER.IN_TOOL, { tool: this._freeTool() });
      m.transfer(lid.id, OWNER.ON_BODY, { body: body.id });
    }
    return body;
  }

  /** Tên tool đang rảnh — chỉ để đi qua chuỗi chuyển chủ hợp lệ khi các robot khác có thể đang giữ vật. */
  _freeTool() {
    const t = TOOL_IDS.find((id) => !this.model.toolHolding(id));
    if (!t) throw new Error('Không có tool rảnh để đặt sẵn vật');
    return t;
  }

  /** Dọn nest ở S1 để R1 đặt vật mới. */
  prepareS1() {
    const j = this.nestAt(1);
    const old = this.model.nestBody(j);
    if (old) this.model.debugDiscard(old);
  }

  /** S2: thân trần trong nest, nắp sẵn ở khay (ensureLid). */
  prepareS2() {
    this.model.ensureLid();
    return this._bodyInNest(2);
  }

  /** S3: thân + nắp trong nest (chờ R3 siết/laser). */
  prepareS3() {
    return this._bodyInNest(3, { withLid: true });
  }

  /** S4: thành phẩm (thân + nắp + đã siết) trong nest và thùng rỗng tại C4. */
  prepareS4() {
    const body = this._bodyInNest(4, { withLid: true });
    body.screwed = true;
    this._cartonAtC4();
    return body;
  }

  /** Bảo đảm có thùng đứng chính xác tại C4 (dịch thùng gần nhất tới C4 nếu chưa tới). */
  _cartonAtC4() {
    const m = this.model;
    let c = [...m.cartons.values()].find((x) => x.atFill);
    if (!c) {
      c = m.cartonList().find((x) => x.x <= OUTFEED.c4.x) || m.spawnCarton(OUTFEED.c4.x);
      c.x = OUTFEED.c4.x;
      c.atFill = true;
      if (this.outfeed) {
        this.outfeed.running = false;
        this.outfeed.dispatching = false;
      }
    }
    return c;
  }

  /** Chuẩn bị theo số trạm (1…4) — dùng cho phím Shift+1…4. */
  prepare(n) {
    switch (n) {
      case 1: this.prepareS1(); return this.prepareP1(false);
      case 2: return this.prepareS2();
      case 3: return this.prepareS3();
      case 4: return this.prepareS4();
      default: throw new Error(`Trạm không tồn tại: S${n}`);
    }
  }
}
