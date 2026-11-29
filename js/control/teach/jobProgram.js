// Nạp một job (và mọi job nó CALL tới) thành chương trình chạy được: dùng chung cho TEST / PLAY, xem trước quỹ đạo,
// chạy khô và triển khai. Model thuần.
import { parseProgram } from '../inform/parser.js';
import { pointRefs } from './jobSyntax.js';

/** Nội dung mọi job của robot: job gốc R# + job người dùng. */
export function jobSources(teaching, robotId) {
  const out = { [robotId]: teaching.yrcs[robotId].programLines };
  for (const name of teaching.store.jobNames(robotId)) out[name] = teaching.store.job(robotId, name);
  return out;
}

/**
 * @returns {{ok:boolean, root:string, jobs:Object<string,object>, lines:Object<string,string[]>,
 *   errors:{job:string, line:number, message:string}[]}} jobs / lines chỉ gồm `root` và các job nó với tới
 */
export function loadJobs(teaching, robotId, root) {
  const sources = jobSources(teaching, robotId);
  const { positions } = teaching.yrcs[robotId];
  const jobs = {};
  const lines = {};
  const errors = [];
  if (!Object.hasOwn(sources, root)) {
    return { ok: false, root, jobs, lines, errors: [{ job: root, line: -1, message: `không có job ${root}` }] };
  }
  const queue = [root];
  while (queue.length) {
    const name = queue.shift();
    if (Object.hasOwn(jobs, name)) continue;
    lines[name] = sources[name];
    jobs[name] = parseProgram(sources[name], { positions });
    for (const e of jobs[name].errors) errors.push({ job: name, line: e.line, message: e.message });
    for (const n of jobs[name].nodes) {
      if (n.op !== 'CALL' || !n.job) continue;
      if (Object.hasOwn(sources, n.job)) queue.push(n.job);
      else errors.push({ job: name, line: n.line, message: `không có job ${n.job}` });
    }
  }
  return { ok: errors.length === 0, root, jobs, lines, errors };
}

/** "JOB dòng 0005: lý do" — câu hiển thị cho lỗi đầu tiên. */
export const errorText = (e) => (e.line < 0 ? e.message : `${e.job} dòng ${String(e.line).padStart(4, '0')}: ${e.message}`);

/**
 * Dấu vân tay của một chương trình: nội dung các job + toạ độ mọi điểm được tham chiếu. Điểm là đích của SET P1## …
 * trong chính chương trình không tính (job tự ghi khi chạy). Đổi dấu ⇒ kết quả chạy khô / lượt chạy cũ hết hiệu lực.
 */
export function programSignature(loaded, positions) {
  const written = new Set();
  const refs = new Set();
  const names = Object.keys(loaded.lines).sort();
  for (const name of names) {
    for (const n of loaded.jobs[name].nodes) if (n.op === 'SETP') written.add(n.dst);
    for (const id of pointRefs(loaded.lines[name])) refs.add(id);
  }
  const points = [...refs].filter((id) => !written.has(id)).sort().map((id) => {
    const p = positions.get(id);
    return p ? [id, p.x, p.y, p.z, p.rz] : [id];
  });
  return JSON.stringify([loaded.root, names.map((n) => [n, loaded.lines[n]]), points]);
}
