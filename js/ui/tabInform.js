// Tab 3 — Trình giám sát chương trình INFORM: mã nguồn job của robot được chọn (đúng chuỗi gốc, số dòng 0000…),
// tô sáng dòng đang chạy theo interpreter.currentLine, trạng thái IN#/OT#, vùng biến B/I/D, bảng vị trí P### và log lệnh.
// Chỉ ĐỌC YRC; lắng nghe sự kiện 'exec' của bộ thông dịch CHỈ khi tab đang hiện (không rò rỉ listener).
import { ROBOT_IDS, ROBOTS } from '../config.js';
import { el, setText, setOn, fmtSim } from './dom.js';
import { VarPanel } from './varPanel.js';

const LOG_ROWS = 12;
const LOGGED = new Set(['MOVJ', 'MOVL', 'MOVC', 'DOUT', 'PULSE', 'DIN', 'TIMER', 'WAIT', 'PAUSE', 'JUMP', 'CALL', 'RET',
  'IF', 'SPEED', 'SET', 'SETP', 'ADD', 'SUB', 'INC', 'DEC', 'AND', 'OR']);
const IO_N = 8;
const IN_HINT = ['cho phép chạy chu trình', 'có việc (WORK)', 'NG (R1) / bit0 ô thùng (R4)', 'bit1 ô thùng (R4)'];
const OUT_HINT = ['hút / kẹp', 'vít / laser (R3)', 'DONE — báo xong trạm → PLC'];

const pad4 = (n) => String(n).padStart(4, '0');

export class TabInform {
  /**
   * @param {HTMLElement} root nội dung tab
   * @param {import('../control/sim.js').Sim} sim
   */
  constructor(root, sim) {
    this.sim = sim;
    this.id = 'R1';
    this.visible = false;
    this._off = null;
    this._curLine = -2;
    this._logVer = 0;
    this._logShown = -1;
    this._log = [];

    const sel = el('div', 'seg', '', root);
    this.robotBtns = ROBOT_IDS.map((id) => {
      const b = el('button', 'seg-btn', id, sel);
      b.type = 'button';
      b.title = `${ROBOTS[id].name} — job ${id}`;
      b.addEventListener('click', () => this.select(id));
      return b;
    });

    const st = el('div', 'inf-status card', '', root);
    this.jobText = el('span', 'mono', '', st);
    this.statusChip = el('span', 'chip inf-chip', 'IDLE', st);
    this.lineText = el('span', 'mono dim', '', st);
    this.ioIn = this._ioRow(root, 'IN#', IN_HINT);
    this.ioOut = this._ioRow(root, 'OT#', OUT_HINT);

    el('h3', 'sec-title', 'Chương trình INFORM', root);
    this.code = el('div', 'code', '', root);
    el('h3', 'sec-title', 'Log lệnh đã thực thi', root);
    this.logBox = el('div', 'inf-log', '', root);
    this.logRows = [];
    for (let i = 0; i < LOG_ROWS; i++) this.logRows.push(el('div', 'inf-log-row mono', '', this.logBox));
    this.varPanel = new VarPanel(root);
    el('h3', 'sec-title', 'Bảng vị trí P### (Base Frame)', root);
    this.posBox = el('div', 'pos-table', '', root);

    this.select('R1');
  }

  get yrc() {
    return this.sim.yrcs[this.id];
  }

  _ioRow(root, label, hints) {
    const row = el('div', 'io-row', '', root);
    el('span', 'dim io-label', label, row);
    const leds = [];
    for (let n = 1; n <= IO_N; n++) {
      const c = el('span', 'io-cell', String(n), row);
      c.title = `${label}(${n})${hints[n - 1] ? `: ${hints[n - 1]}` : ''}`;
      leds.push(c);
    }
    return leds;
  }

  /** Chọn robot: dựng lại mã nguồn + bảng P### (một lần), đổi nguồn log. */
  select(id) {
    this._unsubscribe();
    this.id = id;
    this.robotBtns.forEach((b, i) => setOn(b, 'active', ROBOT_IDS[i] === id));
    this._buildCode();
    this._buildPositions();
    this._log = [];
    this._logVer++;
    if (this.visible) this._subscribe();
  }

  /** Dựng mã nguồn của job bộ thông dịch đang đứng trong đó (job chu trình, job được CALL, job TEST / PLAY). */
  _buildCode() {
    const nodes = this.yrc.activeNodes();
    this._nodes = nodes;
    this.opByLine = new Map(nodes.map((n) => [n.line, n]));
    this.code.replaceChildren();
    this.lines = nodes.map((node, i) => {
      const row = el('div', 'code-line', '', this.code);
      el('span', 'ln', pad4(i), row);
      const tx = el('span', `tx op-${node.op.toLowerCase()}`, node.raw, row);
      tx.title = node.raw;
      return row;
    });
    this._curLine = -2;
  }

  /** Dựng bảng P### (khi đổi robot, hoặc khi SET P### P### thêm / đổi điểm người dùng). */
  _buildPositions() {
    const y = this.yrc;
    this._posVer = y.posVersion;
    this.posBox.replaceChildren();
    this.posRows = new Map();
    this._curPos = null;
    const head = el('div', 'pos-row pos-head', '', this.posBox);
    ['P###', 'Tên', 'X', 'Y', 'Z', 'Rz'].forEach((t) => el('span', '', t, head));
    for (const p of y.positions.values()) {
      const r = el('div', 'pos-row mono', '', this.posBox);
      [p.id, p.name, p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1), p.rz.toFixed(1)].forEach((t) => el('span', '', t, r));
      this.posRows.set(p.id, r);
    }
  }

  _subscribe() {
    const t = this.sim;
    const handler = ({ line, node }) => {
      if (!LOGGED.has(node.op)) return;
      this._log.push({ t: t.time, line, raw: node.raw });
      if (this._log.length > LOG_ROWS) this._log.shift();
      this._logVer++;
    };
    this._interp = this.yrc.interp;
    this._off = this._interp.events.on('exec', handler);
  }

  _unsubscribe() {
    if (this._off) this._off();
    this._off = null;
  }

  onShow() {
    this.visible = true;
    this._subscribe();
  }

  onHide() {
    this.visible = false;
    this._unsubscribe();
  }

  update() {
    const y = this.yrc;
    if (this.visible && this._interp !== y.interp) {       // TEST / PLAY / triển khai đổi bộ thông dịch
      this._unsubscribe();
      this._subscribe();
    }
    if (this._nodes !== y.activeNodes()) this._buildCode();
    const cur = y.currentLine;
    setText(this.jobText, `JOB:${y.interp.currentJob || '—'}`);
    setText(this.statusChip, y.status);
    setOn(this.statusChip, 'good', y.status === 'RUNNING' || y.status === 'TIMER');
    setOn(this.statusChip, 'warn', y.status === 'WAITING' || y.status === 'HOLD' || y.status === 'PAUSED');
    setOn(this.statusChip, 'bad', y.status === 'ERROR');
    const node = this.opByLine.get(cur);
    let note = node && y.status === 'WAITING' ? ` · chờ: ${node.raw}` : '';
    if (y.status === 'ERROR' && y.interp.errorCode) note = ` · ${y.interp.errorCode}`;
    setText(this.lineText, cur >= 0 ? `dòng ${pad4(cur)}${note}` : '');
    const tip = y.status === 'ERROR' ? y.fault || y.interp.error || '' : '';
    if (this.lineText.title !== tip) this.lineText.title = tip;
    this.varPanel.update(y);
    if (y.posVersion !== this._posVer) {
      this._buildPositions();
      this._curLine = -2;                  // tô lại dòng và điểm hiện hành trên bảng vừa dựng
    }

    for (let n = 1; n <= IO_N; n++) {
      setOn(this.ioIn[n - 1], 'on', y.in[n]);
      setOn(this.ioOut[n - 1], 'on', y.out[n]);
    }

    if (cur !== this._curLine) {
      if (this.lines[this._curLine]) setOn(this.lines[this._curLine], 'cur', false);
      const row = this.lines[cur];
      if (row) {
        setOn(row, 'cur', true);
        const c = this.code;
        if (row.offsetTop < c.scrollTop + 6 || row.offsetTop + row.offsetHeight > c.scrollTop + c.clientHeight - 6) {
          c.scrollTop = Math.max(0, row.offsetTop - c.clientHeight / 2);
        }
      }
      this._curLine = cur;
      const pos = node && node.pos ? node.pos : null;
      if (this._curPos !== pos) {
        if (this._curPos) setOn(this.posRows.get(this._curPos), 'cur', false);
        if (pos) setOn(this.posRows.get(pos), 'cur', true);
        this._curPos = pos;
      }
    }

    if (this._logShown !== this._logVer) {
      this._logShown = this._logVer;
      const n = this._log.length;
      for (let i = 0; i < LOG_ROWS; i++) {
        const e = this._log[n - 1 - i];     // mới nhất ở trên cùng
        setText(this.logRows[i], e ? `${fmtSim(e.t)}  ${pad4(e.line)}  ${e.raw}` : '');
      }
    }
  }
}
