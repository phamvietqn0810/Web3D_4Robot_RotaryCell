// Màn VARIABLE → Position Variable: danh sách P### (nhà máy chỉ đọc / người dùng), chọn ô P1xx,
// MODIFY + ENTER, CLEAR DATA + ENTER, giữ FWD để đi tới điểm. Chỉ gọi API của PointEditor / Teaching.
import { MODE } from '../../control/teach/pendantModel.js';
import { isUserPointId } from '../../control/teach/pointCheck.js';
import { el, setText, setOn, setAttr } from '../dom.js';
import { bindHold } from './holdButton.js';
import { button, textInput } from './widgets.js';

const f3 = (v) => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3);

export class VariableScreen {
  /**
   * @param {HTMLElement} v vùng màn hình
   * @param {import('../../control/teach/pendantModel.js').PendantModel} model
   * @param {() => void} refresh
   */
  constructor(v, model, refresh) {
    this.model = model;
    this.refresh = refresh;
    this._listKey = '';
    this.rows = new Map();

    el('div', 'pd-viewtitle', 'POSITION VARIABLE (P###) — P001–P099 nhà máy (chỉ đọc) · P100–P199 người dùng', v);
    const head = el('div', 'pd-prow pd-phead', '', v);
    for (const t of ['P###', 'Tên', 'X', 'Y', 'Z', 'Rz']) el('span', '', t, head);
    this.list = el('div', 'pd-list pd-vars mono', '', v);
    this.list.addEventListener('click', (e) => {
      const row = e.target.closest('.pd-prow');
      if (row) this._do(() => this.editor.select(row.dataset.point));
    });

    const pick = el('div', 'pd-row', '', v);
    el('span', 'pd-buflabel', 'Chọn P###', pick);
    this.input = textInput('pd-input pd-pinput mono', pick, 'VD 105');
    this.input.maxLength = 4;
    const choose = () => this._do(() => this.editor.select(this.input.value));
    button('pd-key pd-pick', 'Chọn', pick).addEventListener('click', choose);
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') choose(); });
    button('pd-key pd-nextfree', 'Ô P1xx trống kế tiếp', pick).addEventListener('click',
      () => this._do(() => this.editor.selectNextFree()));

    this.selected = el('div', 'pd-viewnote pd-selected mono', '', v);
    const keys = el('div', 'pd-row pd-editkeys', '', v);
    this.modifyBtn = button('pd-key pd-pmodify', 'MODIFY', keys, 'Ghi vị trí hiện tại vào điểm đang chọn (+ ENTER)');
    this.modifyBtn.addEventListener('click', () => this._do(() => this.editor.press('MODIFY')));
    this.clearBtn = button('pd-key pd-pclear', 'CLEAR DATA', keys, 'Xoá dữ liệu điểm đang chọn (+ ENTER)');
    this.clearBtn.addEventListener('click', () => this._do(() => this.editor.press('CLEAR')));
    this.enterBtn = button('pd-key pd-enter pd-penter', 'ENTER', keys);
    this.enterBtn.addEventListener('click', () => this._do(() => this.teaching.enter()));
    this.fwdBtn = button('pd-key pd-varfwd', '▶ FWD · giữ để đi tới', keys, 'MOVJ tới điểm đang chọn ở tốc độ tay; buông là dừng');
    this.stopHold = bindHold(this.fwdBtn,
      () => this._do(() => this.editor.startFwd()),
      () => this._do(() => this.editor.stopFwd()));
  }

  get teaching() {
    return this.model.teaching;
  }

  get editor() {
    return this.model.teaching.points;
  }

  _do(fn) {
    const r = fn();
    this.refresh();
    return r;
  }

  _buildRows(y) {
    this.list.replaceChildren();
    this.rows = new Map();
    for (const p of y.positions.values()) {
      const user = isUserPointId(p.id);
      const row = el('div', `pd-prow ${user ? 'user' : 'factory'}`, '', this.list);
      row.dataset.point = p.id;
      row.title = `${p.id} · ${p.name} — ${user ? 'điểm người dùng (sửa được)' : 'điểm nhà máy (chỉ đọc)'}`;
      el('span', '', p.id, row);
      const name = el('span', 'pd-pname', '', row);
      el('span', 'pd-ptag', user ? 'DẠY' : 'NHÀ MÁY', name);
      el('span', '', ` ${p.name}`, name);
      for (const t of [p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1), p.rz.toFixed(1)]) el('span', '', t, row);
      this.rows.set(p.id, row);
    }
  }

  update() {
    const y = this.model.yrc;
    const key = `${y.id}:${y.posVersion}`;
    if (key !== this._listKey) {
      this._listKey = key;
      this._buildRows(y);
    }
    const info = this.editor.info();
    for (const [id, row] of this.rows) setOn(row, 'sel', id === info.id);
    const kind = info.user ? 'NGƯỜI DÙNG' : 'NHÀ MÁY (chỉ đọc)';
    const p = info.point;
    setText(this.selected, p
      ? `${info.id} · ${kind} · X ${f3(p.x)}  Y ${f3(p.y)}  Z ${f3(p.z)}  Rz ${f3(p.rz)}`
      : `${info.id} · ${kind} · — trống —`);
    setAttr(this.selected, 'data-kind', info.user ? 'user' : 'factory');

    const teach = this.model.mode === MODE.TEACH;
    const pending = this.teaching.pending;
    for (const b of [this.modifyBtn, this.clearBtn]) setOn(b, 'locked', !teach || !info.user);
    setOn(this.modifyBtn, 'armed', !!pending && pending.key === 'MODIFY');
    setOn(this.clearBtn, 'armed', !!pending && pending.key === 'CLEAR');
    setOn(this.enterBtn, 'armed', !!pending);
    setOn(this.fwdBtn, 'locked', !teach || !p);
  }
}
