// Thanh điều khiển nổi trên canvas: START / STOP / E-STOP / RESET / AUTO DEMO + thanh trượt tốc độ 0.2×–3.0×.
// Nút CHỈ đặt tín hiệu I/O (xung DI_00…) hoặc đổi cờ AUTO DEMO — giống thao tác thật (CLAUDE.md §8.13).
import { SIM } from '../config.js';
import { el, setText, setOn } from './dom.js';

export class ControlBar {
  /**
   * @param {HTMLElement} parent vùng viewport (position: relative)
   * @param {import('../control/sim.js').Sim} sim
   * @param {import('../utils/fixedStepper.js').FixedStepper} stepper
   */
  constructor(parent, sim, stepper) {
    this.sim = sim;
    this.stepper = stepper;
    this.el = el('div', '', '', parent);
    this.el.id = 'control-bar';

    const mk = (id, label, tip, onClick, cls = '') => {
      const b = el('button', `ctl-btn ${cls}`.trim(), label, this.el);
      b.type = 'button';
      b.id = id;
      b.title = tip;
      b._tip = tip;
      b.addEventListener('click', onClick);
      return b;
    };
    mk('btn-start', 'START', 'Xung DI_00 — chạy chu kỳ (Space)', () => sim.io.pulse('DI_00'), 'run');
    mk('btn-stop', 'STOP', 'Xung DI_01 — dừng cuối chu kỳ (X)', () => sim.io.pulse('DI_01'));
    this.btnEstop = mk('btn-estop', 'E-STOP', 'Dừng khẩn, chốt cho tới khi nhả + RESET (E)', () => this.toggleEstop(), 'estop');
    mk('btn-reset', 'RESET', 'Xung DI_03 — xoá lỗi sau khi nhả E-STOP (C)', () => sim.io.pulse('DI_03'));
    this.btnDemo = mk('btn-demo', 'AUTO DEMO', 'Tự START/RESET, chạy liên tục (A)', () => sim.demo.toggle(), 'demo');

    const wrap = el('label', 'ctl-speed', '', this.el);
    el('span', 'dim', 'Tốc độ', wrap);
    this.slider = el('input', '', '', wrap);
    this.slider.type = 'range';
    this.slider.id = 'speed-slider';
    this.slider.min = String(SIM.SPEED_MIN);
    this.slider.max = String(SIM.SPEED_MAX);
    this.slider.step = String(SIM.SPEED_STEP);
    this.slider.value = String(stepper.speed);
    this.slider.addEventListener('input', () => { stepper.speed = Number(this.slider.value); });
    this.speedText = el('span', 'ctl-speed-val', '', wrap);
  }

  /** E-STOP chốt: nhấn = mở tiếp điểm NC (DI_02 = 0); nhấn lại = nhả (cần RESET + START mới chạy tiếp). */
  toggleEstop() {
    this.sim.io.set('DI_02', this.sim.io.get('DI_02') ? 0 : 1);
  }

  /** Cập nhật DOM (≤ 10 Hz, chỉ ghi khi đổi). */
  update() {
    const { demo, io } = this.sim;
    setOn(this.btnDemo, 'on', demo.enabled);
    setOn(this.btnEstop, 'on', io.get('DI_02') === 0);
    setText(this.speedText, `${this.stepper.speed.toFixed(1)}×`);
    if (document.activeElement !== this.slider && Number(this.slider.value) !== this.stepper.speed) {
      this.slider.value = String(this.stepper.speed);
    }
  }
}
