// Quỹ đạo DỰ KIẾN của một job (Model thuần): đi theo MỌI nhánh của chương trình (JUMP / CALL / RET / IF), dựng từng
// đoạn MOV bằng đúng hàm buildMotion của bộ điều khiển rồi lấy mẫu, kiểm IK · giới hạn khớp · vùng AABB TRƯỚC KHI CHẠY.
// Dự kiến mang tính thận trọng: nhánh không bao giờ xảy ra khi chạy thật cũng được vẽ và kiểm.
import { INFORM, PREVIEW } from '../../config.js';
import { MM } from '../../utils/math.js';
import { violation } from '../../kinematics/limits.js';
import { buildMotion, sampleMotion } from '../inform/motion.js';

const PROBE = 16;                 // mẫu thô để ước lượng chiều dài đường cong
const NOMINAL_V = 0.3;            // m/s — chỉ ảnh hưởng thời gian, không đổi hình dạng đường đi
const NOMINAL_VJ = 100;           // %

const qKey = (q) => q.map((v) => v.toFixed(4)).join(',');

/** Chiều dài (m) ước lượng theo đường TCP; dừng sớm nếu IK lỗi. */
function estimateLength(yrc, motion, q) {
  const tmp = q.slice();
  let prev = null;
  let length = 0;
  for (let i = 0; i <= PROBE; i++) {
    if (!sampleMotion(motion, (motion.duration * i) / PROBE, tmp)) break;
    const f = yrc.kin.fk(tmp);
    if (prev) length += Math.hypot(f.x - prev[0], f.y - prev[1], f.z - prev[2]);
    prev = [f.x, f.y, f.z];
  }
  return length;
}

/**
 * Lấy mẫu một đoạn. @returns {{points:Float64Array, ok:boolean, error:string, endQ:number[]|null}}
 *   points: [x,y,z, …] Base Frame (m); endQ null ⇒ không đi hết đoạn được
 */
function sampleSegment(yrc, motion, q) {
  const length = estimateLength(yrc, motion, q);
  const n = Math.max(PREVIEW.MIN_SAMPLES, Math.min(PREVIEW.MAX_SAMPLES, Math.ceil(length / PREVIEW.SPACING)));
  const out = [];
  const cur = q.slice();
  let error = '';
  let complete = true;
  for (let i = 0; i <= n; i++) {
    if (!sampleMotion(motion, (motion.duration * i) / n, cur)) {
      error = error || `IK ${motion.m.lastError} giữa đường đi`;
      complete = false;
      break;
    }
    const f = yrc.kin.fk(cur);
    out.push(f.x, f.y, f.z);
    if (error) continue;                    // đã biết đoạn hỏng: vẫn lấy tiếp mẫu để vẽ đỏ cả đoạn
    const bad = violation(cur, yrc.lim);
    if (bad !== -1) error = `J${bad + 1} vượt giới hạn khớp giữa đường đi`;
    else if (!yrc.tcpInZone(f)) error = `TCP ra ngoài vùng của ${yrc.id}`;
  }
  return { points: Float64Array.from(out), ok: error === '', error, endQ: complete ? cur : null };
}

/** Nút IF tại `i`: chỉ số lệnh đầu của MỌI nhánh có thể được chọn (kể cả bỏ qua cả khối). */
function branchTargets(nodes, i) {
  const out = [];
  let k = i;
  let hasElse = false;
  while (k !== undefined && nodes[k].op !== 'ENDIF') {
    out.push(k + 1);
    hasElse = hasElse || nodes[k].op === 'ELSE';
    k = nodes[k].next;
  }
  if (!hasElse) out.push((nodes[i].end ?? nodes.length - 1) + 1);
  return out;
}

/** Các trạng thái kế tiếp của lệnh KHÔNG di chuyển. */
function successors(state, node, jobs) {
  const job = jobs[state.job];
  const go = (pc) => ({ ...state, pc });
  const next = go(state.pc + 1);
  const ret = () => {
    const top = state.stack[state.stack.length - 1];
    return top ? [{ ...state, job: top.job, pc: top.pc, stack: state.stack.slice(0, -1) }] : [];
  };
  switch (node.op) {
    case 'END': return ret();
    case 'RET': return node.cond ? [next, ...ret()] : ret();
    case 'JUMP': {
      const jump = go(job.labels.get(node.label));
      return node.cond ? [next, jump] : [jump];
    }
    case 'CALL': {
      if (!jobs[node.job] || state.stack.length >= INFORM.CALL_DEPTH_MAX) return node.cond ? [next] : [];
      const call = { ...state, job: node.job, pc: 0, stack: [...state.stack, { job: state.job, pc: state.pc + 1 }] };
      return node.cond ? [next, call] : [call];
    }
    case 'IF': return branchTargets(job.nodes, state.pc).map(go);
    case 'ELSEIF':
    case 'ELSE': return [go((node.end ?? job.nodes.length - 1) + 1)];
    default: return [next];
  }
}

/** SET P### P###: bảng điểm riêng cho nhánh này. */
function withCopy(state, node) {
  const from = state.positions.get(node.src);
  if (!from) return state;
  const positions = new Map(state.positions);
  positions.set(node.dst, { ...from, id: node.dst });
  return { ...state, positions, overlay: `${state.overlay}${node.dst}=${from.x},${from.y},${from.z},${from.rz};` };
}

/**
 * @param {import('../yrc.js').YRC} yrc
 * @param {{jobs:Object<string,object>, root:string}} loaded kết quả loadJobs (không có lỗi cú pháp)
 * @param {number[]} [startQ] khớp lúc bắt đầu chạy
 * @returns {{ok:boolean, truncated:boolean, segments:{job:string, line:number, op:string, pos:string, ok:boolean,
 *   error:string, points:Float64Array}[], bad:object|null}}
 */
export function planPath(yrc, loaded, startQ = yrc.q) {
  const { jobs, root } = loaded;
  const segments = [];
  const seenSegments = new Map();
  const seenStates = new Set();
  const queue = [{ job: root, pc: 0, stack: [], q: startQ.slice(), positions: yrc.positions, overlay: '' }];
  let truncated = false;
  while (queue.length) {
    const state = queue.pop();
    const key = `${state.job}|${state.pc}|${state.stack.map((s) => `${s.job}:${s.pc}`).join('>')}|${qKey(state.q)}|${state.overlay}`;
    if (seenStates.has(key)) continue;
    seenStates.add(key);
    if (seenStates.size > PREVIEW.MAX_STATES || segments.length > PREVIEW.MAX_SEGMENTS) {
      truncated = true;
      break;
    }
    const node = jobs[state.job].nodes[state.pc];
    if (!node) {                                    // hết chương trình = END
      queue.push(...successors(state, { op: 'END' }, jobs));
      continue;
    }
    if (node.op === 'SETP') {
      queue.push({ ...withCopy(state, node), pc: state.pc + 1 });
      continue;
    }
    if (node.op !== 'MOVJ' && node.op !== 'MOVL' && node.op !== 'MOVC') {
      queue.push(...successors(state, node, jobs));
      continue;
    }
    if (node.until) queue.push({ ...state, pc: state.pc + 1 });   // UNTIL đúng sẵn ⇒ không chuyển động
    const segKey = `${state.job}|${state.pc}|${qKey(state.q)}|${state.overlay}`;
    let seg = seenSegments.get(segKey);
    if (!seg) {
      const base = { job: state.job, line: node.line, op: node.op, pos: node.pos };
      const motion = buildMotion(node, {
        kin: yrc.kin, lim: yrc.lim, positions: state.positions, q: state.q, vj: NOMINAL_VJ, v_ms: NOMINAL_V,
      });
      if (!motion.ok) {
        seg = { ...base, ok: false, error: motion.error, points: failedLine(yrc, state, node), endQ: null };
      } else seg = { ...base, ...sampleSegment(yrc, motion, state.q) };
      seenSegments.set(segKey, seg);
      segments.push(seg);
    }
    if (seg.endQ) queue.push({ ...state, pc: state.pc + 1, q: seg.endQ });
  }
  const bad = segments.find((s) => !s.ok) || null;
  return { ok: !bad && !truncated, truncated, segments, bad };
}

/** Đoạn không dựng được quỹ đạo (IK / thiếu điểm): vẽ đoạn thẳng đỏ tới điểm đích nếu điểm có toạ độ. */
function failedLine(yrc, state, node) {
  const to = state.positions.get(node.pos);
  if (!to) return new Float64Array(0);
  const f = yrc.kin.fk(state.q);
  return Float64Array.of(f.x, f.y, f.z, to.x * MM, to.y * MM, to.z * MM);
}

/** Câu tóm tắt kết quả xem trước. */
export function planText(plan) {
  if (plan.bad) {
    return `✖ ${plan.bad.job} dòng ${String(plan.bad.line).padStart(4, '0')} ${plan.bad.op} ${plan.bad.pos}: ${plan.bad.error}`;
  }
  if (plan.truncated) return '✖ Chương trình quá nhiều nhánh — không kiểm hết được quỹ đạo';
  return `✔ Quỹ đạo dự kiến hợp lệ (${plan.segments.length} đoạn)`;
}
