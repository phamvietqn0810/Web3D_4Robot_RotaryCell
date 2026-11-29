// Vùng phím của Teach Pendant: công tắc chế độ, SERVO ON READY, Enable Switch + 🔒, COORD, FAST/SLOW,
// HIGH SPEED và 6 hàng phím trục. Chỉ gọi API của PendantModel (không chứa logic điều khiển).
import { MODE } from '../../control/teach/pendantModel.js';
import { ENABLE } from '../../control/teach/enableSwitch.js';
import { el, setText, setOn, setAttr } from '../dom.js';
import { bindHold } from './holdButton.js';
import { PlayPanel } from './playPanel.js';
import { AXIS_KEY_HINTS, RUN_KEY_HINTS } from './pendantInput.js';

const POSITIONS = [[ENABLE.RELEASED, '1 Thả'], [ENABLE.LIGHT, '2 Giữ nhẹ'], [ENABLE.SQUEEZED, '3 Bóp mạnh']];

function button(cls, text, parent, tip = '') {
  const b = el('button', cls, text, parent);
  b.type = 'button';
  if (tip) b.title = tip;
  return b;
}

export class Keypad {
  /**
   * @param {HTMLElement} root
   * @param {import('../../control/teach/pendantModel.js').PendantModel} model
   * @param {() => void} refresh vẽ lại ngay sau thao tác tay
   */
  constructor(root, model, refresh) {
    this.model = model;
    this.refresh = refresh;
    this._stops = [];
    this._manual = [];                // phần chỉ dùng cho vận hành tay: ẩn khi ở PLAY (nhường chỗ cho bảng PLAY)
    this._buildSwitches(root);
    this._buildSpeed(root);
    this._buildAxes(root);
    this._buildTest(root);
    this.play = new PlayPanel(root, model, refresh);
    this.previewNote = el('div', 'pd-previewnote', '', root);
  }

  _act(fn) {
    fn();
    this.refresh();
  }

  _hold(btn, down, up) {
    this._stops.push(bindHold(btn, () => this._act(down), () => this._act(up)));
  }

  _buildSwitches(root) {
    const m = this.model;
    const sw = el('div', 'pd-modes', '', root);
    this.modeBtns = Object.values(MODE).map((mode) => {
      const b = button('pd-key pd-mode', mode, sw, `Công tắc chế độ: ${mode}`);
      b.dataset.mode = mode;
      b.addEventListener('click', () => this._act(() => m.setMode(mode)));
      return b;
    });

    const row = el('div', 'pd-row', '', root);
    this.servoBtn = button('pd-key pd-servo', 'SERVO ON READY', row, 'Chuẩn bị cấp servo (TEACH: sau đó giữ Enable Switch)');
    this.servoBtn.addEventListener('click', () => this._act(() => m.servoOnReady()));
    this.servoLamp = el('span', 'pd-lamp-text', '', row);

    const en = el('div', 'pd-row', '', root);
    this.enableBtn = button('pd-key pd-enable', 'ENABLE (giữ)', en, 'Giữ chuột hoặc giữ phím Shift = nấc giữa');
    this._hold(this.enableBtn, () => m.enableMouse(true), () => m.enableMouse(false));
    this.latchBtn = button('pd-key pd-latch', '🔒 Giữ Enable', en,
      'Khoá tạm nấc giữa cho người chỉ dùng chuột (chỉ TEACH, tự nhả khi lâu không thao tác)');
    this.latchBtn.addEventListener('click', () => this._act(() => m.toggleLatch()));

    const pos = el('div', 'pd-positions', '', root);
    this.positions = POSITIONS.map(([id, label]) => ({ id, el: el('span', 'pd-position', label, pos) }));
    const hint = el('div', 'pd-hint dim', 'Shift = giữ nhẹ · Shift+Ctrl hoặc bấm đúp Shift = bóp mạnh', root);
    this._manual.push(en, pos, hint);
  }

  /** FWD / BWD (giữ), INTERLOCK + TEST START (giữ). */
  _buildTest(root) {
    const m = this.model;
    const row = el('div', 'pd-row pd-testrow', '', root);
    const make = (cls, text, key, tip) => {
      const b = button(`pd-key ${cls}`, '', row, tip);
      el('span', '', text, b);
      el('span', 'pd-kbd', RUN_KEY_HINTS[key], b);
      return b;
    };
    this.bwdBtn = make('pd-bwd', '◀BWD', 'bwd', 'Giữ để đi lùi về lệnh MOV trước (tốc độ tay)');
    this._hold(this.bwdBtn, () => m.runner.steps.press(-1), () => m.runner.steps.release());
    this.fwdBtn = make('pd-stepfwd', 'FWD▶', 'fwd', 'Giữ để đi tới lệnh MOV kế tiếp (tốc độ tay)');
    this._hold(this.fwdBtn, () => m.runner.steps.press(1), () => m.runner.steps.release());
    this.interlockBtn = make('pd-interlock', 'INTERLOCK', 'interlock',
      'Bấm để bật INTERLOCK (hoặc giữ phím I) rồi giữ TEST START');
    this.interlockBtn.addEventListener('click', () => this._act(() => m.runner.toggleInterlock()));
    this.testBtn = make('pd-teststart', 'TEST', 'test', 'TEST START: giữ để chạy cả job (TCP ≤ 250 mm/s); buông = HOLD');
    this._hold(this.testBtn, () => m.runner.testPress(), () => m.runner.testRelease());
    this._manual.push(row);
  }

  _buildSpeed(root) {
    const m = this.model;
    const row = el('div', 'pd-row pd-speedrow', '', root);
    this.coordBtn = button('pd-key pd-coord', 'COORD', row, 'Đổi hệ toạ độ: JOINT → BASE → TOOL → USER');
    this.coordBtn.addEventListener('click', () => this._act(() => m.nextCoord()));
    this.fastBtn = button('pd-key pd-fast', 'FAST ▲', row, 'Tăng cấp tốc độ tay (phím .)');
    this.fastBtn.addEventListener('click', () => this._act(() => m.changeSpeed(1)));
    this.slowBtn = button('pd-key pd-slow', 'SLOW ▼', row, 'Giảm cấp tốc độ tay (phím ,)');
    this.slowBtn.addEventListener('click', () => this._act(() => m.changeSpeed(-1)));
    this.highBtn = button('pd-key pd-high', 'HIGH SPEED', row, 'Giữ để chạy nhanh (phím Space); TCP vẫn bị kẹp ở TEACH');
    this._hold(this.highBtn, () => m.setHighSpeed(true), () => m.setHighSpeed(false));
    this._manual.push(row);
  }

  _buildAxes(root) {
    const m = this.model;
    const grid = el('div', 'pd-axes', '', root);
    this.axes = AXIS_KEY_HINTS.map((hint, axis) => {
      const row = el('div', 'pd-axis', '', grid);
      const make = (dir) => {
        const b = button('pd-key pd-axiskey', '', row);
        b.dataset.axis = String(axis);
        b.dataset.dir = String(dir);
        const label = el('span', 'pd-axislabel', '', b);
        el('span', 'pd-kbd', hint[dir < 0 ? 0 : 1], b);
        this._hold(b, () => m.pressAxis(axis, dir), () => m.releaseAxis(axis, dir));
        return { btn: b, label };
      };
      const minus = make(-1);
      const name = el('span', 'pd-axisname mono', '', row);
      const plus = make(1);
      return { row, name, minus, plus };
    });
    this.lockNote = el('div', 'pd-locknote', '', root);
    this._manual.push(grid, this.lockNote);
  }

  /** Buông mọi nút đang giữ (mất focus cửa sổ, đóng Pendant). */
  releaseHolds() {
    for (const stop of this._stops) stop();
  }

  update() {
    const m = this.model;
    for (const b of this.modeBtns) setOn(b, 'active', b.dataset.mode === m.mode);
    const power = m.mode === MODE.REMOTE ? m.yrc.servoOn : m.servoPower;
    setOn(this.servoBtn, 'ready', m.ready && !power);
    setOn(this.servoBtn, 'on', power);
    setText(this.servoLamp, power ? '● SERVO POWER ON' : (m.ready ? '◌ READY' : '○ SERVO OFF'));
    setOn(this.servoLamp, 'on', power);
    const position = m.enable.position;
    for (const p of this.positions) setOn(p.el, 'cur', p.id === position);
    setOn(this.latchBtn, 'latched', m.enable.latched);
    setAttr(this.latchBtn, 'aria-pressed', String(m.enable.latched));
    setAttr(this.latchBtn, 'aria-disabled', String(m.mode !== MODE.TEACH));
    setOn(this.latchBtn, 'locked', m.mode !== MODE.TEACH);
    setOn(this.enableBtn, 'locked', m.mode !== MODE.TEACH);
    setText(this.coordBtn, `COORD · ${m.coord}`);
    setOn(this.highBtn, 'active', m.highSpeed);

    const reasons = new Map();
    m.axisKeys().forEach((key, i) => {
      const a = this.axes[i];
      setText(a.name, key.label);
      const short = key.label.includes('·') ? key.label.split(' · ')[0] : key.label;
      for (const [side, sign] of [[a.minus, '−'], [a.plus, '+']]) {
        setText(side.label, key.label === '—' ? '—' : `${short}${sign}`);
        setOn(side.btn, 'locked', key.locked || m.mode !== MODE.TEACH);
        setAttr(side.btn, 'aria-disabled', String(key.locked));
        setAttr(side.btn, 'title', key.locked ? key.reason : '');
      }
      if (key.locked) reasons.set(key.reason, [...(reasons.get(key.reason) || []), key.label === '—' ? `hàng ${i + 1}` : key.label]);
    });
    let note = [...reasons].map(([why, labels]) => `🔒 ${labels.join(', ')}: ${why}`).join('\n');
    if (m.coord === 'TOOL') note += '\nTOOL: Z_T theo hướng tool (xuống) ⇒ Z+ đi xuống, Rz+ ngược Rz của BASE.';
    setText(this.lockNote, note);
    this._updateRun();
  }

  _updateRun() {
    const m = this.model;
    const play = m.mode === MODE.PLAY;
    for (const node of this._manual) node.hidden = play;
    this.play.box.hidden = !play;
    if (play) this.play.update();
    const teach = m.mode === MODE.TEACH;
    for (const b of [this.bwdBtn, this.fwdBtn, this.interlockBtn, this.testBtn]) setOn(b, 'locked', !teach);
    setOn(this.interlockBtn, 'armed', m.runner.interlock);
    setAttr(this.interlockBtn, 'aria-pressed', String(m.runner.interlock));
    setOn(this.testBtn, 'running', m.runner.testHeld);
    const preview = m.preview;
    const text = preview && preview.enabled ? preview.note : '';
    setText(this.previewNote, text);
    setAttr(this.previewNote, 'title', text);
    setAttr(this.previewNote, 'data-kind', preview ? preview.noteKind : '');
  }
}
