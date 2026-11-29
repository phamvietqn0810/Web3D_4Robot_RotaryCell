// Màn JOB của Pendant: Select / Create job, danh sách dòng (cột địa chỉ + cột lệnh), dòng buffer, INFORM LIST,
// INSERT / MODIFY / DELETE + ENTER, xuất / nạp tệp. Chỉ gọi API của JobEditor / Teaching (không chứa logic soạn thảo).
// DOM danh sách chỉ dựng lại khi nội dung job, bảng điểm hoặc job đang xem đổi.
import { MODE } from '../../control/teach/pendantModel.js';
import { INFORM_LIST } from '../../control/teach/informList.js';
import { PLACEHOLDER } from '../../control/teach/jobSyntax.js';
import { EDIT_KEYS } from '../../control/teach/jobEditor.js';
import { el, setText, setOn, setAttr } from '../dom.js';
import { downloadText, filePicker } from '../files.js';
import { button, textInput, pad4 } from './widgets.js';

export class JobScreen {
  /**
   * @param {HTMLElement} v vùng màn hình
   * @param {import('../../control/teach/pendantModel.js').PendantModel} model
   * @param {() => void} refresh
   */
  constructor(v, model, refresh) {
    this.model = model;
    this.refresh = refresh;
    this._listKey = '';
    this._selectKey = '';
    this._cursorKey = '';
    this.rows = [];
    this.title = el('div', 'pd-viewtitle', '', v);
    this._buildToolbar(v);
    this._buildList(v);
    this._buildBuffer(v);
    this._buildFiles(v);
  }

  get teaching() {
    return this.model.teaching;
  }

  get editor() {
    return this.model.teaching.jobs;
  }

  _do(fn) {
    const r = fn();
    this.refresh();
    return r;
  }

  _buildToolbar(v) {
    const bar = el('div', 'pd-row pd-jobbar', '', v);
    this.select = el('select', 'pd-jobsel', '', bar);
    this.select.title = 'JOB → Select job';
    this.select.addEventListener('change', () => {
      this._do(() => this.editor.select(this.select.value));
      this.select.blur();                       // trả bàn phím về Pendant để phím trục chạy tiếp
    });
    this.newBtn = button('pd-key pd-jobnew', 'Tạo job', bar, 'JOB → Create new job');
    this.newBtn.addEventListener('click', () => this._showNew(this.newRow.hidden));
    this.copyBtn = button('pd-key pd-jobcopy', 'Sao chép', bar, 'Sao chép job đang xem thành job người dùng');
    this.copyBtn.addEventListener('click', () => this._do(() => this.editor.copy()));
    this.removeBtn = button('pd-key pd-jobremove', 'Xoá job', bar, 'Xoá job người dùng đang xem (ENTER xác nhận)');
    this.removeBtn.addEventListener('click', () => this._do(() => this.editor.requestRemove()));

    this.newRow = el('div', 'pd-row pd-newrow', '', v);
    this.newRow.hidden = true;
    this.newName = textInput('pd-input pd-newname', this.newRow, 'Tên job mới (A–Z, 0–9, _ -)');
    this.newName.maxLength = 32;
    const create = button('pd-key pd-create', 'Tạo', this.newRow);
    const cancel = button('pd-key pd-cancel', 'Huỷ', this.newRow);
    const submit = () => {
      if (this._do(() => this.editor.create(this.newName.value)).ok) this._showNew(false);
    };
    create.addEventListener('click', submit);
    cancel.addEventListener('click', () => this._showNew(false));
    this.newName.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  }

  _showNew(on) {
    this.newRow.hidden = !on;
    this.newName.value = '';
    if (on) this.newName.focus();
  }

  _buildList(v) {
    const wrap = el('div', 'pd-jobwrap', '', v);
    this.list = el('div', 'pd-list pd-job mono', '', wrap);
    this.list.addEventListener('click', (e) => {
      const row = e.target.closest('.pd-jobline');
      if (!row) return;
      // cột địa chỉ: chỉ dời con trỏ; cột lệnh: dời con trỏ và đưa lệnh lên buffer để sửa
      this._do(() => this.editor.setCursor(Number(row.dataset.line), { take: !e.target.classList.contains('pd-addr') }));
    });
    this.informBox = el('div', 'pd-inform', '', wrap);
    this.informBox.hidden = true;
    const groups = el('div', 'pd-informgroups', '', this.informBox);
    const items = el('div', 'pd-informitems mono', '', this.informBox);
    this.groupViews = INFORM_LIST.map(({ group, items: lines }) => {
      const tab = button('pd-key pd-informgroup', group, groups);
      const box = el('div', 'pd-informlist', '', items);
      box.dataset.group = group;
      for (const text of lines) {
        const b = button('pd-informitem', text, box);
        b.addEventListener('click', () => {
          this.showInform(false);
          this._do(() => this.editor.setBuffer(text));
        });
      }
      tab.addEventListener('click', () => this._showGroup(group));
      return { group, tab, box };
    });
    this._showGroup(INFORM_LIST[0].group);
    this.note = el('div', 'pd-viewnote pd-jobnote', '', v);
  }

  _showGroup(group) {
    for (const g of this.groupViews) {
      g.box.hidden = g.group !== group;
      setOn(g.tab, 'active', g.group === group);
    }
  }

  showInform(on) {
    this.informBox.hidden = !on;
    setOn(this.informBtn, 'active', on);
  }

  _buildBuffer(v) {
    const row = el('div', 'pd-row pd-bufrow', '', v);
    el('span', 'pd-buflabel', 'BUFFER', row);
    this.buffer = textInput('pd-input pd-buffer mono', row, 'Chọn trong INFORM LIST hoặc bấm vào một lệnh');
    this.buffer.title = `Sửa tham số tại đây. ${PLACEHOLDER} = ghi vị trí hiện tại vào ô P1xx trống kế tiếp khi INSERT.`;
    this.buffer.addEventListener('input', () => this._do(() => this.editor.setBuffer(this.buffer.value)));
    this.buffer.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && this.teaching.pending) this._do(() => this.teaching.enter());
    });

    const keys = el('div', 'pd-row pd-editkeys', '', v);
    this.informBtn = button('pd-key pd-informbtn', 'INFORM LIST', keys);
    this.informBtn.addEventListener('click', () => this.showInform(this.informBox.hidden));
    this.editBtns = EDIT_KEYS.map((key) => {
      const b = button(`pd-key pd-edit pd-${key.toLowerCase()}`, key, keys);
      b.dataset.key = key;
      b.addEventListener('click', () => this._do(() => this.editor.press(key)));
      return b;
    });
    this.enterBtn = button('pd-key pd-enter', 'ENTER', keys);
    this.enterBtn.addEventListener('click', () => this._do(() => this.teaching.enter()));
  }

  _buildFiles(v) {
    const row = el('div', 'pd-row pd-files', '', v);
    this.samplesBtn = button('pd-key pd-samples', 'Job mẫu Bài 1', row, 'Nạp job mẫu của robot đang gắn Pendant');
    this.samplesBtn.addEventListener('click', () => this._do(() => this.editor.loadSamples()));
    const error = (m) => this._do(() => this.teaching.refuse(m));
    this.jbiPicker = filePicker(row, '.jbi,.JBI', (t) => this._do(() => this.teaching.importJbi(t)), error);
    this.jsonPicker = filePicker(row, '.json', (t) => this._do(() => this.teaching.requestImportJson(t)), error);
    const add = (cls, text, tip, fn) => button(`pd-key ${cls}`, text, row, tip).addEventListener('click', fn);
    add('pd-jbiout', '⬇ .JBI', 'Tải job đang xem dạng .JBI', () => {
      const r = this._do(() => this.teaching.exportJbi());
      if (r.ok) downloadText(r.filename, r.text);
    });
    add('pd-jbiin', '⬆ .JBI', 'Nạp một tệp .JBI thành job người dùng (chỉ TEACH)', () => this.jbiPicker.click());
    add('pd-jsonout', '⬇ JSON', 'Tải toàn bộ dữ liệu dạy (điểm, job, User Frame)', () => {
      const r = this.teaching.exportJson();
      downloadText(r.filename, r.text);
    });
    add('pd-jsonin', '⬆ JSON', 'Thay toàn bộ dữ liệu dạy bằng tệp JSON (chỉ TEACH, cần ENTER)', () => this.jsonPicker.click());
  }

  _updateSelect() {
    const jobs = this.editor.list();
    const key = `${this.model.robotId}|${jobs.map((j) => j.name).join(',')}`;
    if (key !== this._selectKey) {
      this._selectKey = key;
      this.select.replaceChildren();
      for (const j of jobs) {
        const o = el('option', '', j.factory ? `${j.name} (job gốc · chỉ đọc)` : j.name, this.select);
        o.value = j.name;
      }
    }
    if (this.select.value !== this.editor.name) this.select.value = this.editor.name;
  }

  _buildRows(lines, diag) {
    this.list.replaceChildren();
    this.rows = lines.map((text, i) => {
      const row = el('div', 'pd-jobline', '', this.list);
      row.dataset.line = String(i);
      el('span', 'pd-addr', pad4(i), row);
      el('span', 'pd-inst', text, row);
      const errors = diag.errors.get(i);
      const warnings = diag.warnings.get(i);
      if (errors) row.classList.add('err');
      else if (warnings) row.classList.add('warned');
      if (errors || warnings) row.title = [...(errors || []), ...(warnings || [])].join('\n');
      return row;
    });
    this._cursorKey = '';
  }

  update() {
    const ed = this.editor;
    const y = this.model.yrc;
    this._updateSelect();
    const lines = ed.lines;
    const diag = ed.diagnostics();
    const listKey = `${y.id}|${ed.name}|${this.teaching.store.rev}|${y.posVersion}`;
    if (listKey !== this._listKey) {
      this._listKey = listKey;
      this._buildRows(lines, diag);
    }
    const errorCount = diag.errors.size;
    setText(this.title, `JOB CONTENT · ${ed.name} ${ed.isFactory ? '(job gốc — chỉ xem)' : '(job người dùng)'}`
      + `${errorCount ? ` · ${errorCount} dòng lỗi` : ''}`);

    // dòng đang chạy: job của chu trình hoặc job đang TEST / PLAY, khi đang xem đúng job đó
    const running = y.interp.currentJob === ed.name ? y.currentLine : -1;
    const cursor = ed.cursor;
    this.rows.forEach((row, i) => {
      setOn(row, 'cur', i === running);
      setOn(row, 'sel', i === cursor);
    });
    const cursorKey = `${listKey}|${cursor}`;
    if (cursorKey !== this._cursorKey) {
      this._cursorKey = cursorKey;
      this._reveal(this.rows[cursor]);
    }
    this._updateBuffer(diag, cursor);

    const teach = this.model.mode === MODE.TEACH;
    for (const b of [this.newBtn, this.samplesBtn]) setOn(b, 'locked', !teach);
    setOn(this.copyBtn, 'locked', !teach);
    setText(this.copyBtn, ed.isFactory ? 'Sao chép thành job người dùng' : 'Sao chép');
    setOn(this.removeBtn, 'locked', !teach || ed.isFactory);
    const pending = this.teaching.pending;
    for (const b of this.editBtns) {
      setOn(b, 'locked', !teach || ed.isFactory);
      setOn(b, 'armed', !!pending && pending.key === b.dataset.key);
    }
    setOn(this.enterBtn, 'armed', !!pending);
  }

  /** Cuộn riêng danh sách (không dùng scrollIntoView để trang không bị kéo theo). */
  _reveal(row) {
    if (!row) return;
    const box = this.list;
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + row.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top + row.offsetHeight - box.clientHeight;
    }
  }

  _updateBuffer(diag, cursor) {
    const ed = this.editor;
    if (this.buffer.value !== ed.buffer) this.buffer.value = ed.buffer;
    const check = ed.bufferCheck();
    const invalid = !check.ok && !check.empty;
    setOn(this.buffer, 'invalid', invalid);
    setAttr(this.buffer, 'aria-invalid', String(invalid));
    const errors = diag.errors.get(cursor);
    const warnings = diag.warnings.get(cursor);
    let text = '';
    let kind = '';
    if (invalid) { text = `BUFFER: ${check.error}`; kind = 'error'; } else if (errors) {
      text = `Dòng ${pad4(cursor)}: ${errors.join(' · ')}`;
      kind = 'error';
    } else if (warnings) {
      text = `Dòng ${pad4(cursor)}: ${warnings.join(' · ')}`;
      kind = 'warn';
    } else if (check.placeholder) text = `${PLACEHOLDER}: INSERT sẽ ghi vị trí hiện tại vào ô P1xx trống kế tiếp`;
    setText(this.note, text);
    setAttr(this.note, 'data-kind', kind);
    setAttr(this.note, 'title', text);
  }
}
