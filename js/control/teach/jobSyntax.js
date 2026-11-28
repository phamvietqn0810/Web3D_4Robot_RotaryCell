// Kiểm cú pháp cho trình soạn job (hàm thuần, dùng lại parser): kiểm dòng buffer, chẩn đoán cả job, dòng lệnh
// di chuyển và ô giữ chỗ "P***" (= ghi vị trí hiện tại vào ô P1xx trống kế tiếp khi INSERT).
import { parseProgram } from '../inform/parser.js';

export const PLACEHOLDER = 'P***';

const MOTION = /^(\s*(?:MOVJ|MOVL|MOVC)\s+)(P[0-9]{3}|P\*\*\*)(?=\s|$)/i;
const CALL = /^(\s*CALL\s+JOB:)([A-Za-z0-9_-]+)/i;
const POINT_REF = /\bP[0-9]{3}\b/gi;
const STAND_IN = 'P001';          // điểm nhà máy có ở mọi robot — thế chỗ P*** khi kiểm cú pháp

export const isComment = (line) => line.trimStart().startsWith("'");

/** @returns {string|null} tên vị trí (hoặc P***) mà lệnh di chuyển trỏ tới; null nếu không phải lệnh MOV */
export function motionTarget(line) {
  const m = MOTION.exec(line);
  return m ? m[2].toUpperCase() : null;
}

export const withMotionTarget = (line, id) => line.replace(MOTION, (m, head) => `${head}${id}`);

/** Chuẩn hoá dòng trước khi ghi vào job: bỏ khoảng trắng thừa hai đầu, tên job trong CALL viết hoa. */
export function normalizeLine(line) {
  return String(line ?? '').replace(/[\r\n]+/g, ' ').trim()
    .replace(CALL, (m, head, name) => `${head}${name.toUpperCase()}`);
}

/** Các P### mà một job nhắc tới (không tính trong chú thích). */
export function pointRefs(lines) {
  const out = new Set();
  for (const line of lines) {
    if (isComment(line)) continue;
    for (const m of line.match(POINT_REF) || []) out.add(m.toUpperCase());
  }
  return out;
}

/**
 * Lỗi CỦA RIÊNG DÒNG đang soạn (lỗi phụ thuộc ngữ cảnh như thiếu ENDIF / nhãn / điểm chưa dạy không tính).
 * @param {string} text
 * @param {Map<string,*>} positions
 * @returns {{ok:boolean, empty:boolean, error:string, placeholder:boolean}}
 */
export function checkLine(text, positions) {
  const line = normalizeLine(text);
  if (!line) return { ok: false, empty: true, error: '', placeholder: false };
  const placeholder = motionTarget(line) === PLACEHOLDER;
  const probe = placeholder ? withMotionTarget(line, STAND_IN) : line;
  const r = parseProgram([probe], { positions });
  let error = r.errors.find((e) => !e.structural)?.message || '';
  if (!error && !isComment(line) && line.includes(PLACEHOLDER) && !placeholder) {
    error = `${PLACEHOLDER} chỉ đứng ở vị trí đích của MOVJ / MOVL / MOVC`;
  }
  return { ok: !error, empty: false, error, placeholder };
}

/**
 * Chẩn đoán cả job: lỗi (tô đỏ) và cảnh báo (tô vàng) theo chỉ số dòng.
 * @param {string[]} lines
 * @param {{positions:Map<string,*>, jobNames:Set<string>}} ctx jobNames: job mà CALL được phép gọi
 * @returns {{errors:Map<number,string[]>, warnings:Map<number,string[]>}}
 */
export function diagnoseJob(lines, { positions, jobNames }) {
  const r = parseProgram(lines, { positions });
  const errors = new Map();
  const warnings = new Map();
  const push = (map, line, message) => {
    if (!map.has(line)) map.set(line, []);
    map.get(line).push(message);
  };
  for (const e of r.errors) push(errors, e.line, e.message);
  for (const w of r.warnings) push(warnings, w.line, w.message);
  for (const n of r.nodes) {
    if (n.op === 'CALL' && !jobNames.has(n.job)) push(errors, n.line, `không có job ${n.job}`);
  }
  return { errors, warnings };
}
