// Điều kiện INFORM dùng chung cho JUMP/CALL … IF, RET IF, PAUSE IF, IF (…) THEN và ELSEIF (…) THEN. Hàm thuần.
//   IN#(n)=ON|OFF · B###|I###|D### (=, <>, <, >) hằng số hoặc biến cùng loại · $TIMEOUT=ON|OFF (cờ của WAIT … T=)
import { parseVarName, inRange, VAR_TYPES, varName } from './variables.js';

export const IO_INDEX_MAX = 8;       // IN#/OT# hợp lệ: 1…8 (1–3 theo §6.2; R4 dùng thêm IN#(4) chọn ô thùng)

const IN_FORM = /^IN#\(([0-9]+)\)\s*(<>|=|<|>)\s*(.*)$/i;
const TIMEOUT_FORM = /^\$TIMEOUT\s*=\s*(ON|OFF)$/i;
const VAR_FORM = /^([A-Za-z][0-9]+)\s*(<>|=|<|>)\s*(.*)$/;
const INTEGER = /^-?[0-9]+$/;

/** Lỗi chỉ số I/O, hoặc null nếu hợp lệ. */
export function ioError(n) {
  return Number.isInteger(n) && n >= 1 && n <= IO_INDEX_MAX ? null : `chỉ số I/O ${n} ngoài [1, ${IO_INDEX_MAX}]`;
}

/**
 * Toán hạng vế phải: hằng số nguyên hoặc biến cùng loại `type`.
 * @returns {{operand?:object, error?:string}}
 */
export function parseOperand(token, type) {
  if (INTEGER.test(token)) {
    const v = Number(token);
    if (!inRange(type, v)) return { error: `hằng ${token} ngoài miền biến ${type} [${VAR_TYPES[type].min}, ${VAR_TYPES[type].max}]` };
    return { operand: { kind: 'const', v } };
  }
  const ref = parseVarName(token);
  if (!ref) return { error: `"${token}" không phải hằng số nguyên hay biến ${type}000–${type}099` };
  if (ref.type !== type) return { error: `${varName(ref.type, ref.index)} khác loại: cần hằng số hoặc biến ${type}###` };
  return { operand: { kind: 'var', type: ref.type, index: ref.index } };
}

/** @returns {{cond?:object, error?:string}} không bao giờ ném ngoại lệ */
export function parseCondition(text) {
  const s = String(text).trim();
  let m;
  if ((m = TIMEOUT_FORM.exec(s))) return { cond: { kind: 'timeout', on: m[1].toUpperCase() === 'ON' } };
  if ((m = IN_FORM.exec(s))) {
    const n = Number(m[1]);
    const value = m[3].toUpperCase();
    if (m[2] !== '=' || (value !== 'ON' && value !== 'OFF')) return { error: `điều kiện "${s}": IN# chỉ so sánh =ON hoặc =OFF` };
    const bad = ioError(n);
    return bad ? { error: bad } : { cond: { kind: 'in', n, on: value === 'ON' } };
  }
  if ((m = VAR_FORM.exec(s))) {
    const lhs = parseVarName(m[1]);
    if (!lhs) return { error: `biến "${m[1]}" không hợp lệ (B000–B099, I000–I099, D000–D099)` };
    if (/^[=<>]/.test(m[3])) return { error: `điều kiện "${s}": toán tử chỉ gồm =, <>, <, >` };
    const rhs = parseOperand(m[3].trim(), lhs.type);
    return rhs.error ? { error: `điều kiện "${s}": ${rhs.error}` } : { cond: { kind: 'var', lhs, cmp: m[2], rhs: rhs.operand } };
  }
  return { error: `điều kiện không hiểu: "${s}"` };
}

/** Giá trị của toán hạng {kind:'const'|'var'}. */
export function operandValue(operand, vars) {
  return operand.kind === 'const' ? operand.v : vars.get(operand.type, operand.index);
}

/**
 * @param {object} cond nút do parseCondition tạo
 * @param {(n:number)=>boolean} readIn
 * @param {import('./variables.js').Variables} vars
 * @param {boolean} timeoutFlag cờ $TIMEOUT
 */
export function evalCondition(cond, readIn, vars, timeoutFlag) {
  if (cond.kind === 'in') return readIn(cond.n) === cond.on;
  if (cond.kind === 'timeout') return timeoutFlag === cond.on;
  const a = vars.get(cond.lhs.type, cond.lhs.index);
  const b = operandValue(cond.rhs, vars);
  if (cond.cmp === '=') return a === b;
  if (cond.cmp === '<>') return a !== b;
  return cond.cmp === '<' ? a < b : a > b;
}
