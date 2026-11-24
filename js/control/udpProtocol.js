// Khung gói HSES (High-Speed Ethernet Server) của YRC1000micro — HÀM THUẦN, không phụ thuộc DOM/Three.
// Đây là bản MÔ PHỎNG theo tinh thần tài liệu Yaskawa (CLAUDE.md §6.5: mã lệnh/byte tham khảo, không bắt buộc khớp 100 %).
//
// Header 32 byte (little-endian), theo thứ tự:
//   0-3   "YERC"  (đọc uint32 LE = 0x43524559)        4-5  cỡ header = 0x0020        6-7  cỡ phần dữ liệu (payload)
//   8     dự trữ = 3                                  9    phân loại = 1 (robot)      10   ACK: 0 yêu cầu / 1 trả lời
//   11    request ID (khớp yêu cầu ↔ trả lời)         12-15 số khối (trả lời cuối = 0x80000000)
//   16-23 "99999999"                                  24-25 mã lệnh   26-27 instance   28 attribute
//   29    service (trả lời = service | 0x80)          30   mã trạng thái (trả lời; 0 = OK)   31 dự trữ
// Payload đặt ngay sau header; mọi trường dữ liệu là int32 LE (trừ chuỗi tên job).
import { UDP } from '../config.js';

export const CMD = Object.freeze({
  STATUS: 0x72,        // đọc trạng thái (data 1 / data 2)
  JOB: 0x73,           // đọc job đang chạy: tên, dòng, bước, override tốc độ
  POSITION: 0x75,      // đọc vị trí: instance 1 = xung, 101 = Cartesian (Base Frame)
  IO: 0x78,            // đọc I/O robot: instance 1 = IN#(1…8), 2 = OT#(1…8) (bit n−1 = tín hiệu n)
  SERVO: 0x83,         // SERVO ON/OFF: payload [1 = ON, 2 = OFF]
  START_JOB: 0x86,     // bắt đầu JOB (chạy một chu trình của robot khi PLC IDLE)
  MOVE_CART: 0x8a,     // di chuyển toạ độ Descartes
  MOVE_PULSE: 0x8b,    // di chuyển theo xung
});

export const CMD_NAME = Object.freeze({
  [CMD.STATUS]: 'STATUS', [CMD.JOB]: 'JOB', [CMD.POSITION]: 'POSITION', [CMD.IO]: 'IO',
  [CMD.SERVO]: 'SERVO', [CMD.START_JOB]: 'START_JOB', [CMD.MOVE_CART]: 'MOVE_CART', [CMD.MOVE_PULSE]: 'MOVE_PULSE',
});

export const SERVICE = Object.freeze({ GET_ALL: 0x01, GET_SINGLE: 0x0e, SET_SINGLE: 0x10 });

/** Mã trạng thái trả lời (mock). */
export const STATUS_CODE = Object.freeze({
  OK: 0x00, BAD_CMD: 0x08, BAD_INSTANCE: 0x09, BAD_DATA: 0x0b, NOT_ALLOWED: 0x1f, REJECTED: 0x20,
});

export const HEADER_ID_LE = 0x43524559;       // "YERC" đọc như uint32 little-endian
const ID_BYTES = [0x59, 0x45, 0x52, 0x43];    // 'Y','E','R','C'
const FILLER = [0x39, 0x39, 0x39, 0x39, 0x39, 0x39, 0x39, 0x39];  // "99999999"
const BLOCK_LAST = 0x80000000;

/** Đóng gói int32 LE liên tiếp thành payload. */
export function packI32(values) {
  const b = new Uint8Array(values.length * 4);
  const dv = new DataView(b.buffer);
  values.forEach((v, i) => dv.setInt32(i * 4, v | 0, true));
  return b;
}

/** Đọc int32 thứ i của payload (0 nếu thiếu). */
export function readI32(payload, i) {
  return payload.byteLength >= (i + 1) * 4 ? new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getInt32(i * 4, true) : 0;
}

/**
 * @param {{ack?:0|1, reqId?:number, cmd:number, instance?:number, attribute?:number, service?:number,
 *   status?:number, payload?:Uint8Array}} p
 * @returns {Uint8Array} gói đầy đủ (header 32 byte + payload)
 */
export function encodePacket({ ack = 0, reqId = 0, cmd, instance = 0, attribute = 0, service = 0, status = 0, payload = null }) {
  const n = payload ? payload.length : 0;
  const out = new Uint8Array(UDP.HEADER_SIZE + n);
  const dv = new DataView(out.buffer);
  out.set(ID_BYTES, 0);
  dv.setUint16(4, UDP.HEADER_SIZE, true);
  dv.setUint16(6, n, true);
  out[8] = 3;
  out[9] = 1;
  out[10] = ack;
  out[11] = reqId & 0xff;
  dv.setUint32(12, ack ? BLOCK_LAST : 0, true);
  out.set(FILLER, 16);
  dv.setUint16(24, cmd, true);
  dv.setUint16(26, instance, true);
  out[28] = attribute;
  out[29] = ack ? (service | 0x80) & 0xff : service;
  out[30] = status;
  if (n) out.set(payload, UDP.HEADER_SIZE);
  return out;
}

/**
 * Giải mã gói. Không bao giờ ném ngoại lệ: lỗi trả về { valid:false, error }.
 * @param {Uint8Array} b
 */
export function decodePacket(b) {
  if (!(b instanceof Uint8Array) || b.length < UDP.HEADER_SIZE) return { valid: false, error: 'gói ngắn hơn header 32 byte' };
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0, true) !== HEADER_ID_LE) return { valid: false, error: 'sai định danh (cần "YERC")' };
  const headerSize = dv.getUint16(4, true);
  const dataSize = dv.getUint16(6, true);
  if (headerSize !== UDP.HEADER_SIZE) return { valid: false, error: `cỡ header ${headerSize} ≠ ${UDP.HEADER_SIZE}` };
  if (b.length !== headerSize + dataSize) return { valid: false, error: 'cỡ payload không khớp độ dài gói' };
  return {
    valid: true,
    ack: b[10],
    reqId: b[11],
    block: dv.getUint32(12, true),
    cmd: dv.getUint16(24, true),
    instance: dv.getUint16(26, true),
    attribute: b[28],
    service: b[29],
    status: b[30],
    payload: b.subarray(headerSize),
  };
}

/** Chuỗi hex (cách nhau bằng dấu cách), cắt bớt sau `max` byte. */
export function hex(bytes, max = bytes.length) {
  const n = Math.min(bytes.length, max);
  let s = '';
  for (let i = 0; i < n; i++) s += (i ? ' ' : '') + bytes[i].toString(16).padStart(2, '0');
  return bytes.length > n ? `${s} …` : s;
}

/** Mô tả một dòng cho log: "ACK req#12 0x75 POSITION inst=101 svc=0x8E st=0x00 len=52". */
export function describePacket(bytes) {
  const d = decodePacket(bytes);
  if (!d.valid) return `GÓI LỖI: ${d.error}`;
  const name = CMD_NAME[d.cmd] || '?';
  const base = `${d.ack ? 'ANS' : 'REQ'} #${d.reqId} 0x${d.cmd.toString(16)} ${name} inst=${d.instance}`;
  return `${base} svc=0x${d.service.toString(16)}${d.ack ? ` st=0x${d.status.toString(16).padStart(2, '0')}` : ''} len=${d.payload.length}`;
}
