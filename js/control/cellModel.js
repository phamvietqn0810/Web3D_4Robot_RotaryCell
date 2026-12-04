// Trạng thái vật lý của sản phẩm trong ô (Model, không đụng Three.js/DOM).
// Mỗi vật có đúng MỘT chủ sở hữu (owner); chuyển chủ phải hợp lệ, nếu không ném lỗi (CLAUDE.md §5.7).
//
//   Thân (body): onBelt → inTool(R1) → inNest(j) | inBin  ;  inNest → inTool(R4) → inCarton → gone
//   Nắp  (lid) : inMagazine → inTool(R2) → onBody(thân)
import { Rng } from '../utils/rng.js';
import { EventBus } from '../utils/eventBus.js';
import { NG_RATE, TABLE, OUTFEED, INFEED, VISION } from '../config.js';
import { ZERO_POSE, randomPose, randomLook } from '../vision/poseModel.js';

export const OWNER = Object.freeze({
  ON_BELT: 'onBelt',
  IN_MAGAZINE: 'inMagazine',
  IN_TOOL: 'inTool',
  IN_NEST: 'inNest',
  ON_BODY: 'onBody',
  IN_CARTON: 'inCarton',
  IN_BIN: 'inBin',
  GONE: 'gone',
});

/** Bảng chuyển chủ hợp lệ theo loại vật. */
const TRANSITIONS = Object.freeze({
  body: {
    onBelt: ['inTool'],
    inTool: ['inNest', 'inBin', 'inCarton'],
    inNest: ['inTool'],
    inCarton: ['gone'],
    inBin: ['gone'],
    gone: [],
  },
  lid: {
    inMagazine: ['inTool'],
    inTool: ['onBody'],
    onBody: ['gone'],
    gone: [],
  },
});

/**
 * Thân này có phải NG theo QUYẾT ĐỊNH của hệ thống không (CLAUDE.md §5.9): kết luận của camera nếu đã có,
 * chưa có (debug / chạy thử không qua camera) thì rơi về cờ sự thật `isNG`. PLC và receptacle chỉ dùng hàm này.
 */
export function verdictNG(p) {
  return p.verdict ? p.verdict.ng : p.isNG;
}

export const BIN_CAPACITY = 6;     // số thân NG còn "hiện diện" trong thùng phế (cũ hơn bị dọn, thống kê vẫn đếm)
export const CARTON_SLOTS = 4;
export const TOOL_IDS = Object.freeze(['R1', 'R2', 'R3', 'R4']);

export class CellModel {
  /** @param {{rng?:Rng, ngRate?:number, randomPose?:boolean}} [o] randomPose: sinh thân với tư thế ngẫu nhiên trên băng */
  constructor({ rng = new Rng(), ngRate = NG_RATE, randomPose: randPose = VISION.RANDOM_POSE } = {}) {
    this.rng = rng;
    this.ngRate = ngRate;
    this.randomPose = randPose;
    // Dòng ngẫu nhiên riêng cho tư thế/ngoại hình: bật/tắt tính năng này không làm đổi dãy OK/NG của `rng` chính.
    this._lookRng = new Rng((rng.seed ^ 0x5bd1e995) >>> 0);
    this.events = new EventBus(); // productAdded/Removed, cartonAdded/Removed, transfer
    /** @type {Map<string, object>} */
    this.products = new Map();
    /** @type {Map<string, object>} */
    this.cartons = new Map();
    this._seq = 0;
    this._nest = new Array(TABLE.stationsCount).fill(null);   // id thân trong nest j
    this._tool = {};                                           // tool → id vật đang giữ
    this._bin = [];                                            // id thân trong thùng phế (cũ → mới)
    this._lidAtMagazine = null;
    this.stats = { spawned: 0, lids: 0, ngBinned: 0, okPacked: 0, cartonsSpawned: 0, cartonsShipped: 0, discarded: 0 };
    /** Độ chính xác của thị giác: đã chấm · đúng · bỏ sót (NG thật → OK) · loại nhầm (OK thật → NG) · không thấy thân. */
    this.visionStats = { inspected: 0, correct: 0, escapes: 0, falseRejects: 0, notFound: 0 };
  }

  _id(prefix) {
    this._seq++;
    return `${prefix}${this._seq}`;
  }

  // ───────────── Sinh vật ─────────────

  /**
   * Sinh thân vỏ trên băng tải vào. NG gán ngẫu nhiên (seed); lỗi thật sự nằm trên mặt thân (`look`),
   * cờ `isNG` chỉ được "lộ" ra cho PLC sau khi camera chấm (`inspected`).
   */
  spawnBody(x = INFEED.spawnX, { pose } = {}) {
    const isNG = this.rng.chance(this.ngRate);
    const p = {
      id: this._id('B'), kind: 'body', isNG, inspected: false, verdict: null, gripYaw: 0,   // gripYaw (rad): thân lệch yaw so với đầu hút khi đang giữ
      x, lidId: null, screwed: false, owner: { kind: OWNER.ON_BELT },
      pose: pose || (this.randomPose ? this.sampleBodyPose() : { ...ZERO_POSE }),   // tư thế trên băng (so với P1 danh định)
      look: randomLook(this._lookRng, isNG),                                  // thứ camera nhìn thấy trên mặt thân
    };
    this.products.set(p.id, p);
    this.stats.spawned++;
    this.events.emit('productAdded', p);
    return p;
  }

  /** Một tư thế ngẫu nhiên trên băng (dòng ngẫu nhiên riêng, có seed) — cũng dùng cho bàn thử thị giác. */
  sampleBodyPose() {
    return randomPose(this._lookRng);
  }

  /** Tung đồng xu có seed (dòng riêng của thị giác) — cho bàn thử thị giác chọn OK/NG. */
  lookChance(p) {
    return this._lookRng.chance(p);
  }

  /**
   * Ghi KẾT LUẬN của camera cho thân (CLAUDE.md §5.9) và đếm độ chính xác so với sự thật nền `isNG`.
   * @param {object} body
   * @param {{ng:boolean, code:string, confidence:number}} verdict
   */
  setVerdict(body, verdict) {
    body.verdict = verdict;
    body.inspected = true;
    const s = this.visionStats;
    s.inspected++;
    if (verdict.ng === body.isNG) s.correct++;
    else if (body.isNG) s.escapes++;
    else s.falseRejects++;
    this.events.emit('visionDone', { id: body.id, ng: verdict.ng });
  }

  /** Đặt lại OK/NG của thân (debug/chạy thử) và vẽ lại đúng lỗi/không lỗi lên mặt thân cho khớp. */
  setNG(bodyOrId, ng) {
    const p = typeof bodyOrId === 'string' ? this.get(bodyOrId) : bodyOrId;
    p.isNG = !!ng;
    p.verdict = null;                                  // đặt tay ⇒ kết luận cũ của camera không còn đúng
    if (!!p.look.defect !== p.isNG) {
      p.look = randomLook(this._lookRng, p.isNG);
      this.events.emit('lookChanged', p);
    }
    return p;
  }

  /** Sinh một nắp tại khay cấp nắp. */
  spawnLid() {
    const p = { id: this._id('L'), kind: 'lid', owner: { kind: OWNER.IN_MAGAZINE } };
    this.products.set(p.id, p);
    this.stats.lids++;
    this._lidAtMagazine = p.id;
    this.events.emit('productAdded', p);
    return p;
  }

  /** Khay cấp nắp tự nạp: luôn có một nắp tại LP. */
  ensureLid() {
    if (this._lidAtMagazine && this.products.has(this._lidAtMagazine)
      && this.products.get(this._lidAtMagazine).owner.kind === OWNER.IN_MAGAZINE) return this.products.get(this._lidAtMagazine);
    return this.spawnLid();
  }

  spawnCarton(x = OUTFEED.spawnX) {
    const c = {
      id: this._id('C'), x, slots: new Array(CARTON_SLOTS).fill(null), count: 0, isFull: false,
      atFill: false, // true khi đã chốt đúng vị trí xếp C4
    };
    this.cartons.set(c.id, c);
    this.stats.cartonsSpawned++;
    this.events.emit('cartonAdded', c);
    return c;
  }

  // ───────────── Truy vấn ─────────────

  get(id) {
    const p = this.products.get(id);
    if (!p) throw new Error(`Không có vật ${id}`);
    return p;
  }

  /** Thân đang trên băng tải vào, sắp xếp từ đầu băng (x lớn nhất) về cuối. */
  beltBodies() {
    const out = [];
    for (const p of this.products.values()) if (p.kind === 'body' && p.owner.kind === OWNER.ON_BELT) out.push(p);
    return out.sort((a, b) => b.x - a.x);
  }

  /** Thùng carton đang trên băng tải ra, từ đầu ra (x lớn) về đầu vào. */
  cartonList() {
    return [...this.cartons.values()].sort((a, b) => b.x - a.x);
  }

  nestBody(j) {
    return this._nest[j];
  }

  toolHolding(toolId) {
    return this._tool[toolId] || null;
  }

  get binList() {
    return this._bin;
  }

  // ───────────── Chuyển chủ ─────────────

  /**
   * Chuyển vật sang chủ mới.
   * @param {string} id
   * @param {'inTool'|'inNest'|'onBody'|'inCarton'|'inBin'|'gone'} kind
   * @param {{tool?:string, nest?:number, body?:string, carton?:string, slot?:number, reason?:string}} [info]
   */
  transfer(id, kind, info = {}) {
    const p = this.get(id);
    const from = p.owner.kind;
    const allowed = TRANSITIONS[p.kind][from];
    if (!allowed || !allowed.includes(kind)) {
      throw new Error(`Chuyển chủ không hợp lệ: ${p.kind} ${id}: ${from} → ${kind}`);
    }

    let owner;
    switch (kind) {
      case OWNER.IN_TOOL: {
        if (!TOOL_IDS.includes(info.tool)) throw new Error(`Tool không hợp lệ: ${info.tool}`);
        if (this._tool[info.tool]) throw new Error(`${info.tool} đang giữ ${this._tool[info.tool]}`);
        owner = { kind, tool: info.tool };
        break;
      }
      case OWNER.IN_NEST: {
        if (verdictNG(p)) throw new Error(`Thân bị camera kết luận NG ${id} không được lên mâm xoay`);
        if (!Number.isInteger(info.nest) || info.nest < 0 || info.nest >= TABLE.stationsCount) throw new Error('Nest không hợp lệ');
        if (this._nest[info.nest]) throw new Error(`Nest ${info.nest} đã có ${this._nest[info.nest]}`);
        owner = { kind, nest: info.nest };
        break;
      }
      case OWNER.IN_BIN: {
        if (!verdictNG(p)) throw new Error(`Chỉ thân bị kết luận NG mới vào thùng phế (${id} là OK)`);
        owner = { kind, index: this.stats.ngBinned };
        break;
      }
      case OWNER.IN_CARTON: {
        if (!p.lidId) throw new Error(`Thân ${id} chưa có nắp, không được đóng thùng`);
        const c = this.cartons.get(info.carton);
        if (!c) throw new Error(`Không có thùng ${info.carton}`);
        if (!Number.isInteger(info.slot) || info.slot < 0 || info.slot >= CARTON_SLOTS) throw new Error('Ô thùng không hợp lệ');
        if (c.slots[info.slot]) throw new Error(`Ô ${info.slot} của ${c.id} đã có ${c.slots[info.slot]}`);
        owner = { kind, carton: c.id, slot: info.slot };
        break;
      }
      case OWNER.ON_BODY: {
        const b = this.get(info.body);
        if (b.kind !== 'body' || b.owner.kind !== OWNER.IN_NEST) throw new Error('Nắp chỉ đặt lên thân đang ở trong nest');
        if (b.lidId) throw new Error(`Thân ${b.id} đã có nắp`);
        owner = { kind, body: b.id };
        break;
      }
      case OWNER.GONE:
        owner = { kind, reason: info.reason || 'removed' };
        break;
      default:
        throw new Error(`Kiểu chủ không hỗ trợ: ${kind}`);
    }

    this._release(p);
    p.owner = owner;
    this._acquire(p);
    this.events.emit('transfer', { id: p.id, from, to: kind, owner });
    if (kind === OWNER.GONE) this._remove(p);
    else if (kind === OWNER.IN_BIN) this._binPush(p);
    return p;
  }

  /** Bỏ đăng ký chỗ cũ (nest/tool). */
  _release(p) {
    const o = p.owner;
    if (o.kind === OWNER.IN_NEST) this._nest[o.nest] = null;
    else if (o.kind === OWNER.IN_TOOL) this._tool[o.tool] = null;
    else if (o.kind === OWNER.IN_CARTON) {
      const c = this.cartons.get(o.carton);
      if (c) { c.slots[o.slot] = null; c.count--; c.isFull = false; }
    } else if (o.kind === OWNER.ON_BODY) {
      const b = this.products.get(o.body);
      if (b) b.lidId = null;
    } else if (o.kind === OWNER.IN_MAGAZINE && this._lidAtMagazine === p.id) this._lidAtMagazine = null;
  }

  /** Đăng ký chỗ mới và cập nhật thân–nắp. */
  _acquire(p) {
    const o = p.owner;
    if (o.kind === OWNER.IN_NEST) this._nest[o.nest] = p.id;
    else if (o.kind === OWNER.IN_TOOL) this._tool[o.tool] = p.id;
    else if (o.kind === OWNER.IN_CARTON) {
      const c = this.cartons.get(o.carton);
      c.slots[o.slot] = p.id;
      c.count++;
      c.isFull = c.count === CARTON_SLOTS;
    } else if (o.kind === OWNER.ON_BODY) this.products.get(o.body).lidId = p.id;
  }

  _binPush(p) {
    this._bin.push(p.id);
    this.stats.ngBinned++;
    while (this._bin.length > BIN_CAPACITY) {
      const old = this._bin.shift();
      if (this.products.has(old)) this.transfer(old, OWNER.GONE, { reason: 'binOverflow' });
    }
  }

  /** Xoá vật khỏi model; nắp gắn trên thân đi theo thân. */
  _remove(p) {
    if (p.kind === 'body' && p.lidId && this.products.has(p.lidId)) {
      const lid = this.products.get(p.lidId);
      this._release(lid);
      lid.owner = { kind: OWNER.GONE, reason: 'withBody' };
      this._removeNow(lid);
    }
    if (this._bin.includes(p.id)) this._bin.splice(this._bin.indexOf(p.id), 1);
    this._removeNow(p);
  }

  _removeNow(p) {
    this.products.delete(p.id);
    this.events.emit('productRemoved', p);
  }

  /** Bỏ vật bất kể trạng thái (debug/test, dọn khi chạy thử, thả sai chỗ). Thân bị bỏ được đếm vào `discarded`. */
  debugDiscard(id) {
    const p = this.get(id);
    if (p.kind === 'body' && p.owner.kind !== OWNER.IN_BIN) this.stats.discarded++;   // thân trong thùng phế đã đếm NG
    this._release(p);
    p.owner = { kind: OWNER.GONE, reason: 'debug' };
    this._remove(p);
  }

  /**
   * Chỉ dùng khi debug/test: tạo một sản phẩm hoàn chỉnh (thân OK + nắp + đã siết) và đặt vào ô trống
   * tiếp theo của thùng, đi qua đúng chuỗi chuyển chủ hợp lệ (băng → R1 → nest → nắp → R4 → thùng).
   * @returns {object|null} thân vừa đóng thùng, hoặc null nếu thùng đã đầy
   */
  debugPackInto(cartonId, nest = 0) {
    const c = this.cartons.get(cartonId);
    if (!c || c.isFull) return null;
    const slot = c.slots.findIndex((s) => s === null);
    const body = this.spawnBody();
    this.setNG(body, false);
    this.transfer(body.id, OWNER.IN_TOOL, { tool: 'R1' });
    this.transfer(body.id, OWNER.IN_NEST, { nest });
    const lid = this.ensureLid();
    this.transfer(lid.id, OWNER.IN_TOOL, { tool: 'R2' });
    this.transfer(lid.id, OWNER.ON_BODY, { body: body.id });
    this.markScrewed(body.id);
    this.transfer(body.id, OWNER.IN_TOOL, { tool: 'R4' });
    this.transfer(body.id, OWNER.IN_CARTON, { carton: c.id, slot });
    return body;
  }

  /** R3 hoàn tất siết/laser. */
  markScrewed(bodyId) {
    const b = this.get(bodyId);
    if (b.owner.kind !== OWNER.IN_NEST || !b.lidId) throw new Error('Chỉ siết thân đã có nắp và đang ở trong nest');
    b.screwed = true;
  }

  // ───────────── Thùng carton ─────────────

  /** Thùng ra khỏi băng tải: mọi vật bên trong đã giao, thùng bị xoá. */
  shipCarton(id) {
    const c = this.cartons.get(id);
    if (!c) throw new Error(`Không có thùng ${id}`);
    for (const pid of c.slots) {
      if (!pid) continue;
      this.stats.okPacked++;
      this.transfer(pid, OWNER.GONE, { reason: 'shipped' });
    }
    this.cartons.delete(id);
    this.stats.cartonsShipped++;
    this.events.emit('cartonRemoved', c);
  }

  // ───────────── Kiểm tra bất biến ─────────────

  /** @returns {string[]} danh sách vi phạm (rỗng = nhất quán). */
  validate() {
    const errs = [];
    const seenNest = new Set();
    for (const p of this.products.values()) {
      if (!p.owner || !Object.values(OWNER).includes(p.owner.kind)) errs.push(`${p.id}: owner lạ`);
      switch (p.owner.kind) {
        case OWNER.IN_NEST:
          if (this._nest[p.owner.nest] !== p.id) errs.push(`${p.id}: bảng nest không khớp`);
          if (seenNest.has(p.owner.nest)) errs.push(`Nest ${p.owner.nest} có 2 vật`);
          seenNest.add(p.owner.nest);
          if (verdictNG(p)) errs.push(`${p.id}: thân bị kết luận NG nằm trên mâm`);
          break;
        case OWNER.IN_TOOL:
          if (this._tool[p.owner.tool] !== p.id) errs.push(`${p.id}: bảng tool không khớp`);
          break;
        case OWNER.IN_CARTON: {
          const c = this.cartons.get(p.owner.carton);
          if (!c || c.slots[p.owner.slot] !== p.id) errs.push(`${p.id}: ô thùng không khớp`);
          break;
        }
        case OWNER.ON_BODY: {
          const b = this.products.get(p.owner.body);
          if (!b || b.lidId !== p.id) errs.push(`${p.id}: liên kết thân–nắp không khớp`);
          break;
        }
        case OWNER.GONE:
          errs.push(`${p.id}: vật đã gone vẫn còn trong model`);
          break;
        default: break;
      }
    }
    for (const c of this.cartons.values()) {
      const n = c.slots.filter(Boolean).length;
      if (n !== c.count) errs.push(`${c.id}: count=${c.count} ≠ ${n}`);
      if (c.isFull !== (n === CARTON_SLOTS)) errs.push(`${c.id}: isFull sai`);
    }
    return errs;
  }
}
