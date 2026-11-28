// Xuất / nạp TỪNG job dạng .JBI (dùng inform/jbi.js) cho kho dạy. Hàm thuần trên Teaching — không DOM.
// Khi nạp: không bao giờ ghi đè điểm nhà máy, điểm người dùng đang có hay job đang có. Vị trí lệch được cấp ô P1xx
// trống mới (và sửa lại tham chiếu trong job); job trùng tên được thêm hậu tố. Hỏng một vị trí ⇒ không đổi gì cả.
import { ROBOT_IDS, TEACH } from '../../config.js';
import { exportJbi, importJbi } from '../inform/jbi.js';
import { checkUserPoint, isUserPointId, USER_POINT_IDS } from './pointCheck.js';
import { isComment, normalizeLine, pointRefs } from './jobSyntax.js';
import { jobNameError, normalizeJobName } from './teachData.js';

/**
 * @param {import('./teaching.js').Teaching} teaching
 * @param {string} name job gốc (= tên robot) hoặc job người dùng
 * @returns {{ok:boolean, filename?:string, text?:string, reason?:string}}
 */
export function buildJobFile(teaching, name) {
  const { robotId, yrc, store } = teaching;
  const lines = name === robotId ? yrc.programLines : store.job(robotId, name)?.slice(1, -1);  // bỏ NOP … END
  if (!lines) return { ok: false, reason: `Không có job ${name}` };
  try {
    return { ok: true, filename: `${name}.JBI`, text: exportJbi({ name, lines, positions: yrc.positions }) };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

const close = (a, b) => ['x', 'y', 'z', 'rz'].every((k) => Math.abs(a[k] - b[k]) <= TEACH.JBI_SAME_TOL);

/** Quyết định mỗi vị trí trong tệp đi vào ô nào. */
function planPoints(teaching, positions, fileRefs) {
  const { robotId, yrc } = teaching;
  const claimed = new Set([...teaching.referencedPoints(), ...yrc.positions.keys(), ...fileRefs, ...positions.keys()]);
  const rename = new Map();
  const writes = [];
  const used = teaching.referencedPoints();
  for (const [id, p] of positions) {
    const existing = yrc.positions.get(id);
    if (existing && close(existing, p)) continue;                       // đã có đúng điểm này: giữ nguyên bản gốc
    let target = id;
    if (!isUserPointId(id) || existing || used.has(id)) {
      target = USER_POINT_IDS.find((free) => !claimed.has(free));
      if (!target) return { ok: false, reason: 'hết ô điểm người dùng P1xx trống' };
      claimed.add(target);
      rename.set(id, target);
    }
    const check = checkUserPoint(robotId, p);
    if (!check.ok) return { ok: false, reason: `vị trí ${id} không dùng được cho ${robotId}: ${check.reason}` };
    writes.push([target, p]);
  }
  return { ok: true, rename, writes };
}

/**
 * Nạp tệp .JBI thành job người dùng của robot đang gắn Pendant.
 * @returns {{ok:boolean, name?:string, renamed?:Map<string,string>, reason?:string}}
 */
export function importJobFile(teaching, text) {
  const file = importJbi(text);
  const fail = (reason) => ({ ok: false, reason: `Không nạp được .JBI: ${reason}` });
  if (!file.ok) return fail(`dòng ${file.errors[0].line + 1}: ${file.errors[0].message}`);

  let base = normalizeJobName(file.name);
  if (ROBOT_IDS.includes(base)) base = `${base}-JBI`;                    // tệp xuất từ job gốc
  const bad = jobNameError(base);
  if (bad) return fail(bad);

  const plan = planPoints(teaching, file.positions, pointRefs(file.lines));
  if (!plan.ok) return fail(plan.reason);
  const lines = file.lines.map((raw) => normalizeLine(isComment(raw)
    ? raw : raw.replace(/\bP[0-9]{3}\b/gi, (id) => plan.rename.get(id.toUpperCase()) || id)));

  const name = teaching.uniqueJobName(base);
  for (const [id, p] of plan.writes) teaching.store.setPoint(teaching.robotId, id, p);
  const saved = teaching.store.setJob(teaching.robotId, name, ['NOP', ...lines, 'END']);
  return saved.ok ? { ok: true, name, renamed: plan.rename } : fail(saved.reason);
}
