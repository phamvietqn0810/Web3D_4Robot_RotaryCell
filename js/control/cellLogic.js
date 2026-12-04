// Logic gắp/thả ở mức Model (không THREE/DOM): tìm vật trong tầm hút/kẹp và tìm Receptacle (nest, thùng phế,
// ô thùng, mặt thân) để SNAP vật khi thả bằng toạ độ CHUẨN của receptacle, không dùng toạ độ TCP đang trôi
// (CLAUDE.md §5.8). Toạ độ vật = tâm ĐÁY vật. Mọi toạ độ là thế giới Three (m).
import { TABLE, WORK_Y, INFEED, FIXTURES, OUTFEED, PRODUCT, TOOLING, CARTON_SLOT_OFFSETS } from '../config.js';
import { OWNER, verdictNG } from './cellModel.js';
import { beltPose } from '../vision/poseModel.js';

const D_POSE = { x: 0, z: 0, yaw: 0 };
const D_ORIGIN = { x: 0, y: 0, z: 0 };
const D_SUPPORT = { x: 0, y: 0, z: 0 };

export class CellLogic {
  /**
   * @param {{model:import('./cellModel.js').CellModel, table:import('./tableModel.js').TableModel}} deps
   *   table cần `nestWorld(j,out)` (TableModel hoặc view có phương thức này).
   */
  constructor({ model, table }) {
    this.model = model;
    this.table = table;
  }

  /** Vị trí (tâm đáy) của một vật theo chủ sở hữu hiện tại; null nếu vật đang do tool giữ. */
  productOrigin(p, out = {}) {
    const o = p.owner;
    switch (o.kind) {
      case OWNER.ON_BELT: { const b = beltPose(p, D_POSE); out.x = b.x; out.y = WORK_Y; out.z = b.z; return out; }   // tâm thân gồm cả độ lệch đặt vật
      case OWNER.IN_MAGAZINE: out.x = FIXTURES.lidMagazine.x; out.y = WORK_Y; out.z = FIXTURES.lidMagazine.z; return out;
      case OWNER.IN_NEST: return this.table.nestWorld(o.nest, out);
      case OWNER.ON_BODY: {
        const b = this.model.products.get(o.body);
        if (!b || !this.productOrigin(b, out)) return null;
        out.y += PRODUCT.body.h;
        return out;
      }
      default: return null;
    }
  }

  /** Vật mà `tool` có thể giữ khi TCP đang ở `tcp`: TCP cách điểm giữ chuẩn ≤ pickTol. */
  findPickable(tool, tcp) {
    for (const p of this.model.products.values()) {
      if (!tool.canPick(p)) continue;
      const o = this.productOrigin(p, D_ORIGIN);
      if (!o) continue;
      const d = Math.hypot(tcp.x - o.x, tcp.y - (o.y + tool.holdDrop(p)), tcp.z - o.z);
      if (d <= TOOLING.pickTol) return p;
    }
    return null;
  }

  /** Thân trong nest gần `tcp` nhất (theo XZ, ≤ radius) — để R3 biết đang siết thân nào. */
  bodyNear(tcp, radius) {
    let best = null;
    let bd = radius;
    for (let j = 0; j < TABLE.stationsCount; j++) {
      const id = this.model.nestBody(j);
      if (!id) continue;
      const s = this.table.nestWorld(j, D_SUPPORT);
      const d = Math.hypot(tcp.x - s.x, tcp.z - s.z);
      if (d <= bd) { bd = d; best = this.model.get(id); }
    }
    return best;
  }

  /**
   * Receptacle gần nhất (trong bán kính snap) có thể nhận vật `p` đang ở tâm đáy `origin`.
   * @returns {{kind:'nest'|'bin'|'slot'|'body', info:object, support:{x,y,z}, dist:number}|null}
   */
  findReceptacle(p, origin) {
    let best = null;
    const R = TOOLING.snapRadius;
    const consider = (kind, info, sx, sy, sz, yMin, yMax) => {
      const dh = Math.hypot(origin.x - sx, origin.z - sz);
      if (dh > R || origin.y < yMin || origin.y > yMax) return;
      const dist = Math.hypot(dh, origin.y - sy);
      if (!best || dist < best.dist) best = { kind, info, support: { x: sx, y: sy, z: sz }, dist };
    };

    if (p.kind === 'body') {
      if (!verdictNG(p)) {
        for (let j = 0; j < TABLE.stationsCount; j++) {
          if (this.model.nestBody(j)) continue;
          const s = this.table.nestWorld(j, D_SUPPORT);
          consider('nest', { nest: j }, s.x, s.y, s.z, s.y - R, s.y + R);
        }
      } else {
        const b = FIXTURES.bin;
        consider('bin', {}, b.x, WORK_Y, b.z, WORK_Y - R, WORK_Y + b.height + TOOLING.binDropMargin);
      }
      if (p.lidId && !verdictNG(p)) {
        const cy = WORK_Y + PRODUCT.carton.floor;
        for (const c of this.model.cartons.values()) {
          if (Math.abs(c.x - OUTFEED.c4.x) > R) continue;           // chỉ thùng đang đứng tại C4
          CARTON_SLOT_OFFSETS.forEach((off, k) => {
            if (c.slots[k]) return;
            consider('slot', { carton: c.id, slot: k }, c.x + off[0], cy, OUTFEED.z + off[1], cy - R, cy + R);
          });
        }
      }
    } else if (p.kind === 'lid') {
      for (let j = 0; j < TABLE.stationsCount; j++) {
        const id = this.model.nestBody(j);
        if (!id || this.model.get(id).lidId) continue;
        const s = this.table.nestWorld(j, D_SUPPORT);
        const y = s.y + PRODUCT.body.h;
        consider('body', { body: id }, s.x, y, s.z, y - R, y + R);
      }
    }
    return best;
  }

  /** Chuyển chủ trong model theo receptacle đã chọn (model kiểm tra tính hợp lệ, ném lỗi nếu sai). */
  commit(p, rec) {
    switch (rec.kind) {
      case 'nest': this.model.transfer(p.id, OWNER.IN_NEST, { nest: rec.info.nest }); break;
      case 'bin': this.model.transfer(p.id, OWNER.IN_BIN); break;
      case 'slot': this.model.transfer(p.id, OWNER.IN_CARTON, { carton: rec.info.carton, slot: rec.info.slot }); break;
      case 'body': this.model.transfer(p.id, OWNER.ON_BODY, { body: rec.info.body }); break;
      default: throw new Error(`Receptacle lạ: ${rec.kind}`);
    }
  }

  /** Vật rơi ngoài mọi receptacle: bỏ khỏi model. */
  discard(p) {
    this.model.debugDiscard(p.id);
  }
}
