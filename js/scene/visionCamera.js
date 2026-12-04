// Camera thị giác tại P1 (View): OrthographicCamera đặt dưới ống kính, nhìn thẳng xuống băng tải, render ra
// WebGLRenderTarget RES × RES khi PLC bật DO_08 (sự kiện `visionTrigger` của Model). Không đụng logic điều khiển.
//
// Ảnh trả về: RGBA 8-bit, hàng đầu = phía Bắc, cột đầu = phía Tây (u → +X_robot, v → −Y_robot) — khớp `VisionCalibration`.
// Bộ đệm được cấp phát một lần (CLAUDE.md §8.5); `shot.data` bị ghi đè ở lần chụp sau, ai cần giữ thì sao chép.
import * as THREE from 'three';
import { VISION, INFEED, WORK_Y } from '../config.js';

export class VisionCamera {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.Scene} scene
   */
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    const n = VISION.RES;
    this.target = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, samples: 4 });
    this.target.texture.colorSpace = THREE.SRGBColorSpace;   // pixel đọc ra = màu hiển thị (không bị tuyến tính hoá)

    const h = VISION.FOV / 2;
    this.camera = new THREE.OrthographicCamera(-h, h, h, -h, VISION.NEAR, VISION.FAR);
    this.camera.up.set(0, 0, -1);                             // Bắc (−z Three) ở trên ảnh ⇒ Đông ở bên phải
    this.camera.position.set(INFEED.camera.lensX, INFEED.camera.lensY - VISION.CAM_DROP, INFEED.camera.lensZ);
    this.camera.lookAt(INFEED.camera.lensX, WORK_Y, INFEED.camera.lensZ);
    this.camera.updateMatrixWorld(true);

    this._raw = new Uint8Array(n * n * 4);                    // từ readRenderTargetPixels: hàng dưới cùng trước
    this.shot = { width: n, height: n, data: new Uint8ClampedArray(n * n * 4), count: 0, id: null };
    this._pending = null;
    this._hidden = [];
  }

  /** Xếp hàng một lần chụp (gọi khi Model báo `visionTrigger`); ảnh được dựng ở `update()` sau khi view đã đồng bộ. */
  request(info = null) {
    this._pending = info || {};
  }

  /**
   * Gọi mỗi khung SAU khi mesh đã đồng bộ với model. Nếu có yêu cầu thì chụp.
   * @returns {object|null} `shot` mới (kèm `info` của yêu cầu) hoặc null
   */
  update() {
    if (!this._pending) return null;
    const info = this._pending;
    this._pending = null;
    return this.capture(info);
  }

  /** Chụp ngay một ảnh (đồng bộ). */
  capture(info = {}) {
    const { renderer, scene, target, camera } = this;
    this._hidden.length = 0;
    scene.traverse((o) => {                                   // ẩn thứ không thuộc ảnh thật: chùm sáng, nhãn NG, vùng debug…
      if (o.userData.hideInVision && o.visible) { o.visible = false; this._hidden.push(o); }
    });
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, VISION.RES, VISION.RES, this._raw);
    renderer.setRenderTarget(prev);
    for (const o of this._hidden) o.visible = true;

    // Lật dọc: hàng đầu của ảnh = Bắc.
    const n = VISION.RES;
    const row = n * 4;
    for (let r = 0; r < n; r++) this.shot.data.set(this._raw.subarray((n - 1 - r) * row, (n - r) * row), r * row);
    this.shot.count++;
    this.shot.info = info;
    this.shot.id = info.id ?? null;
    return this.shot;
  }

  dispose() {
    this.target.dispose();
  }
}
