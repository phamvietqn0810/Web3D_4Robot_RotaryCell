// Băng tải ra: khung, băng cuộn, cảm biến thùng tại C4 (DI_14), cữ định vị và hộp cấp thùng rỗng ở đầu băng.
// View thuần: chỉ đọc trạng thái từ OutfeedBelt.
import * as THREE from 'three';
import { OUTFEED, WORK_Y, FLOOR_Y, PALETTE } from '../config.js';
import { makeBeltTexture } from './infeedConveyor.js';

const STRIPE_PITCH = 0.10;

function std(color, metalness = 0.5, roughness = 0.55) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}

function box(w, h, d, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  return m;
}

export class OutfeedConveyorView {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'OutfeedConveyor';
    this._build();
  }

  _build() {
    const { xMin, xMax, z: zc, width } = OUTFEED;
    const len = xMax - xMin;
    const cx = (xMin + xMax) / 2;
    const frameMat = std(PALETTE.frame, 0.6, 0.5);
    const g = this.group;

    g.add(box(len, 0.028, width, std('#242c35', 0.4, 0.7), cx, WORK_Y - 0.015, zc, 'outfeed:beltBody'));
    this.beltTex = makeBeltTexture(len);
    const topGeo = new THREE.PlaneGeometry(len, width);
    topGeo.rotateX(-Math.PI / 2);
    const top = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.9, metalness: 0.05 }));
    top.position.set(cx, WORK_Y, zc);
    top.receiveShadow = true;
    top.name = 'outfeed:beltTop';
    g.add(top);

    for (const s of [-1, 1]) {
      g.add(box(len, 0.05, 0.016, frameMat, cx, WORK_Y - 0.019, zc + s * (width / 2 + 0.008), 'outfeed:rail'));
    }
    const rollerGeo = new THREE.CylinderGeometry(0.0135, 0.0135, width, 20);
    rollerGeo.rotateX(Math.PI / 2);
    for (const x of [xMin, xMax]) {
      const r = new THREE.Mesh(rollerGeo, std('#8a96a3', 0.8, 0.3));
      r.position.set(x, WORK_Y - 0.0135, zc);
      g.add(r);
    }

    // Chân đỡ + thanh giằng.
    const legH = WORK_Y - 0.045 - FLOOR_Y;
    for (const x of [xMin + 0.05, 0.85, xMax - 0.05]) {
      for (const s of [-1, 1]) {
        g.add(box(0.05, legH, 0.05, frameMat, x, FLOOR_Y + legH / 2, zc + s * (width / 2 + 0.035), 'outfeed:leg'));
      }
      g.add(box(0.03, 0.03, width + 0.14, frameMat, x, 0.40, zc, 'outfeed:crossbar'));
    }

    // Cảm biến thùng tại C4 (DI_14): cặp thu–phát ở hai bên băng.
    this.sensorMat = new THREE.MeshBasicMaterial({ color: '#ff4d4f' });
    const c4x = OUTFEED.c4.x;
    for (const s of [-1, 1]) {
      g.add(box(0.022, 0.03, 0.022, std('#10151b', 0.2, 0.6), c4x, WORK_Y + 0.02, zc + s * (width / 2 + 0.028), `outfeed:sensor${s < 0 ? 'Tx' : 'Rx'}`));
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), this.sensorMat);
      led.position.set(c4x, WORK_Y + 0.041, zc + s * (width / 2 + 0.028));
      g.add(led);
    }
    // Vạch đánh dấu vị trí xếp C4 trên mặt băng (viền mảnh).
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), new THREE.MeshBasicMaterial({
      color: '#3ddc84', transparent: true, opacity: 0.12, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(c4x, WORK_Y + 0.0006, zc);
    mark.name = 'outfeed:fillMark';
    g.add(mark);

    // Hộp cấp thùng rỗng đặt ngay trước đầu băng (nằm ngoài vùng Z4).
    const magW = 0.20;
    const magX = -0.23;
    g.add(box(magW, 0.30, 0.24, std('#2b3541', 0.5, 0.6), magX, WORK_Y + 0.15, zc, 'outfeed:cartonMagazine'));
    g.add(box(0.012, 0.09, 0.2, std('#b98b5e', 0, 0.9), magX + magW / 2 + 0.001, WORK_Y + 0.06, zc, 'outfeed:magazineSlot'));
    for (const s of [-1, 1]) {
      g.add(box(0.05, WORK_Y - FLOOR_Y - 0.01, 0.05, frameMat, magX, (WORK_Y - 0.01) / 2 + 0.005, zc + s * 0.095, 'outfeed:magazineLeg'));
    }
    // Máng trượt nối hộp với băng.
    g.add(box(0.09, 0.008, 0.18, std('#6b7785', 0.6, 0.4), -0.085, WORK_Y - 0.004, zc, 'outfeed:chute'));
  }

  /**
   * @param {import('../control/conveyorModel.js').OutfeedBelt} belt
   */
  update(belt) {
    this.beltTex.offset.x = -(belt.travelled / STRIPE_PITCH) % 1;
    this.sensorMat.color.set(belt.di14 ? '#3ddc84' : '#ff4d4f');
  }
}
