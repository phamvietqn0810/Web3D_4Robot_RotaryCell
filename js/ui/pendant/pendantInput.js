// Bàn phím của Teach Pendant.
//   Shift (nghe toàn cửa sổ khi Pendant đang mở ở TEACH) = Enable nấc giữa · Shift+Ctrl / bấm đúp Shift = bóp mạnh.
//   Phím trục, Space (HIGH SPEED), "." / "," (FAST / SLOW), Q / W (BWD / FWD), I (INTERLOCK), T (TEST START):
//   CHỈ khi Pendant có focus — khi đó chặn phím tắt chung.
//   Phím E (E-STOP chung) không bao giờ bị Pendant chiếm. Mất focus cửa sổ / ẩn trang ⇒ coi như thả hết.
//   Đang gõ vào ô chữ (dòng buffer, tên job…): Pendant không nhận phím nào — Shift để viết hoa không cấp servo,
//   chữ A/Z… không làm robot chạy; phím trục đang giữ được buông ngay khi ô chữ nhận focus.
import { MODE } from '../../control/teach/pendantModel.js';
import { listen } from '../dom.js';
import { isTextField } from './widgets.js';

/** Mỗi hàng trục: [phím −, phím +] theo KeyboardEvent.code (không phụ thuộc bộ gõ / Shift). */
const AXIS_CODES = [['KeyZ', 'KeyA'], ['KeyX', 'KeyS'], ['KeyC', 'KeyD'], ['KeyV', 'KeyF'], ['KeyB', 'KeyG'], ['KeyN', 'KeyH']];
export const AXIS_KEY_HINTS = Object.freeze(AXIS_CODES.map((pair) => Object.freeze(pair.map((c) => c.slice(3)))));

const BY_CODE = new Map(AXIS_CODES.flatMap(([minus, plus], axis) => [[minus, [axis, -1]], [plus, [axis, 1]]]));

/** Phím giữ của TEST: [nhấn, buông] trên JobRunner. */
const RUN_CODES = new Map([
  ['KeyQ', [(r) => r.steps.press(-1), (r) => r.steps.release()]],
  ['KeyW', [(r) => r.steps.press(1), (r) => r.steps.release()]],
  ['KeyI', [(r) => r.setInterlockKey(true), (r) => r.setInterlockKey(false)]],
  ['KeyT', [(r) => r.testPress(), (r) => r.testRelease()]],
]);
export const RUN_KEY_HINTS = Object.freeze({ bwd: 'Q', fwd: 'W', interlock: 'I', test: 'T' });

export class PendantInput {
  /** @param {{root:HTMLElement, model:object, visible:boolean, keypad:object, screens:object, update:()=>void}} pendant */
  constructor(pendant) {
    this.pendant = pendant;
    this._held = new Map();          // code → [axis, dir] đang giữ bằng bàn phím
    this._shifts = new Set();
    this._runKeys = new Set();       // Q / W / I / T đang giữ
    this._space = false;
    this._off = [];
    listen(window, 'keydown', (e) => this._down(e), this._off, true);
    listen(window, 'keyup', (e) => this._up(e), this._off, true);
    listen(window, 'blur', () => this.releaseAll(), this._off);
    listen(document, 'visibilitychange', () => { if (document.hidden) this.releaseAll(); }, this._off);
    listen(pendant.root, 'focusout', (e) => {
      if (!pendant.root.contains(e.relatedTarget)) this._releaseKeys();
    }, this._off);
    listen(pendant.root, 'focusin', (e) => { if (isTextField(e.target)) this._releaseKeys(); }, this._off);
  }

  _focusInside() {
    return this.pendant.root.contains(document.activeElement);
  }

  _down(e) {
    const { pendant } = this;
    const { model } = pendant;
    if (!pendant.visible || model.mode !== MODE.TEACH || isTextField(e.target)) return;
    if (e.key === 'Shift') {
      this._shifts.add(e.code);
      if (e.repeat) return;
      model.enableKey(true, e.timeStamp);
      if (e.ctrlKey) model.squeeze();
      pendant.update();
      return;
    }
    if (e.key === 'Control') {
      if (this._shifts.size && !e.repeat) { model.squeeze(); pendant.update(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || !this._focusInside()) return;
    const axis = BY_CODE.get(e.code);
    const speed = e.code === 'Period' ? 1 : (e.code === 'Comma' ? -1 : 0);
    const runKey = RUN_CODES.get(e.code);
    if (!axis && !speed && !runKey && e.code !== 'Space') return;
    e.preventDefault();
    e.stopPropagation();                 // phím trục không được kích phím tắt chung (X = STOP, C = RESET…)
    if (e.repeat) return;
    if (runKey) {
      if (this._runKeys.has(e.code)) return;
      this._runKeys.add(e.code);
      runKey[0](model.runner);
    } else if (axis) {
      if (this._held.has(e.code)) return;
      this._held.set(e.code, axis);
      model.pressAxis(axis[0], axis[1]);
    } else if (speed) model.changeSpeed(speed);
    else {
      this._space = true;
      model.setHighSpeed(true);
    }
    pendant.update();
  }

  _up(e) {
    const { pendant } = this;
    if (e.key === 'Shift') {
      this._shifts.delete(e.code);
      if (!e.shiftKey) this._shifts.clear();
      if (!this._shifts.size && pendant.model.enable.key) {
        pendant.model.enableKey(false);
        pendant.update();
      }
      return;
    }
    const axis = this._held.get(e.code);
    if (this._runKeys.delete(e.code)) RUN_CODES.get(e.code)[1](pendant.model.runner);
    else if (axis) {
      this._held.delete(e.code);
      pendant.model.releaseAxis(axis[0], axis[1]);
    } else if (e.code === 'Space' && this._space) {
      this._space = false;
      pendant.model.setHighSpeed(false);
    } else return;
    e.preventDefault();
    e.stopPropagation();
    pendant.update();
  }

  /** Buông phím trục + HIGH SPEED đang giữ bằng bàn phím (focus rời Pendant). */
  _releaseKeys() {
    for (const [axis, dir] of this._held.values()) this.pendant.model.releaseAxis(axis, dir);
    this._held.clear();
    for (const code of this._runKeys) RUN_CODES.get(code)[1](this.pendant.model.runner);
    this._runKeys.clear();
    if (this._space) this.pendant.model.setHighSpeed(false);
    this._space = false;
  }

  /** Thả hết: phím, nút đang giữ, Enable Switch và 🔒. */
  releaseAll() {
    this._releaseKeys();
    this._shifts.clear();
    this.pendant.keypad.releaseHolds();
    this.pendant.screens.releaseHolds();
    this.pendant.model.releaseAll();
    if (this.pendant.visible) this.pendant.update();
  }

  dispose() {
    for (const off of this._off) off();
    this._off.length = 0;
  }
}
