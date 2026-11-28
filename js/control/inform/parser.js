// Bộ phân tích INFORM (YRC1000micro) — mỗi chuỗi một dòng lệnh → nút AST. KHÔNG bao giờ ném ngoại lệ:
// lỗi được gom vào `errors` kèm số dòng (0-based, trùng chỉ số trong mảng chương trình).
//
// Lệnh hỗ trợ (CLAUDE.md §6.4 + §6.4.1):
//   MOVJ P### [VJ=%] [PL=0…8] · MOVL P### V=mm/s [PL=] [UNTIL IN#(n)=ON|OFF] · MOVC P### V=mm/s [PL=] · SPEED VJ=%
//   DOUT OT#(n) ON|OFF · PULSE OT#(n) T=s · DIN B### IN#(n) · TIMER T=s · WAIT IN#(n)=ON|OFF [T=s]
//   SET|ADD|SUB biến biến|hằng · INC|DEC biến · AND|OR B### B### · SET P1## P###
//   JUMP *LBL [IF đk] · CALL JOB:NAME [IF đk] · RET [IF đk] · PAUSE [IF đk] · IF (đk) THEN / ELSEIF (đk) THEN / ELSE / ENDIF
//   NOP · 'chú thích · END · *NHÃN
import { TEACH } from '../../config.js';
import { parseCondition, parseOperand, ioError, IO_INDEX_MAX } from './conditions.js';
import { parseVarName } from './variables.js';

export { IO_INDEX_MAX };
export const VJ_RANGE = [0.01, 100]; // % tốc độ khớp
export const V_RANGE = [0.1, 2000];  // mm/s
export const PL_RANGE = [0, 8];      // mức làm mượt góc
export const MOVC_MIN_POINTS = 3;

const NUM = '[0-9]+(?:\\.[0-9]+)?';
const TAIL_PL = '(?:\\s+PL=([0-9]+))?';
const re = (src) => new RegExp(`^${src}$`, 'i');

function checkPos(ctx, id) {
  if (!/^P[0-9]{3}$/.test(id)) ctx.err(`tên vị trí ${id} sai (cần P###)`);
  else if (ctx.positions && !ctx.positions.has(id) && !ctx.setTargets.has(id)) ctx.ref(`vị trí ${id} không tồn tại`);
}

function checkRange(ctx, name, v, [lo, hi]) {
  if (v < lo || v > hi) ctx.err(`${name}=${v} ngoài [${lo}, ${hi}]`);
}

function checkIo(ctx, n) {
  const bad = ioError(n);
  if (bad) ctx.err(bad);
}

/** PL > 0 chưa hiện thực làm mượt góc: chỉ cảnh báo, robot vẫn dừng đúng điểm. */
function readPl(ctx, node, text) {
  node.pl = text === undefined ? 0 : Number(text);
  if (node.pl > PL_RANGE[1]) ctx.err(`PL=${node.pl} ngoài [${PL_RANGE[0]}, ${PL_RANGE[1]}]`);
  else if (node.pl > 0) ctx.warn(`PL=${node.pl}: chưa hiện thực làm mượt góc — robot dừng đúng điểm như PL=0`);
}

function readCond(ctx, text) {
  const r = parseCondition(text);
  if (r.error) ctx.err(r.error);
  return r.cond || null;
}

function readTime(ctx, text) {
  const t = Number(text);
  if (!(t > 0)) ctx.err(`T=${text} phải lớn hơn 0`);
  return t;
}

function readVar(ctx, token, onlyType = null) {
  const ref = parseVarName(token);
  if (!ref) ctx.err(`biến "${token}" không hợp lệ (B000–B099, I000–I099, D000–D099)`);
  else if (onlyType && ref.type !== onlyType) ctx.err(`lệnh này chỉ dùng biến ${onlyType}###, không dùng ${token.toUpperCase()}`);
  return ref;
}

/** SET P### P###: chỉ được ghi vào điểm người dùng. */
function buildSetPos(ctx, node, dst, src) {
  node.op = 'SETP';
  node.dst = dst.toUpperCase();
  node.src = src.toUpperCase();
  const [lo, hi] = TEACH.USER_P_RANGE;
  const n = Number(node.dst.slice(1));
  if (!/^P[0-9]{3}$/.test(node.dst)) ctx.err(`tên vị trí ${node.dst} sai (cần P###)`);
  else if (n < lo) ctx.err(`${node.dst}: điểm nhà máy chỉ đọc (chỉ được ghi P${lo}–P${hi})`);
  else if (n > hi) ctx.err(`${node.dst}: chỉ được ghi vào điểm người dùng P${lo}–P${hi}`);
  checkPos(ctx, node.src);
}

function buildArith(ctx, node, op, dstToken, srcToken) {
  node.op = op;
  const logic = op === 'AND' || op === 'OR';
  node.dst = readVar(ctx, dstToken, logic ? 'B' : null);
  node.src = null;
  if (srcToken === undefined) return;
  if (logic) {
    const ref = readVar(ctx, srcToken, 'B');
    node.src = ref ? { kind: 'var', ...ref } : null;
  } else if (node.dst) {
    const r = parseOperand(srcToken, node.dst.type);
    if (r.error) ctx.err(r.error);
    node.src = r.operand || null;
  }
}

/** Mỗi luật: [biểu thức, hàm điền nút]. Luật khớp đầu tiên được dùng. */
const RULES = [
  [re('NOP'), () => {}],
  [re('END'), (c, n) => { n.op = 'END'; }],
  [re(`MOVJ\\s+(P[0-9]+)(?:\\s+VJ=(${NUM}))?${TAIL_PL}`), (c, n, m) => {
    n.op = 'MOVJ'; n.pos = m[1].toUpperCase(); n.vj = m[2] === undefined ? null : Number(m[2]);
    if (n.vj !== null) checkRange(c, 'VJ', n.vj, VJ_RANGE);
    readPl(c, n, m[3]);
    checkPos(c, n.pos);
  }],
  [re(`MOVL\\s+(P[0-9]+)\\s+V=(${NUM})${TAIL_PL}(?:\\s+UNTIL\\s+IN#\\(([0-9]+)\\)=(ON|OFF))?`), (c, n, m) => {
    n.op = 'MOVL'; n.pos = m[1].toUpperCase(); n.v = Number(m[2]); n.until = null;
    checkRange(c, 'V', n.v, V_RANGE);
    readPl(c, n, m[3]);
    if (m[4] !== undefined) {
      n.until = { kind: 'in', n: Number(m[4]), on: m[5].toUpperCase() === 'ON' };
      checkIo(c, n.until.n);
    }
    checkPos(c, n.pos);
  }],
  [re(`MOVC\\s+(P[0-9]+)\\s+V=(${NUM})${TAIL_PL}`), (c, n, m) => {
    n.op = 'MOVC'; n.pos = m[1].toUpperCase(); n.v = Number(m[2]); n.arc = null; n.from = null;
    checkRange(c, 'V', n.v, V_RANGE);
    readPl(c, n, m[3]);
    checkPos(c, n.pos);
  }],
  [re(`SPEED\\s+VJ=(${NUM})`), (c, n, m) => {
    n.op = 'SPEED'; n.vj = Number(m[1]);
    checkRange(c, 'VJ', n.vj, VJ_RANGE);
  }],
  [re('DOUT\\s+OT#\\(([0-9]+)\\)\\s+(ON|OFF)'), (c, n, m) => {
    n.op = 'DOUT'; n.n = Number(m[1]); n.on = m[2].toUpperCase() === 'ON';
    checkIo(c, n.n);
  }],
  [re(`PULSE\\s+OT#\\(([0-9]+)\\)\\s+T=(${NUM})`), (c, n, m) => {
    n.op = 'PULSE'; n.n = Number(m[1]);
    checkIo(c, n.n);
    n.t = readTime(c, m[2]);
  }],
  [re('DIN\\s+([A-Z][0-9]+)\\s+IN#\\(([0-9]+)\\)'), (c, n, m) => {
    n.op = 'DIN'; n.dst = readVar(c, m[1], 'B'); n.n = Number(m[2]);
    checkIo(c, n.n);
  }],
  [re(`TIMER\\s+T=(${NUM})`), (c, n, m) => { n.op = 'TIMER'; n.t = Number(m[1]); }],
  [re(`WAIT\\s+IN#\\(([0-9]+)\\)=(ON|OFF)(?:\\s+T=(${NUM}))?`), (c, n, m) => {
    n.op = 'WAIT'; n.n = Number(m[1]); n.on = m[2].toUpperCase() === 'ON';
    n.cond = { kind: 'in', n: n.n, on: n.on };
    n.t = m[3] === undefined ? null : readTime(c, m[3]);
    checkIo(c, n.n);
  }],
  [re('SET\\s+(P[0-9]+)\\s+(P[0-9]+)'), (c, n, m) => buildSetPos(c, n, m[1], m[2])],
  [re('(SET|ADD|SUB|AND|OR)\\s+(\\S+)\\s+(\\S+)'), (c, n, m) => buildArith(c, n, m[1].toUpperCase(), m[2], m[3])],
  [re('(INC|DEC)\\s+(\\S+)'), (c, n, m) => buildArith(c, n, m[1].toUpperCase(), m[2], undefined)],
  [re('JUMP\\s+\\*([A-Za-z0-9_]+)(?:\\s+IF\\s+(.+))?'), (c, n, m) => {
    n.op = 'JUMP'; n.label = m[1]; n.cond = m[2] === undefined ? null : readCond(c, m[2]);
  }],
  [re('CALL\\s+JOB:([A-Za-z0-9_-]+)(?:\\s+IF\\s+(.+))?'), (c, n, m) => {
    n.op = 'CALL'; n.job = m[1]; n.cond = m[2] === undefined ? null : readCond(c, m[2]);
  }],
  [re('(RET|PAUSE)(?:\\s+IF\\s+(.+))?'), (c, n, m) => {
    n.op = m[1].toUpperCase(); n.cond = m[2] === undefined ? null : readCond(c, m[2]);
  }],
  // IF / ELSEIF giữ đúng op kể cả khi điều kiện sai, để việc ghép ENDIF không sinh lỗi dây chuyền.
  [re('(IF|ELSEIF)\\s*\\((.*)\\)\\s*THEN'), (c, n, m) => { n.op = m[1].toUpperCase(); n.cond = readCond(c, m[2]); }],
  [re('ELSE'), (c, n) => { n.op = 'ELSE'; }],
  [re('ENDIF'), (c, n) => { n.op = 'ENDIF'; }],
];

/** Gợi ý cú pháp khi từ khoá đúng nhưng phần còn lại sai. */
const SYNTAX = Object.freeze({
  MOVJ: 'MOVJ P### [VJ=%] [PL=0…8]',
  MOVL: 'MOVL P### V=mm/s [PL=0…8] [UNTIL IN#(n)=ON|OFF]',
  MOVC: 'MOVC P### V=mm/s [PL=0…8]',
  SPEED: 'SPEED VJ=%',
  DOUT: 'DOUT OT#(n) ON|OFF',
  PULSE: 'PULSE OT#(n) T=s',
  DIN: 'DIN B### IN#(n)',
  TIMER: 'TIMER T=s',
  WAIT: 'WAIT IN#(n)=ON|OFF [T=s]',
  SET: 'SET biến hằng|biến  hoặc  SET P1## P###',
  ADD: 'ADD biến hằng|biến',
  SUB: 'SUB biến hằng|biến',
  INC: 'INC biến',
  DEC: 'DEC biến',
  AND: 'AND B### B###',
  OR: 'OR B### B###',
  JUMP: 'JUMP *NHÃN [IF điều_kiện]',
  CALL: 'CALL JOB:TÊN [IF điều_kiện]',
  RET: 'RET [IF điều_kiện]',
  PAUSE: 'PAUSE [IF điều_kiện]',
  IF: 'IF (điều_kiện) THEN',
  ELSEIF: 'ELSEIF (điều_kiện) THEN',
});

/** Ghép IF / ELSEIF / ELSE / ENDIF lồng nhau: `next` = nhánh kế, `end` = chỉ số ENDIF. */
function linkBlocks(nodes, report) {
  const open = [];
  nodes.forEach((node, i) => {
    if (node.op === 'IF') {
      open.push({ branches: [i], hasElse: false });
      return;
    }
    if (node.op !== 'ELSEIF' && node.op !== 'ELSE' && node.op !== 'ENDIF') return;
    const block = open[open.length - 1];
    if (!block) {
      report(node.line, `${node.op} không có IF tương ứng`);
      return;
    }
    if (node.op !== 'ENDIF' && block.hasElse) {
      report(node.line, `${node.op} đứng sau ELSE trong cùng một khối IF`);
      return;
    }
    nodes[block.branches[block.branches.length - 1]].next = i;
    if (node.op === 'ENDIF') {
      for (const b of block.branches) nodes[b].end = i;
      node.end = i;
      open.pop();
    } else {
      block.branches.push(i);
      if (node.op === 'ELSE') block.hasElse = true;
    }
  });
  for (const block of open) report(nodes[block.branches[0]].line, 'IF thiếu ENDIF');
}

/**
 * Nhóm các lệnh MOVC liên tiếp (chỉ chú thích / dòng trống được xen giữa) như pendant thật: lệnh đầu đi THẲNG tới
 * P0; đoạn P(k−1)→P(k) nằm trên đường tròn qua P(k−1), P(k), P(k+1), đoạn cuối dùng đường tròn của 3 điểm cuối.
 */
function linkArcs(nodes, report) {
  let run = [];
  const flush = () => {
    const len = run.length;
    if (len > 0 && len < MOVC_MIN_POINTS) {
      report(run[0].line, `MOVC cần ít nhất ${MOVC_MIN_POINTS} lệnh liên tiếp để xác định cung tròn (đang có ${len})`);
    } else {
      for (let k = 1; k < len; k++) {
        const a = k < len - 1 ? k - 1 : len - 3;
        run[k].from = run[k - 1].pos;
        run[k].arc = [run[a].pos, run[a + 1].pos, run[a + 2].pos];
      }
    }
    run = [];
  };
  for (const node of nodes) {
    if (node.op === 'MOVC') run.push(node);
    else if (!(node.op === 'COMMENT' || (node.op === 'NOP' && node.raw.trim() === ''))) flush();
  }
  flush();
}

/**
 * @typedef {{op:string, line:number, raw:string}} Node
 * @param {string[]} lines chương trình (mỗi phần tử một dòng INFORM)
 * @param {{positions?:Set<string>|Map<string,*>}} [opts] nếu có: kiểm P### phải tồn tại
 *   (điểm là đích của một lệnh SET P### trong chính chương trình cũng được coi là tồn tại)
 * @returns {{nodes:Node[], labels:Map<string,number>, errors:{line:number,message:string,structural?:boolean}[],
 *   warnings:{line:number,message:string}[]}} structural: lỗi phụ thuộc ngữ cảnh (nhãn, IF/ENDIF, nhóm MOVC,
 *   vị trí chưa có) — bản thân dòng đó viết đúng cú pháp
 */
export function parseProgram(lines, { positions = null } = {}) {
  const nodes = [];
  const labels = new Map();
  const errors = [];
  const warnings = [];
  const report = (line, message) => errors.push({ line, message });
  const structural = (line, message) => errors.push({ line, message, structural: true });
  const source = (Array.isArray(lines) ? lines : []).map((l) => (typeof l === 'string' ? l : ''));

  const setTargets = new Set();
  for (const raw of source) {
    const m = /^SET\s+(P[0-9]{3})\s+P/i.exec(raw.trim());
    if (m) setTargets.add(m[1].toUpperCase());
  }

  source.forEach((raw, line) => {
    const s = raw.trim();
    const node = { op: 'NOP', line, raw };
    nodes.push(node);                      // mỗi dòng đúng một nút ⇒ chỉ số nút = số dòng
    if (s === '') return;
    if (s.startsWith("'")) {
      node.op = 'COMMENT';
      return;
    }
    const label = /^\*([A-Za-z0-9_]+)$/.exec(s);
    if (label) {
      node.op = 'LABEL';
      node.name = label[1];
      if (labels.has(label[1])) report(line, `nhãn *${label[1]} bị khai báo lặp`);
      else labels.set(label[1], line);
      return;
    }
    const ctx = {
      positions, setTargets,
      err: (message) => report(line, message),
      ref: (message) => structural(line, message),
      warn: (message) => warnings.push({ line, message }),
    };
    for (const [pattern, build] of RULES) {
      const m = pattern.exec(s);
      if (m) {
        build(ctx, node, m);
        return;
      }
    }
    const word = s.split(/[\s(]/)[0].toUpperCase();
    report(line, Object.hasOwn(SYNTAX, word) ? `sai cú pháp ${word}: ${SYNTAX[word]}` : `lệnh không hiểu: "${s}"`);
  });

  for (const n of nodes) {
    if (n.op === 'JUMP' && !labels.has(n.label)) structural(n.line, `nhãn *${n.label} không tồn tại`);
  }
  linkBlocks(nodes, structural);
  linkArcs(nodes, structural);
  errors.sort((a, b) => a.line - b.line);
  return { nodes, labels, errors, warnings };
}
