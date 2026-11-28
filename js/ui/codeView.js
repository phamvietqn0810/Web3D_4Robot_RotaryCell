// Khung hiển thị mã: số dòng + tô màu TỐI GIẢN 4 loại token (chú thích, chuỗi, số, từ khoá).
// Mỗi dòng tách bằng MỘT biểu thức chính quy; không phân tích cú pháp, không tô theo ngữ cảnh (giữ < 120 dòng).
import { el } from './dom.js';

export const JS_KEYWORDS = Object.freeze(['import', 'export', 'from', 'default', 'const', 'let', 'var', 'function',
  'return', 'class', 'extends', 'constructor', 'super', 'this', 'new', 'if', 'else', 'for', 'of', 'in', 'while',
  'switch', 'case', 'break', 'continue', 'throw', 'try', 'catch', 'finally', 'async', 'await', 'get', 'set',
  'static', 'typeof', 'instanceof', 'null', 'undefined', 'true', 'false']);

export const INFORM_KEYWORDS = Object.freeze(['NOP', 'MOVJ', 'MOVL', 'MOVC', 'MOVS', 'DOUT', 'PULSE', 'DIN', 'TIMER',
  'WAIT', 'JUMP', 'CALL', 'RET', 'END', 'PAUSE', 'IF', 'THEN', 'ELSE', 'ELSEIF', 'ENDIF', 'SET', 'ADD', 'SUB', 'INC',
  'DEC', 'AND', 'OR', 'SPEED', 'UNTIL', 'ON', 'OFF', 'JOB', 'VJ', 'V', 'T', 'PL', 'IN', 'OT']);

const NUMBER = '\\b\\d+(?:\\.\\d+)?\\b';
const TYPES = ['com', 'str', 'num', 'kw'];             // thứ tự trùng 4 nhóm bắt của biểu thức

function rule(comment, string, words) {
  return new RegExp(`(${comment})|(${string})|(${NUMBER})|\\b(${words.join('|')})\\b`, 'g');
}

const RULES = {
  // JS: // …, /* … */ trên một dòng, và các dòng của khối JSDoc (bắt đầu bằng /* hoặc *).
  js: rule('\\/\\/.*|^\\s*(?:\\/\\*|\\*(?=\\s|\\/|$)).*|\\/\\*.*?\\*\\/',
    '\'(?:\\\\.|[^\'\\\\])*\'|"(?:\\\\.|[^"\\\\])*"|`(?:\\\\.|[^`\\\\])*`', JS_KEYWORDS),
  // INFORM: dòng mở đầu bằng dấu nháy đơn là chú thích.
  inform: rule("^\\s*'.*", '"[^"]*"', INFORM_KEYWORDS),
};

/** @returns {{type:string,text:string}[]} type ∈ '' | com | str | num | kw; ghép text lại = dòng gốc */
export function tokenize(line, lang) {
  const re = RULES[lang];
  const out = [];
  let last = 0;
  for (const m of re ? line.matchAll(re) : []) {
    if (m.index > last) out.push({ type: '', text: line.slice(last, m.index) });
    out.push({ type: TYPES[m.slice(1).findIndex((g) => g !== undefined)], text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ type: '', text: line.slice(last) });
  return out;
}

export class CodeView {
  constructor(parent) {
    this.root = el('div', 'src-code', '', parent);
    this.rows = [];
    this.current = -1;
  }

  /**
   * Dựng toàn bộ DOM một lần cho một tệp.
   * @param {string} text nội dung (xuống dòng \n)
   * @param {{lang?:string, firstLine?:number, actionFor?:(line:string)=>({id:string,tip:string}|null)}} [o]
   */
  show(text, { lang = 'js', firstLine = 1, actionFor = null } = {}) {
    const frag = document.createDocumentFragment();
    this.current = -1;
    this.rows = (text === null ? [] : text.split('\n')).map((line, i) => {
      const row = el('div', 'src-line', '', frag);
      el('span', 'src-ln', String(i + firstLine).padStart(4, '0'), row);
      const tx = el('span', 'src-tx', '', row);
      for (const t of tokenize(line, lang)) {
        if (t.type) el('span', `tk-${t.type}`, t.text, tx);
        else tx.append(t.text);
      }
      const action = actionFor ? actionFor(line) : null;
      if (action) {
        const b = el('button', 'src-xref', '↗', row);
        b.type = 'button';
        b.title = action.tip;
        b.dataset.xref = action.id;
        row.classList.add('xref');
      }
      return row;
    });
    this.root.replaceChildren(frag);
    this.root.classList.toggle('has-xref', actionFor !== null);
    this.root.scrollTop = 0;
    this.root.scrollLeft = 0;
  }

  /** Nội dung đang hiển thị (ghép lại từ DOM). */
  text() {
    return this.rows.map((r) => r.children[1].textContent).join('\n');
  }

  /** Đánh dấu và cuộn tới dòng i (chỉ số từ 0). */
  goTo(i) {
    if (this.rows[this.current]) this.rows[this.current].classList.remove('cur');
    const row = this.rows[i];
    this.current = row ? i : -1;
    if (!row) return;
    row.classList.add('cur');
    this.root.scrollTop = Math.max(0, row.offsetTop - this.root.clientHeight / 4);
    this.root.scrollLeft = 0;
  }
}
