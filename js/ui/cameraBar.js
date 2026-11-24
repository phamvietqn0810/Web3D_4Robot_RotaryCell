// Thanh 6 camera preset (Overview, Robot 1…4, Top-Down) + tuỳ chọn "Theo robot" cho AUTO DEMO.
// "Theo robot": chọn camera của một robot đang chuyển động/đếm giờ, giữ tối thiểu FOLLOW_DWELL giây (thời gian THỰC)
// rồi mới chuyển sang robot hoạt động kế tiếp ⇒ camera không giật khi robot đổi.
import { CAMERA_PRESETS, ROBOT_IDS } from '../config.js';
import { STATUS } from '../control/inform/interpreter.js';
import { el, setOn } from './dom.js';

const FOLLOW_DWELL = 6;   // s thực — thời gian tối thiểu ở một camera robot

export class CameraBar {
  /**
   * @param {HTMLElement} parent vùng viewport
   * @param {import('../scene/cameras.js').CameraRig} rig
   * @param {import('../control/sim.js').Sim} sim
   */
  constructor(parent, rig, sim) {
    this.rig = rig;
    this.sim = sim;
    this.follow = false;
    this._auto = false;           // true khi chính chế độ "theo robot" đổi camera
    this._dwell = 0;
    this.el = el('div', '', '', parent);
    this.el.id = 'camera-bar';
    this.buttons = new Map();
    CAMERA_PRESETS.forEach((p, i) => {
      const b = el('button', 'cam-btn', p.label, this.el);
      b.type = 'button';
      b.title = `Phím ${i + 1}`;
      b.dataset.cam = p.id;
      b.addEventListener('click', () => rig.goTo(p.id));
      this.buttons.set(p.id, b);
    });
    const lab = el('label', 'cam-follow', '', this.el);
    lab.title = 'Khi AUTO DEMO bật: tự chuyển camera theo robot đang hoạt động';
    this.chk = el('input', '', '', lab);
    this.chk.type = 'checkbox';
    this.chk.id = 'cam-follow';
    el('span', '', 'Theo robot', lab);
    this.chk.addEventListener('change', () => { this.follow = this.chk.checked; this._dwell = FOLLOW_DWELL; });

    rig.onChange = (id) => {
      this._highlight(id);
      if (!this._auto && this.follow) {        // chọn camera bằng tay ⇒ tắt tự theo
        this.follow = false;
        this.chk.checked = false;
      }
    };
    this._highlight(rig.currentId);
  }

  _highlight(id) {
    for (const [k, b] of this.buttons) setOn(b, 'active', k === id);
  }

  /** @param {number} dtReal thời gian thực từ lần gọi trước (s) */
  update(dtReal) {
    this._dwell += dtReal;
    if (!this.follow || !this.sim.demo.enabled || this._dwell < FOLLOW_DWELL) return;
    const cur = ROBOT_IDS.findIndex((id) => `robot${id.slice(1)}` === this.rig.currentId);
    for (let k = 1; k <= ROBOT_IDS.length; k++) {
      const id = ROBOT_IDS[(cur + k) % ROBOT_IDS.length];
      const s = this.sim.yrcs[id].status;
      if (s !== STATUS.RUNNING && s !== STATUS.TIMER) continue;
      this._auto = true;
      this.rig.goTo(`robot${id.slice(1)}`);
      this._auto = false;
      this._dwell = 0;
      return;
    }
  }
}
