// Xuất / nạp ngược tệp job .JBI theo cấu trúc của YRC1000micro (bố cục MÔ PHỎNG theo tài liệu Yaskawa, chỉ hỗ trợ
// toạ độ Descartes trong Base Frame, tool hướng xuống). Hàm thuần: không DOM, không đồng hồ hệ thống.
//
//   /JOB · //NAME · //POS · ///NPOS n,0,0,0,0,0 · ///TOOL · ///POSTYPE BASE · ///RECTAN · ///RCONF
//   C00000=X,Y,Z,Rx,Ry,Rz (mm, °) · //INST · ///DATE · ///ATTR · ///GROUP1 RB1 · NOP … END
//
// Trong tệp job, lệnh di chuyển trỏ tới vị trí cục bộ C##### chứ không phải P###. Để nạp ngược giữ đúng tên điểm,
// ngay sau NOP có các dòng chú thích INFORM hợp lệ  'PMAP C00000=P010. Tệp không có PMAP (từ nguồn khác) thì vị trí
// được cấp tên trong dải điểm người dùng (P100 trở đi).

const MOTION_REF = /^(\s*(?:MOVJ|MOVL|MOVC|MOVS)\s+)(P[0-9]{3}|C[0-9]{5})\b/i;
const PMAP = /^'PMAP (C[0-9]{5})=(P[0-9]{3})$/;
const JOB_NAME = /^[A-Za-z0-9_-]{1,32}$/;
const TOOL_DOWN_RX = 180;     // ° — tool hướng xuống trong hệ Descartes của YRC
const ANGLE_TOL = 0.001;      // ° — dung sai khi kiểm Rx/Ry lúc nạp
const FIRST_USER_P = 100;     // tên đầu tiên cấp cho vị trí không có PMAP

const cName = (i) => `C${String(i).padStart(5, '0')}`;
const pName = (i) => `P${String(i).padStart(3, '0')}`;

/** Số cố định chữ số thập phân, không sinh "-0.000". */
function fixed(v, digits) {
  const s = v.toFixed(digits);
  return /^-0\.0*$/.test(s) ? s.slice(1) : s;
}

/**
 * @param {{name:string, lines:string[], positions:Map<string,{x:number,y:number,z:number,rz:number}>, date?:string}} job
 *   lines = chuỗi INFORM gốc (không gồm NOP/END bao ngoài); positions: BF, mm / độ; date "YYYY/MM/DD HH:MM" (tuỳ chọn).
 * @returns {string} nội dung tệp (xuống dòng CRLF)
 * @throws {Error} tên job sai, hoặc lệnh trỏ tới vị trí không có / không hợp lệ
 */
export function exportJbi({ name, lines, positions, date = null }) {
  if (!JOB_NAME.test(name)) throw new Error(`Tên job không hợp lệ: "${name}" (1–32 ký tự A-Z, 0-9, _ -)`);
  const cOf = new Map();                       // P### → C#####
  const body = lines.map((raw, i) => raw.replace(MOTION_REF, (m, head, ref) => {
    const id = ref.toUpperCase();
    const p = positions.get(id);
    if (!p || ![p.x, p.y, p.z, p.rz].every(Number.isFinite)) throw new Error(`Dòng ${i}: không có toạ độ cho vị trí ${id}`);
    if (!cOf.has(id)) cOf.set(id, cName(cOf.size));
    return `${head}${cOf.get(id)}`;
  }));

  const out = ['/JOB', `//NAME ${name}`, '//POS', `///NPOS ${cOf.size},0,0,0,0,0`];
  if (cOf.size) {
    out.push('///TOOL 0', '///POSTYPE BASE', '///RECTAN', '///RCONF 0,0,0,0,0,0,0,0');
    for (const [id, c] of cOf) {
      const p = positions.get(id);
      out.push(`${c}=${[fixed(p.x, 3), fixed(p.y, 3), fixed(p.z, 3), fixed(TOOL_DOWN_RX, 4), fixed(0, 4), fixed(p.rz, 4)].join(',')}`);
    }
  }
  out.push('//INST');
  if (date) out.push(`///DATE ${date}`);
  out.push('///ATTR SC,RW', '///GROUP1 RB1', 'NOP');
  for (const [id, c] of cOf) out.push(`'PMAP ${c}=${id}`);
  out.push(...body, 'END');
  return `${out.join('\r\n')}\r\n`;
}

/** Đọc phần đầu + //POS. Trả {name, cpos: Map(C → {x,y,z,rz,line}), inst: [{text,line}]}. */
function splitSections(text, err) {
  const rows = String(text).replace(/^﻿/, '').split(/\r?\n/);
  while (rows.length && rows[rows.length - 1].trim() === '') rows.pop();
  const cpos = new Map();
  const inst = [];
  let name = '';
  let section = '';
  let npos = null;
  if ((rows[0] || '').trim() !== '/JOB') err(0, 'thiếu dòng đầu /JOB');
  rows.forEach((raw, line) => {
    const s = raw.trim();
    if (line === 0) return;
    if (section === 'INST') {
      if (!s.startsWith('///')) inst.push({ text: raw, line });
      return;
    }
    let m;
    if ((m = /^\/\/NAME\s+(.+)$/.exec(s))) name = m[1].trim();
    else if (s === '//POS') section = 'POS';
    else if (s === '//INST') section = 'INST';
    else if ((m = /^\/\/\/NPOS\s+([0-9]+)/.exec(s))) npos = { n: Number(m[1]), line };
    else if (/^\/\/\/PULSE\b/.test(s) || /^\/\/\/POSTYPE\s+PULSE\b/.test(s)) err(line, 'chỉ hỗ trợ vị trí Descartes (không hỗ trợ PULSE)');
    else if ((m = /^\/\/\/POSTYPE\s+(\S+)/.exec(s))) {
      if (m[1] !== 'BASE' && m[1] !== 'ROBOT') err(line, `POSTYPE ${m[1]} không hỗ trợ (cần BASE hoặc ROBOT)`);
    } else if (section === 'POS' && (m = /^(C[0-9]{5})=(.*)$/.exec(s))) {
      const v = m[2].split(',').map((t) => (t.trim() === '' ? NaN : Number(t)));
      if (v.length !== 6 || !v.every(Number.isFinite)) err(line, `${m[1]} cần đúng 6 số X,Y,Z,Rx,Ry,Rz`);
      else if (cpos.has(m[1])) err(line, `${m[1]} khai báo lặp`);
      else {
        if (Math.abs(Math.abs(v[3]) - TOOL_DOWN_RX) > ANGLE_TOL || Math.abs(v[4]) > ANGLE_TOL) {
          err(line, `${m[1]}: tool không hướng xuống (cần Rx = ±180, Ry = 0)`);
        }
        cpos.set(m[1], { x: v[0], y: v[1], z: v[2], rz: v[5], line });
      }
    } else if (s !== '' && !s.startsWith('///')) err(line, `dòng không hiểu: "${s}"`);
  });
  if (!name) err(0, 'thiếu //NAME');
  if (section !== 'INST') err(rows.length - 1, 'thiếu phần //INST');
  if (npos && npos.n !== cpos.size) err(npos.line, `NPOS = ${npos.n} nhưng có ${cpos.size} vị trí`);
  return { name, cpos, inst };
}

/**
 * Nạp tệp .JBI. KHÔNG ném ngoại lệ: lỗi gom vào `errors` (line = chỉ số dòng trong tệp, từ 0).
 * @returns {{ok:boolean, name:string, lines:string[],
 *   positions:Map<string,{id:string,x:number,y:number,z:number,rz:number}>, errors:{line:number,message:string}[]}}
 */
export function importJbi(text) {
  const errors = [];
  const err = (line, message) => errors.push({ line, message });
  const { name, cpos, inst } = splitSections(text, err);

  if (inst.length && inst[0].text.trim() !== 'NOP') err(inst[0].line, 'phần lệnh phải bắt đầu bằng NOP');
  const last = inst[inst.length - 1];
  if (!last || inst.length < 2 || last.text.trim() !== 'END') err(last ? last.line : 0, 'phần lệnh phải kết thúc bằng END');
  const body = inst.slice(1, -1);

  const pOf = new Map();                       // C##### → P###
  const used = new Set();
  let k = 0;
  for (; k < body.length; k++) {               // khối PMAP nằm liền sau NOP
    const m = PMAP.exec(body[k].text);
    if (!m) break;
    if (used.has(m[2])) err(body[k].line, `PMAP: ${m[2]} được gán cho 2 vị trí`);
    pOf.set(m[1], m[2]);
    used.add(m[2]);
  }
  let next = FIRST_USER_P;
  for (const c of cpos.keys()) {
    if (pOf.has(c)) continue;
    while (used.has(pName(next))) next++;
    pOf.set(c, pName(next));
    used.add(pName(next));
  }

  const positions = new Map();
  for (const [c, v] of cpos) {
    const id = pOf.get(c);
    positions.set(id, { id, x: v.x, y: v.y, z: v.z, rz: v.rz });
  }
  const lines = body.slice(k).map(({ text: raw, line }) => raw.replace(MOTION_REF, (m, head, ref) => {
    const id = ref.toUpperCase();
    if (id[0] === 'P') return m;               // job dùng thẳng biến vị trí P###: giữ nguyên
    if (!cpos.has(id)) {
      err(line, `lệnh trỏ tới ${id} không có trong //POS`);
      return m;
    }
    return `${head}${pOf.get(id)}`;
  }));

  errors.sort((a, b) => a.line - b.line);
  return { ok: errors.length === 0, name, lines, positions, errors };
}
