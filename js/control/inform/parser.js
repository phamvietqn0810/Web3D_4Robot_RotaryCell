// Bộ phân tích INFORM (YRC1000micro) — mỗi chuỗi một dòng lệnh → nút AST. KHÔNG bao giờ ném ngoại lệ:
// lỗi được gom vào `errors` kèm số dòng (0-based, trùng chỉ số trong mảng chương trình).
//
// Lệnh hỗ trợ: NOP · MOVJ P### VJ=% · MOVL P### V=mm/s · DOUT OT#(n) ON|OFF · TIMER T=s · WAIT IN#(n)=ON|OFF ·
//   JUMP *LBL [IF IN#(n)=ON|OFF] · CALL JOB:NAME · 'chú thích · END · *NHÃN
export const IO_INDEX_MAX = 8;       // IN#/OT# hợp lệ: 1…8 (1–3 theo §6.2; R4 dùng thêm IN#(4) chọn ô thùng)
export const VJ_RANGE = [0.01, 100]; // % tốc độ khớp
export const V_RANGE = [0.1, 2000];  // mm/s

const NUM = '[0-9]+(?:\\.[0-9]+)?';
const RE = {
  label: /^\*([A-Za-z0-9_]+)$/,
  nop: /^NOP$/i,
  end: /^END$/i,
  movj: new RegExp(`^MOVJ\\s+(P[0-9]+)\\s+VJ=(${NUM})$`, 'i'),
  movl: new RegExp(`^MOVL\\s+(P[0-9]+)\\s+V=(${NUM})$`, 'i'),
  dout: /^DOUT\s+OT#\(([0-9]+)\)\s+(ON|OFF)$/i,
  timer: new RegExp(`^TIMER\\s+T=(${NUM})$`, 'i'),
  wait: /^WAIT\s+IN#\(([0-9]+)\)=(ON|OFF)$/i,
  jump: /^JUMP\s+\*([A-Za-z0-9_]+)(?:\s+IF\s+IN#\(([0-9]+)\)=(ON|OFF))?$/i,
  call: /^CALL\s+JOB:([A-Za-z0-9_]+)$/i,
};

/**
 * @typedef {{op:string, line:number, raw:string}} Node
 * @param {string[]} lines chương trình (mỗi phần tử một dòng INFORM)
 * @param {{positions?:Set<string>|Map<string,*>}} [opts] nếu có: kiểm P### phải tồn tại
 * @returns {{nodes:Node[], labels:Map<string,number>, errors:{line:number,message:string}[]}}
 */
export function parseProgram(lines, { positions = null } = {}) {
  const nodes = [];
  const labels = new Map();
  const errors = [];
  const err = (line, message) => errors.push({ line, message });
  const checkIo = (line, n) => {
    if (!Number.isInteger(n) || n < 1 || n > IO_INDEX_MAX) { err(line, `chỉ số I/O ${n} ngoài [1, ${IO_INDEX_MAX}]`); return false; }
    return true;
  };

  (Array.isArray(lines) ? lines : []).forEach((rawLine, line) => {
    const raw = typeof rawLine === 'string' ? rawLine : '';
    const s = raw.trim();
    let m;
    const node = { op: 'NOP', line, raw };
    if (s === '' || RE.nop.test(s)) {
      nodes.push(node);
    } else if (s.startsWith("'")) {
      node.op = 'COMMENT';
      nodes.push(node);
    } else if ((m = RE.label.exec(s))) {
      node.op = 'LABEL';
      node.name = m[1];
      if (labels.has(m[1])) err(line, `nhãn *${m[1]} bị khai báo lặp`);
      else labels.set(m[1], line);
      nodes.push(node);
    } else if (RE.end.test(s)) {
      node.op = 'END';
      nodes.push(node);
    } else if ((m = RE.movj.exec(s))) {
      node.op = 'MOVJ'; node.pos = m[1].toUpperCase(); node.vj = Number(m[2]);
      if (node.vj < VJ_RANGE[0] || node.vj > VJ_RANGE[1]) err(line, `VJ=${node.vj} ngoài [${VJ_RANGE[0]}, ${VJ_RANGE[1]}]`);
      if (!/^P[0-9]{3}$/.test(node.pos)) err(line, `tên vị trí ${node.pos} sai (cần P###)`);
      else if (positions && !positions.has(node.pos)) err(line, `vị trí ${node.pos} không tồn tại`);
      nodes.push(node);
    } else if ((m = RE.movl.exec(s))) {
      node.op = 'MOVL'; node.pos = m[1].toUpperCase(); node.v = Number(m[2]);
      if (node.v < V_RANGE[0] || node.v > V_RANGE[1]) err(line, `V=${node.v} ngoài [${V_RANGE[0]}, ${V_RANGE[1]}]`);
      if (!/^P[0-9]{3}$/.test(node.pos)) err(line, `tên vị trí ${node.pos} sai (cần P###)`);
      else if (positions && !positions.has(node.pos)) err(line, `vị trí ${node.pos} không tồn tại`);
      nodes.push(node);
    } else if ((m = RE.dout.exec(s))) {
      node.op = 'DOUT'; node.n = Number(m[1]); node.on = m[2].toUpperCase() === 'ON';
      checkIo(line, node.n);
      nodes.push(node);
    } else if ((m = RE.timer.exec(s))) {
      node.op = 'TIMER'; node.t = Number(m[1]);
      nodes.push(node);
    } else if ((m = RE.wait.exec(s))) {
      node.op = 'WAIT'; node.n = Number(m[1]); node.on = m[2].toUpperCase() === 'ON';
      checkIo(line, node.n);
      nodes.push(node);
    } else if ((m = RE.jump.exec(s))) {
      node.op = 'JUMP'; node.label = m[1]; node.cond = null;
      if (m[2] !== undefined) {
        node.cond = { n: Number(m[2]), on: m[3].toUpperCase() === 'ON' };
        checkIo(line, node.cond.n);
      }
      nodes.push(node);
    } else if ((m = RE.call.exec(s))) {
      node.op = 'CALL'; node.job = m[1];
      nodes.push(node);
    } else {
      err(line, `lệnh không hiểu: "${s}"`);
      nodes.push(node);   // giữ chỉ số dòng khớp mảng gốc (NOP)
    }
  });

  // Nhãn của JUMP phải tồn tại.
  for (const n of nodes) {
    if (n.op === 'JUMP' && !labels.has(n.label)) err(n.line, `nhãn *${n.label} không tồn tại`);
  }
  errors.sort((a, b) => a.line - b.line);
  return { nodes, labels, errors };
}
