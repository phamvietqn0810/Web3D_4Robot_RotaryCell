// 6 camera preset (Overview, Robot 1…4, Top-Down) + chuyển cảnh mượt bằng nội suy position & target.
// Thời gian chuyển cảnh dùng thời gian THỰC (đây là thao tác giao diện, không thuộc mô phỏng).
import * as THREE from 'three';
import { CAMERA_PRESETS, TIMING } from '../config.js';
import { easeCosine } from '../utils/math.js';

export class CameraRig {
  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {import('three/addons/controls/OrbitControls.js').OrbitControls} controls
   * @param {typeof CAMERA_PRESETS} [presets]
   */
  constructor(camera, controls, presets = CAMERA_PRESETS) {
    this.camera = camera;
    this.controls = controls;
    this.presets = presets;
    this.currentId = presets[0].id;
    this.moving = false;
    this.duration = TIMING.CAMERA_MOVE;
    this.onChange = null; // (id) => void

    this._t = 0;
    this._fromPos = new THREE.Vector3();
    this._toPos = new THREE.Vector3();
    this._fromTarget = new THREE.Vector3();
    this._toTarget = new THREE.Vector3();
    this._wasEnabled = true;
  }

  getPreset(idOrIndex) {
    return typeof idOrIndex === 'number'
      ? this.presets[idOrIndex]
      : this.presets.find((p) => p.id === idOrIndex);
  }

  /**
   * Chuyển tới preset.
   * @param {string|number} idOrIndex id preset hoặc chỉ số 0…5
   * @param {{instant?:boolean}} [o]
   */
  goTo(idOrIndex, { instant = false } = {}) {
    const p = this.getPreset(idOrIndex);
    if (!p) throw new Error(`Camera preset không tồn tại: ${idOrIndex}`);
    this.currentId = p.id;

    this._toPos.fromArray(p.position);
    this._toTarget.fromArray(p.target);

    if (instant) {
      this._finish();
    } else {
      this._fromPos.copy(this.camera.position);
      this._fromTarget.copy(this.controls.target);
      this._t = 0;
      if (!this.moving) this._wasEnabled = this.controls.enabled;
      this.moving = true;
      this.controls.enabled = false; // khoá kéo chuột trong lúc chuyển cảnh
    }
    if (this.onChange) this.onChange(p.id);
  }

  /** Tiến chuyển cảnh theo dt thực (s). Gọi mỗi khung TRƯỚC `controls.update()`. */
  update(dtReal) {
    if (!this.moving) return;
    this._t += dtReal;
    if (this._t >= this.duration) {
      this._finish();
      return;
    }
    const s = easeCosine(this._t / this.duration);
    this.camera.position.lerpVectors(this._fromPos, this._toPos, s);
    this.controls.target.lerpVectors(this._fromTarget, this._toTarget, s);
  }

  _finish() {
    this.camera.position.copy(this._toPos);
    this.controls.target.copy(this._toTarget);
    this.moving = false;
    this.controls.enabled = this._wasEnabled !== false;
    this.controls.update();
  }

  /** Phím tắt 1…6 chọn camera (bỏ qua khi đang gõ vào ô nhập). */
  bindHotkeys(target = window) {
    const handler = (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= this.presets.length) this.goTo(n - 1);
    };
    target.addEventListener('keydown', handler);
    return () => target.removeEventListener('keydown', handler);
  }
}
