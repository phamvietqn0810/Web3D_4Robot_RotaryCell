// Băng tải vào: khung, băng cuộn, cữ chặn, cảm biến quang DI_11 (tia đỏ), camera thị giác (cantilever phía Nam).
// View thuần: chỉ đọc trạng thái từ InfeedBelt (control/conveyorModel.js).
import * as THREE from 'three';
import { INFEED, WORK_Y, DECK_TOP_Y, FLOOR_Y, PALETTE, PRODUCT } from '../config.js';

const STRIPE_PITCH = 0.10; // m — bước vạch trên mặt băng

export function makeBeltTexture(lengthM) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#1b2128';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#2d3742';
  g.fillRect(0, 0, 10, 64);           // vạch ngang băng (chạy dọc theo trục z của băng)
  g.fillStyle = '#3d4a58';
  g.fillRect(10, 0, 2, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(lengthM / STRIPE_PITCH, 1);
  tex.anisotropy = 4;
  return tex;
}

function std(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.6, metalness: o.metalness ?? 0.4, ...o.extra });
}

function box(w, h, d, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  return m;
}

export class InfeedConveyorView {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'InfeedConveyor';
    this._build();
  }

  _build() {
    const { xMin, xMax, z: zc, width } = INFEED;
    const len = xMax - xMin;
    const cx = (xMin + xMax) / 2;
    const frameMat = std(PALETTE.frame, { metalness: 0.6, roughness: 0.5 });
    const g = this.group;

    // Thân băng + mặt băng cuộn (mặt trên đúng WORK_Y).
    g.add(box(len, 0.028, width, std('#242c35'), cx, WORK_Y - 0.015, zc, 'infeed:beltBody'));
    this.beltTex = makeBeltTexture(len);
    const topGeo = new THREE.PlaneGeometry(len, width);
    topGeo.rotateX(-Math.PI / 2);
    const top = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.9, metalness: 0.05 }));
    top.position.set(cx, WORK_Y, zc);
    top.receiveShadow = true;
    top.name = 'infeed:beltTop';
    g.add(top);

    // Hai thanh dẫn bên + con lăn đầu/cuối.
    for (const s of [-1, 1]) {
      g.add(box(len, 0.05, 0.016, frameMat, cx, WORK_Y - 0.019, zc + s * (width / 2 + 0.008), 'infeed:rail'));
    }
    const rollerGeo = new THREE.CylinderGeometry(0.0135, 0.0135, width, 20);
    rollerGeo.rotateX(Math.PI / 2);
    for (const x of [xMin, xMax]) {
      const r = new THREE.Mesh(rollerGeo, std('#8a96a3', { metalness: 0.8, roughness: 0.3 }));
      r.position.set(x, WORK_Y - 0.0135, zc);
      g.add(r);
    }

    // Chân đỡ: phần băng nằm ngoài bàn máy cần chân xuống sàn.
    for (const x of [xMin + 0.05, -1.45]) {
      for (const s of [-1, 1]) {
        const h = WORK_Y - 0.045 - FLOOR_Y;
        g.add(box(0.05, h, 0.05, frameMat, x, FLOOR_Y + h / 2, zc + s * (width / 2 + 0.03), 'infeed:leg'));
      }
      g.add(box(0.03, 0.03, width + 0.12, frameMat, x, 0.40, zc, 'infeed:crossbar'));
    }

    // Cữ chặn (stopper) ngay sau mép trước thân khi dừng tại P1.
    g.add(box(INFEED.stopperThickness, 0.035, 0.10, std('#d0463b', { metalness: 0.3 }), INFEED.stopperX, WORK_Y + 0.0175, zc, 'infeed:stopper'));
    g.add(box(0.04, 0.02, 0.02, frameMat, INFEED.stopperX + 0.02, WORK_Y + 0.01, zc + 0.065, 'infeed:stopperCylinder'));

    this._buildSensor();
    this._buildCamera();
  }

  _buildSensor() {
    const g = this.group;
    const x = INFEED.sensorX;
    const y = WORK_Y + PRODUCT.body.h / 2;   // tia ngang giữa chiều cao thân
    const zo = INFEED.sensorZOffset;
    const dark = std('#10151b', { metalness: 0.2 });
    this.sensorLeds = [];
    for (const s of [-1, 1]) {
      g.add(box(0.022, 0.034, 0.022, dark, x, y, INFEED.z + s * (zo + 0.011), `infeed:sensor${s < 0 ? 'Tx' : 'Rx'}`));
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff4d4f' }));
      led.position.set(x, y + 0.022, INFEED.z + s * (zo + 0.011));
      g.add(led);
      this.sensorLeds.push(led);
    }
    const beamLen = 2 * zo;
    const beamGeo = new THREE.CylinderGeometry(0.0009, 0.0009, beamLen, 6);
    beamGeo.rotateX(Math.PI / 2);
    this.beamMat = new THREE.MeshBasicMaterial({ color: '#ff4d4f' });
    this.beam = new THREE.Mesh(beamGeo, this.beamMat);
    this.beam.position.set(x, y, INFEED.z);
    this.beam.name = 'infeed:beam';
    this.beam.userData.hideInVision = true;   // tia quang minh hoạ, không nhìn thấy bằng camera
    g.add(this.beam);
  }

  _buildCamera() {
    const g = this.group;
    const { lensX, lensY, postZ } = INFEED.camera;
    const metal = std('#2a323c', { metalness: 0.6, roughness: 0.4 });
    const topY = lensY + 0.08;           // đỉnh trụ
    // Trụ đứng đặt phía Nam (xa R1), cần ngang vươn ra trên băng ở cao độ ≥ 1.30 (cao hơn SCARA ≤ 1.10).
    g.add(box(0.12, 0.012, 0.12, metal, lensX, DECK_TOP_Y + 0.006, postZ, 'infeed:camera:base'));
    const postH = topY - DECK_TOP_Y;
    g.add(box(0.04, postH, 0.04, metal, lensX, DECK_TOP_Y + postH / 2, postZ, 'infeed:camera:post'));
    g.add(box(0.034, 0.034, postZ - INFEED.z + 0.02, metal, lensX, topY - 0.017, (postZ + INFEED.z) / 2, 'infeed:camera:arm'));
    // Thân camera: đáy = lensY.
    g.add(box(0.07, 0.055, 0.07, std('#161c23', { metalness: 0.3 }), lensX, lensY + 0.0275, INFEED.z, 'infeed:camera:head'));
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 20), new THREE.MeshStandardMaterial({
      color: '#0a1830', emissive: '#1a4a9a', emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.1,
    }));
    lens.position.set(lensX, lensY - 0.003, INFEED.z);
    lens.name = 'infeed:camera:lens';
    this.lens = lens;
    g.add(lens);

    // Hình nón tầm nhìn (chỉ hiện khi đang chấm).
    const coneH = lensY - WORK_Y;
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.075, coneH, 28, 1, true),
      new THREE.MeshBasicMaterial({ color: '#00c2d1', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
    );
    cone.position.set(lensX, WORK_Y + coneH / 2, INFEED.z);
    cone.visible = false;
    cone.name = 'infeed:camera:cone';
    cone.userData.hideInVision = true;   // chùm sáng minh hoạ không có trong ảnh camera
    this.cone = cone;
    g.add(cone);
  }

  /**
   * Cập nhật hiển thị theo trạng thái băng.
   * @param {import('../control/conveyorModel.js').InfeedBelt} belt
   */
  update(belt) {
    // Cuộn băng theo tổng quãng đã chạy (không trôi lỗi khi đổi tốc độ).
    this.beltTex.offset.x = -(belt.travelled / STRIPE_PITCH) % 1;
    const active = belt.sensorActive;
    this.beamMat.color.set(active ? '#3ddc84' : '#ff4d4f');
    for (const led of this.sensorLeds) led.material.color.set(active ? '#3ddc84' : '#ff4d4f');
    this.cone.visible = belt.visionBusy;
    this.lens.material.emissiveIntensity = belt.visionBusy ? 2.4 : 0.6;
  }
}
