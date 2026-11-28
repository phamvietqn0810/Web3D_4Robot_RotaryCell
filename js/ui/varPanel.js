// Khung vùng biến B / I / D trên tab INFORM (chỉ ĐỌC model): 100 ô dựng một lần, chỉ ghi lại khi giá trị đổi.
// Kèm cờ $TIMEOUT (WAIT … T=), tốc độ SPEED VJ= đang áp dụng và độ sâu CALL.
import { INFORM } from '../config.js';
import { VAR_TYPES, varName } from '../control/inform/variables.js';
import { el, setText, setOn } from './dom.js';

const TYPES = Object.keys(VAR_TYPES);

export class VarPanel {
  constructor(parent) {
    this.type = 'B';
    this._vars = null;       // vùng biến đang hiển thị
    this._shown = '';        // "loại:version" đã vẽ

    el('h3', 'sec-title', 'Biến B / I / D (000–099)', parent);
    const bar = el('div', 'var-bar', '', parent);
    const seg = el('div', 'seg var-seg', '', bar);
    this.buttons = TYPES.map((type) => {
      const b = el('button', 'seg-btn', type, seg);
      b.type = 'button';
      b.title = `Biến ${type}: ${VAR_TYPES[type].min} … ${VAR_TYPES[type].max}`;
      b.addEventListener('click', () => this.show(type));
      return b;
    });
    this.info = el('span', 'mono dim var-info', '', bar);

    this.grid = el('div', 'var-grid', '', parent);
    this.cells = [];
    for (let i = 0; i < INFORM.VAR_COUNT; i++) {
      const cell = el('div', 'var-cell mono', '', this.grid);
      const name = el('span', 'var-name', '', cell);
      const value = el('span', 'var-value', '0', cell);
      this.cells.push({ cell, name, value });
    }
    this.show('B');
  }

  show(type) {
    this.type = type;
    this.buttons.forEach((b, i) => setOn(b, 'active', TYPES[i] === type));
    this.cells.forEach((c, i) => setText(c.name, varName(type, i)));
    this._shown = '';
    if (this._vars) this._paint();
  }

  /** @param {import('../control/yrc.js').YRC} yrc */
  update(yrc) {
    if (yrc.vars !== this._vars) {
      this._vars = yrc.vars;
      this._shown = '';
    }
    this._paint();
    const it = yrc.interp;
    setText(this.info, `$TIMEOUT=${it.timeoutFlag ? 'ON' : 'OFF'} · SPEED VJ=${it.speedVJ.toFixed(1)} · CALL ${it.callDepth}`);
  }

  _paint() {
    const key = `${this.type}:${this._vars.version}`;
    if (key === this._shown) return;
    this._shown = key;
    this.cells.forEach((c, i) => {
      const v = this._vars.get(this.type, i);
      setText(c.value, String(v));
      setOn(c.cell, 'set', v !== 0);
    });
  }
}
