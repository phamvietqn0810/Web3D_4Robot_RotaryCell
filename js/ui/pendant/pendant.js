// Cửa sổ Teach Pendant nổi trên vùng canvas (kéo / đóng được, ~720 px, gắn một robot mỗi lần).
// Đây là View: ghép vùng phím + màn hình + bàn phím với PendantModel. Đóng cửa sổ ⇒ gạt về REMOTE.
import { ROBOT_IDS, ROBOTS } from '../../config.js';
import { MODE, SPEEDS, RUN_STATE } from '../../control/teach/pendantModel.js';
import { el, setText, setOn, setAttr } from '../dom.js';
import { Keypad } from './keypad.js';
import { Screens } from './screens.js';
import { PendantInput } from './pendantInput.js';
import { isTextField } from './widgets.js';

const COORD_ICON = Object.freeze({ JOINT: '∠', BASE: '⊞', TOOL: '⊥', USER: '◩' });
const RUN_ICON = Object.freeze({
  [RUN_STATE.STOP]: '■', [RUN_STATE.RUN]: '▶', [RUN_STATE.ESTOP]: '⛔', [RUN_STATE.ALARM]: '⚠',
});
const EDGE = 4;          // px — cửa sổ không bị kéo ra khỏi vùng chứa

function button(cls, text, parent, tip = '') {
  const b = el('button', cls, text, parent);
  b.type = 'button';
  if (tip) b.title = tip;
  return b;
}

export class Pendant {
  /**
   * @param {HTMLElement} parent vùng viewport (position: relative)
   * @param {import('../../control/teach/pendantModel.js').PendantModel} model
   */
  constructor(parent, model) {
    this.parent = parent;
    this.model = model;
    this.visible = false;
    this.root = el('div', 'pendant', '', parent);
    this.root.id = 'pendant';
    this.root.hidden = true;
    this.root.tabIndex = -1;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Teach Pendant ảo');
    const refresh = () => this.update();

    this._buildTitle();
    this._buildStatus();
    const body = el('div', 'pd-body', '', this.root);
    this.screens = null;
    const left = el('div', 'pd-left', '', body);
    const right = el('div', 'pd-right', '', body);
    this.keypad = new Keypad(right, model, refresh);
    this.screens = new Screens(left, model, () => { if (this.screens) this.update(); });
    this.messageLine = el('div', 'pd-message', '', this.root);
    this.messageLine.setAttribute('role', 'status');
    this.input = new PendantInput(this);
    // Bấm vào đâu trong Pendant cũng đưa focus về Pendant (phím trục chỉ chạy khi có focus); bấm ra ngoài ô chữ
    // đang gõ cũng vậy — nút "nhấn giữ" chặn hành vi mặc định nên ô chữ không tự mất focus.
    this.root.addEventListener('pointerdown', (e) => {
      const active = document.activeElement;
      if (!this.root.contains(active) || (isTextField(active) && e.target !== active)) {
        this.root.focus({ preventScroll: true });
      }
    }, true);
  }

  _buildTitle() {
    const bar = el('div', 'pd-title', '', this.root);
    this.titleBar = bar;
    el('span', 'pd-brand', 'TEACH PENDANT · YRC1000micro (mô phỏng)', bar);
    const seg = el('div', 'pd-robots', '', bar);
    this.robotBtns = ROBOT_IDS.map((id) => {
      const b = button('pd-robot', id, seg, `Gắn Pendant vào ${ROBOTS[id].name} — ${ROBOTS[id].tool}`);
      b.dataset.robot = id;
      b.addEventListener('click', () => { this.model.setRobot(id); this.update(); });
      return b;
    });
    this.previewBtn = button('pd-robot pd-previewbtn', '👁 3D', bar,
      'Bật / tắt xem trước trong cảnh 3D: robot "bóng" tại P### đang chọn và quỹ đạo dự kiến của job');
    this.previewBtn.addEventListener('click', () => {
      const { preview } = this.model;
      preview.setEnabled(!preview.enabled);
      this.update();
    });
    this.closeBtn = button('pd-close', '×', bar, 'Đóng Pendant (gạt về REMOTE)');
    this.closeBtn.setAttribute('aria-label', 'Đóng Teach Pendant');
    this.closeBtn.addEventListener('click', () => this.close());
    bar.addEventListener('pointerdown', (e) => this._startDrag(e));
  }

  _buildStatus() {
    const bar = el('div', 'pd-status', '', this.root);
    const cell = (key, title) => {
      const c = el('div', 'pd-stat', '', bar);
      c.dataset.stat = key;
      el('span', 'pd-statlabel', title, c);
      return el('span', 'pd-statvalue mono', '', c);
    };
    this.stat = {
      robot: cell('robot', 'Nhóm trục'),
      coord: cell('coord', 'Hệ toạ độ'),
      speed: cell('speed', 'Tốc độ tay'),
      mode: cell('mode', 'Chế độ'),
      servo: cell('servo', 'Servo'),
      run: cell('run', 'Trạng thái'),
    };
  }

  _startDrag(e) {
    if (e.button !== 0 || e.target.closest('button')) return;
    e.preventDefault();
    const from = { x: e.clientX - this.root.offsetLeft, y: e.clientY - this.root.offsetTop };
    const move = (ev) => this.place(ev.clientX - from.x, ev.clientY - from.y);
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  /** Đặt góc trên-trái (px trong vùng chứa), luôn giữ thanh tiêu đề trong tầm với. */
  place(left, top) {
    const maxLeft = Math.max(EDGE, this.parent.clientWidth - this.root.offsetWidth - EDGE);
    const maxTop = Math.max(EDGE, this.parent.clientHeight - this.titleBar.offsetHeight - EDGE);
    this.root.style.left = `${Math.min(maxLeft, Math.max(EDGE, left))}px`;
    this.root.style.top = `${Math.min(maxTop, Math.max(EDGE, top))}px`;
  }

  /** Kẹp lại vị trí trong vùng chứa (gọi khi vùng 3D đổi bề rộng). */
  reclamp() {
    if (this.visible) this.place(this.root.offsetLeft, this.root.offsetTop);
  }

  open() {
    if (this.visible) return;
    this.visible = true;
    this.root.hidden = false;
    this.reclamp();
    this.update();
    this.root.focus({ preventScroll: true });
  }

  close() {
    if (!this.visible) return;
    this.input.releaseAll();
    this.model.setMode(MODE.REMOTE);
    this.visible = false;
    this.root.hidden = true;
  }

  toggle() {
    if (this.visible) this.close();
    else this.open();
    return this.visible;
  }

  /** Màn đang xem — quyết định điểm nào hiện robot "bóng" (null khi Pendant đóng ⇒ ẩn xem trước). */
  previewFocus() {
    if (!this.visible) return null;
    return this.screens.menu === 'variable' ? 'variable' : 'job';
  }

  /** Cập nhật DOM (vòng lặp gọi ≤ 10 Hz; sau thao tác tay gọi ngay). Chỉ ghi khi giá trị đổi. */
  update() {
    if (!this.visible) return;
    const m = this.model;
    this.robotBtns.forEach((b, i) => setOn(b, 'active', ROBOT_IDS[i] === m.robotId));
    setText(this.stat.robot, `${m.robotId} · ${m.yrc.cfg.type}`);
    setText(this.stat.coord, `${COORD_ICON[m.coord]} ${m.coord}`);
    const level = SPEEDS.indexOf(m.speed);
    const bars = m.speed === 'INCH' ? '·▯▯▯' : '▮'.repeat(level) + '▯'.repeat(SPEEDS.length - 1 - level);
    setText(this.stat.speed, m.highSpeed && m.speed !== 'INCH' ? '▶▶ HIGH SPEED' : `${bars} ${m.speed}`);
    setText(this.stat.mode, m.mode);
    setAttr(this.stat.mode, 'data-value', m.mode);
    const power = m.mode === MODE.REMOTE ? m.yrc.servoOn : m.servoPower;
    setText(this.stat.servo, power ? 'ON' : (m.ready ? 'READY' : 'OFF'));
    setOn(this.stat.servo, 'good', power);
    const run = m.runState;
    setText(this.stat.run, `${RUN_ICON[run]} ${run}`);
    setOn(this.stat.run, 'bad', run === RUN_STATE.ESTOP || run === RUN_STATE.ALARM);
    setOn(this.root, 'latched', m.enable.latched);
    setOn(this.previewBtn, 'active', !!m.preview?.enabled);
    this.keypad.update();
    this.screens.update();
    setText(this.messageLine, m.message.text);
    setAttr(this.messageLine, 'title', m.message.text);       // thông báo dài bị cắt: rê chuột để đọc đủ
    setAttr(this.messageLine, 'data-kind', m.message.kind);
  }

  dispose() {
    this.close();
    this.input.dispose();
    this.root.remove();
  }
}
