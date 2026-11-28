// Bảng thử (trong màn IN/OUT): công tắc ảo I4…I7, đèn Q4…Q7, cấp / dọn phôi, tự cấp / tự dọn và "bài học" thả
// sai chỗ. Chỉ gọi API của Sandbox.
import { PANEL_IO, SANDBOX } from '../../config.js';
import { el, setText, setOn, setAttr } from '../dom.js';
import { button } from './widgets.js';

const SWITCH_NOTE = { [SANDBOX.NG_SWITCH]: ' · phôi NG' };

export class TrialScreen {
  /**
   * @param {HTMLElement} v vùng chứa
   * @param {import('../../control/teach/pendantModel.js').PendantModel} model
   * @param {() => void} refresh
   */
  constructor(v, model, refresh) {
    this.model = model;
    this.refresh = refresh;
    this._lessonKey = -1;

    el('div', 'pd-viewtitle', 'CÔNG TẮC ẢO (nối vào IN# của cả 4 robot)', v);
    const switches = el('div', 'pd-row pd-switches', '', v);
    this.switchBtns = Object.entries(PANEL_IO.IN).map(([name, n]) => {
      const b = button('pd-key pd-switch', '', switches, `${name} = IN#(${n})`);
      b.dataset.switch = name;
      b.addEventListener('click', () => this._do(() => this.sandbox.setSwitch(name, !this.sandbox.switches[name])));
      return { name, n, b };
    });

    el('div', 'pd-viewtitle', 'ĐÈN (OT# của robot đang gắn Pendant)', v);
    const lamps = el('div', 'pd-row pd-lamps', '', v);
    this.lamps = Object.entries(PANEL_IO.OUT).map(([name, n]) => {
      const cell = el('span', 'pd-lamp', '', lamps);
      cell.dataset.lamp = name;
      cell.title = `${name} = OT#(${n})`;
      el('span', 'led', '', cell);
      el('span', 'mono', `${name} · OT#(${n})`, cell);
      return { name, cell };
    });

    el('div', 'pd-viewtitle', 'PHÔI CHẠY THỬ (chỉ khi PLC IDLE)', v);
    const supply = el('div', 'pd-row pd-supply', '', v);
    const add = (cls, text, fn) => {
      const b = button(`pd-key ${cls}`, text, supply);
      b.addEventListener('click', () => this._do(fn));
      return b;
    };
    this.bodyBtn = add('pd-supply-p1', 'Cấp thân tại P1', () => this.sandbox.supplyBody());
    this.supplyBtns = [
      this.bodyBtn,
      add('pd-clear-s1', 'Dọn S1', () => this.sandbox.clearS1()),
      add('pd-prep-s2', 'Chuẩn bị S2', () => this.sandbox.prepareS2()),
      add('pd-prep-s4', 'Chuẩn bị S4 + thùng', () => this.sandbox.prepareS4()),
    ];
    this.ngNote = el('div', 'pd-viewnote pd-ngnote', '', v);

    const check = (cls, text, set) => {
      const label = el('label', 'pd-check', '', v);
      const box = el('input', cls, '', label);
      box.type = 'checkbox';
      el('span', '', text, label);
      box.addEventListener('change', () => {
        this._do(() => set(box.checked));
        box.blur();
      });
      return box;
    };
    this.autoSupply = check('pd-autosupply', 'Tự cấp phôi: tool gắp vật đi thì cấp vật mới (khi tay đã rời xa)',
      (on) => this.sandbox.setAutoSupply(on));
    this.autoClear = check('pd-autoclear', 'Tự dọn S1: R1 gắp thân mới thì dọn thân cũ ở Ô1',
      (on) => this.sandbox.setAutoClearS1(on));

    el('div', 'pd-viewtitle', 'BÀI HỌC (thả vật sai chỗ)', v);
    this.lessons = el('div', 'pd-lessons', '', v);
  }

  get sandbox() {
    return this.model.sandbox;
  }

  _do(fn) {
    fn();
    this.refresh();
  }

  update() {
    const s = this.sandbox;
    for (const { name, n, b } of this.switchBtns) {
      const on = s.switches[name];
      setText(b, `${name} ${on ? 'ON' : 'OFF'} → IN#(${n})${SWITCH_NOTE[name] || ''}`);
      setOn(b, 'on', on);
      setAttr(b, 'aria-pressed', String(on));
    }
    for (const { name, cell } of this.lamps) setOn(cell, 'on', s.lamp(this.model.robotId, name));
    const idle = s.idleStatus();
    for (const b of this.supplyBtns) {
      setOn(b, 'locked', !idle.ok);
      setAttr(b, 'title', idle.ok ? '' : idle.reason);
    }
    setText(this.ngNote, `Thân cấp tiếp theo: ${s.switches[SANDBOX.NG_SWITCH] ? 'NG' : 'OK'} (theo ${SANDBOX.NG_SWITCH}; `
      + 'gạt công tắc cũng đổi luôn thân đang chờ ở P1)');
    if (this.autoSupply.checked !== s.autoSupply) this.autoSupply.checked = s.autoSupply;
    if (this.autoClear.checked !== s.autoClearS1) this.autoClear.checked = s.autoClearS1;
    if (this._lessonKey !== s.version) {
      this._lessonKey = s.version;
      this.lessons.replaceChildren();
      if (!s.lessons.length) el('div', 'dim', 'Chưa có lỗi thả vật.', this.lessons);
      for (const l of s.lessons) el('div', 'pd-lesson', `${l.robot}: ${l.text}`, this.lessons);
    }
  }
}
