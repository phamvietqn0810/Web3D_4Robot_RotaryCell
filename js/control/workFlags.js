// Cờ "có việc" (WORK flag) của từng robot theo chiếm chỗ 4 trạm (nest + index) — Model thuần (CLAUDE.md §6.3 bước 1).
//   R1: thân đã được camera chấm đang đứng tại P1 (NG → thùng phế; OK cần nest Ô1 trống)
//   R2: thân trần (chưa nắp) ở Ô2 · R3: thân + nắp chưa siết ở Ô3 · R4: thành phẩm đã siết ở Ô4 và có ô thùng trống tại C4
import { INFEED, STATIONS } from '../config.js';
import { verdictNG } from './cellModel.js';

/** Thân đang đứng đúng tại P1 trên băng tải vào (hoặc null). */
export function leadAtP1(model) {
  for (const p of model.beltBodies()) if (Math.abs(p.x - INFEED.p1.x) < 1e-6) return p;
  return null;
}

/** Thân đứng ở trạm có chỉ số s (0…3) trong mâm, hoặc null. */
export function stationBody(model, table, s) {
  const id = model.nestBody(table.nestAtStation(s));
  return id ? model.get(id) : null;
}

/**
 * @param {import('./cellModel.js').CellModel} model
 * @param {import('./tableModel.js').TableModel} table
 * @param {import('./conveyorModel.js').OutfeedBelt} outfeed
 * @returns {{R1:object,R2:object,R3:object,R4:object, lead:object|null, carton:object|null}}
 *   mỗi robot: { work:boolean, ng:boolean, slot:number } (ng: chỉ R1; slot: chỉ R4, ô thùng k)
 */
export function computeWork(model, table, outfeed) {
  const idx = Object.fromEntries(STATIONS.map((s) => [s.robot, s.index]));
  const lead = leadAtP1(model);
  const carton = outfeed.carton();
  const b2 = stationBody(model, table, idx.R2);
  const b3 = stationBody(model, table, idx.R3);
  const b4 = stationBody(model, table, idx.R4);
  const nest1Empty = !stationBody(model, table, idx.R1);
  const cartonOpen = !!carton && !carton.isFull;
  return {
    lead,
    carton,
    // NG = KẾT LUẬN của camera (CLAUDE.md §5.9), không phải cờ sự thật.
    R1: { work: !!lead && lead.inspected && (verdictNG(lead) || nest1Empty), ng: !!lead && verdictNG(lead), slot: 0 },
    R2: { work: !!b2 && !b2.lidId, ng: false, slot: 0 },
    R3: { work: !!b3 && !!b3.lidId && !b3.screwed, ng: false, slot: 0 },
    R4: { work: !!b4 && !!b4.lidId && b4.screwed && cartonOpen, ng: false, slot: carton ? carton.count : 0, pending: !!b4 && !!b4.lidId && b4.screwed },
  };
}
