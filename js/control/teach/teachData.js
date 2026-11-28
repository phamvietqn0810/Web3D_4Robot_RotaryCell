// Định dạng dữ liệu dạy (JSON): điểm người dùng, job người dùng, User Frame của 4 robot — và kiểm tra khi nạp.
// Hàm thuần. Chuỗi xuất ra TẤT ĐỊNH (khoá được sắp xếp) nên "xuất → nạp → xuất" cho đúng cùng một chuỗi.
import { ROBOT_IDS } from '../../config.js';
import { checkUserPoint, pointIdError } from './pointCheck.js';

export const BUNDLE_FORMAT = 'rotary-cell-teach';
export const BUNDLE_VERSION = 1;
const JOB_NAME = /^[A-Z0-9_-]{1,32}$/;
const FRAME_NAMES = ['ORG', 'XX', 'XY'];

export const normalizeJobName = (name) => String(name ?? '').trim().toUpperCase();

/** Lý do tên job (đã chuẩn hoá) không dùng được cho job người dùng, hoặc null. */
export function jobNameError(name) {
  if (!JOB_NAME.test(name)) return `tên job "${name}" không hợp lệ (1–32 ký tự A–Z, 0–9, _ -)`;
  return ROBOT_IDS.includes(name) ? `"${name}" là tên job gốc (chỉ đọc)` : null;
}

/** Job người dùng luôn có đúng dạng của pendant: dòng đầu NOP, dòng cuối END (hai dòng này không sửa được). */
export function jobLinesError(lines) {
  if (!Array.isArray(lines) || !lines.every((l) => typeof l === 'string' && !/[\r\n]/.test(l))) {
    return 'nội dung job phải là mảng chuỗi, mỗi phần tử một dòng';
  }
  return lines.length >= 2 && lines[0] === 'NOP' && lines[lines.length - 1] === 'END'
    ? null : 'job phải bắt đầu bằng NOP và kết thúc bằng END';
}

export function emptyRobotData() {
  return { points: {}, jobs: {}, frame: null };
}

export function emptyData() {
  return Object.fromEntries(ROBOT_IDS.map((id) => [id, emptyRobotData()]));
}

const sorted = (obj, map = (v) => v) => Object.fromEntries(Object.keys(obj).sort().map((k) => [k, map(obj[k])]));

export function serialize(data) {
  const robots = Object.fromEntries(ROBOT_IDS.map((id) => [id, {
    points: sorted(data[id].points, (p) => ({ x: p.x, y: p.y, z: p.z, rz: p.rz })),
    jobs: sorted(data[id].jobs),
    frame: data[id].frame,
  }]));
  return JSON.stringify({ format: BUNDLE_FORMAT, version: BUNDLE_VERSION, robots }, null, 1);
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** 3 điểm khung (mm, BF): mỗi điểm là {x,y,z} hoặc null. @returns {object|null|undefined} undefined nếu sai */
function readFramePoints(src) {
  if (!isObject(src)) return undefined;
  const out = {};
  for (const n of FRAME_NAMES) {
    const p = src[n];
    if (p === null || p === undefined) out[n] = null;
    else if (isObject(p) && [p.x, p.y, p.z].every(Number.isFinite)) out[n] = { x: p.x, y: p.y, z: p.z };
    else return undefined;
  }
  return out;
}

function readFrame(src) {
  if (src === null || src === undefined) return null;
  const points = readFramePoints(src.points);
  const built = src.built === null || src.built === undefined ? null : readFramePoints(src.built);
  return points === undefined || built === undefined ? undefined : { points, built };
}

function readRobot(id, src, out, report) {
  if (!isObject(src) || !isObject(src.points ?? {}) || !isObject(src.jobs ?? {})) {
    report(`${id}: cấu trúc sai`);
    return;
  }
  for (const [pid, p] of Object.entries(src.points ?? {})) {
    let why = pointIdError(pid);
    if (!why) {
      const check = checkUserPoint(id, p);
      if (!check.ok) why = check;
    }
    if (why) report(`${id} ${pid}: ${why.reason}`);
    else out.points[pid] = { x: p.x, y: p.y, z: p.z, rz: p.rz };
  }
  for (const [name, lines] of Object.entries(src.jobs ?? {})) {
    const why = jobNameError(name) || jobLinesError(lines);
    if (why) report(`${id} job ${name}: ${why}`);
    else out.jobs[name] = lines.slice();
  }
  const frame = readFrame(src.frame);
  if (frame === undefined) report(`${id}: User Frame sai định dạng`);
  else out.frame = frame;
}

/**
 * Đọc chuỗi JSON. KHÔNG ném ngoại lệ. Mục hỏng bị bỏ khỏi `data` và ghi vào `errors`;
 * `fatal` = cả tệp không dùng được. Nạp thủ công đòi errors rỗng; mở lại trang thì giữ phần còn tốt.
 * @returns {{fatal:boolean, errors:string[], data:object}}
 */
export function parseBundle(text) {
  const data = emptyData();
  const fail = (message) => ({ fatal: true, errors: [message], data });
  let raw;
  try {
    raw = JSON.parse(String(text).replace(/^﻿/, ''));
  } catch (e) {
    return fail(`không phải JSON hợp lệ (${e.message})`);
  }
  if (!isObject(raw) || raw.format !== BUNDLE_FORMAT) return fail('không phải tệp dữ liệu dạy của ô này');
  if (raw.version !== BUNDLE_VERSION) return fail(`phiên bản dữ liệu ${raw.version} không hỗ trợ (cần ${BUNDLE_VERSION})`);
  if (!isObject(raw.robots)) return fail('thiếu mục "robots"');
  const errors = [];
  for (const [id, src] of Object.entries(raw.robots)) {
    if (ROBOT_IDS.includes(id)) readRobot(id, src, data[id], (m) => errors.push(m));
    else errors.push(`robot "${id}" không tồn tại`);
  }
  return { fatal: false, errors, data };
}
