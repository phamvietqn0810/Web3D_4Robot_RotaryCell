// Vùng biến người dùng của một bộ điều khiển: B000–B099 (byte), I000–I099 (integer), D000–D099 (double integer).
// Model thuần. Biến giữ nguyên giá trị khi job khởi động lại (như bộ điều khiển thật), chỉ xoá bằng clear().
import { INFORM } from '../../config.js';

/** Miền giá trị số nguyên của từng loại biến (theo kiểu biến của YRC). */
export const VAR_TYPES = Object.freeze({
  B: Object.freeze({ min: 0, max: 255 }),
  I: Object.freeze({ min: -32768, max: 32767 }),
  D: Object.freeze({ min: -2147483648, max: 2147483647 }),
});

const NAME = /^([BID])([0-9]{3})$/i;

export const varName = (type, index) => `${type}${String(index).padStart(3, '0')}`;

/** @returns {{type:'B'|'I'|'D', index:number}|null} null nếu không phải tên biến hợp lệ */
export function parseVarName(token) {
  const m = NAME.exec(token);
  if (!m) return null;
  const index = Number(m[2]);
  return index < INFORM.VAR_COUNT ? { type: m[1].toUpperCase(), index } : null;
}

export function inRange(type, value) {
  const r = VAR_TYPES[type];
  return Number.isInteger(value) && value >= r.min && value <= r.max;
}

export class Variables {
  constructor() {
    this._data = {};
    for (const type of Object.keys(VAR_TYPES)) this._data[type] = new Array(INFORM.VAR_COUNT).fill(0);
    this.version = 0;               // tăng mỗi lần có giá trị đổi — UI chỉ vẽ lại khi cần
  }

  get(type, index) {
    return this._data[type][index];
  }

  /** @returns {boolean} false (giữ nguyên giá trị cũ) nếu ngoài miền của loại biến hoặc sai chỉ số */
  set(type, index, value) {
    const arr = this._data[type];
    if (!arr || !(index >= 0 && index < arr.length) || !inRange(type, value)) return false;
    if (arr[index] !== value) {
      arr[index] = value;
      this.version++;
    }
    return true;
  }

  clear() {
    for (const arr of Object.values(this._data)) arr.fill(0);
    this.version++;
  }

  /** Chép toàn bộ giá trị từ vùng biến khác (ô chạy khô phải xuất phát từ đúng giá trị của ô thật). */
  copyFrom(other) {
    for (const [type, arr] of Object.entries(this._data)) other._data[type].forEach((v, i) => { arr[i] = v; });
    this.version++;
  }
}

/**
 * Phép toán INFORM trên biến, kết quả ghi vào `dst`.
 * @param {Variables} vars
 * @param {'SET'|'ADD'|'SUB'|'INC'|'DEC'|'AND'|'OR'} op  AND / OR là phép logic theo bit trên byte
 * @param {{type:string,index:number}} dst
 * @param {number} value toán hạng thứ hai (bỏ qua với INC / DEC)
 * @returns {boolean} false nếu kết quả tràn miền giá trị
 */
export function applyVarOp(vars, op, dst, value) {
  const a = vars.get(dst.type, dst.index);
  let r;
  switch (op) {
    case 'SET': r = value; break;
    case 'ADD': r = a + value; break;
    case 'SUB': r = a - value; break;
    case 'INC': r = a + 1; break;
    case 'DEC': r = a - 1; break;
    case 'AND': r = a & value; break;
    case 'OR': r = a | value; break;
    default: return false;
  }
  return vars.set(dst.type, dst.index, r);
}
