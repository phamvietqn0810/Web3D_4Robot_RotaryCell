// Khóa liên động (CLAUDE.md §5.5): điều kiện được phép index mâm và điều kiện Start. Model thuần.
import { ROBOT_IDS } from '../config.js';

/** Mọi robot đang ở HOME (TCP ngoài đĩa mâm, Z ≥ Z_travel). */
export function allHome(yrcs) {
  return ROBOT_IDS.every((id) => yrcs[id].isHome());
}

/** Có tool nào đang giữ vật phía trên mâm không (robot chưa nhả). */
export function anyHolding(yrcs) {
  return ROBOT_IDS.some((id) => yrcs[id].tool.isHolding);
}

/**
 * Được phép index khi: (a) DI_12 = 1 (cả 4 robot báo xong), (b) cả 4 ở HOME, (c) không E-Stop/báo động/đóng băng,
 * (d) không vật nào đang được tool giữ, và mâm đang đứng yên.
 * @param {{io:object, yrcs:object, table:object, frozen:boolean, alarm:string|null}} s
 */
export function canIndex({ io, yrcs, table, frozen, alarm }) {
  return io.get('DI_12') === 1 && io.get('DI_02') === 1 && !alarm && !frozen
    && !table.isMoving && allHome(yrcs) && !anyHolding(yrcs);
}

/** Mọi robot đang SERVO ON. */
export function allServoOn(yrcs) {
  return ROBOT_IDS.every((id) => yrcs[id].servoOn);
}

/** Được phép Start mới (không phải tiếp tục sau E-Stop): không E-Stop, không báo động, servo ON, robot ở HOME, tool rỗng. */
export function canStart({ io, yrcs, alarm }) {
  return io.get('DI_02') === 1 && !alarm && allServoOn(yrcs) && allHome(yrcs) && !anyHolding(yrcs);
}

/** Lý do START mới bị chặn (để ghi lịch sử cảnh báo). */
export function startBlockReason(yrcs) {
  if (!allServoOn(yrcs)) return 'START bị chặn: servo đang OFF';
  if (anyHolding(yrcs)) return 'START bị chặn: tool đang giữ vật (TEACH → IN/OUT để nhả)';
  return 'START bị chặn: robot chưa ở HOME';
}
