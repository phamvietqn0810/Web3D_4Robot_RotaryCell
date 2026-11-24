// Thiết bị phụ trợ: thùng phế phẩm, khay cấp nắp (LP), đèn tháp, tủ PLC/HMI trang trí.
import * as THREE from 'three';
import { FIXTURES, WORK_Y, DECK_TOP_Y, FLOOR_Y } from '../config.js';
import { makeFlatLabel } from './labels.js';

function std(color, metalness = 0.4, roughness = 0.6, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
}

function box(w, h, d, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  return m;
}

/** Thùng phế phẩm hở: gốc nhóm tại tâm sàn thùng, y = mặt làm việc (vật tựa tại y = 0 cục bộ). */
export class RejectBin {
  constructor() {
    const { x, z, size, height } = FIXTURES.bin;
    this.group = new THREE.Group();
    this.group.name = 'RejectBin';
    this.group.position.set(x, WORK_Y, z);
    const mat = std('#7a2a2a', 0.2, 0.7);
    const t = 0.004;
    // Sàn dày 20 mm: đỉnh trùng mặt làm việc, đáy tựa lên bàn máy.
    this.group.add(box(size, WORK_Y - DECK_TOP_Y, size, mat, 0, -(WORK_Y - DECK_TOP_Y) / 2, 0, 'bin:floor'));
    this.group.add(box(size, height, t, mat, 0, height / 2, (size - t) / 2, 'bin:wall'));
    this.group.add(box(size, height, t, mat, 0, height / 2, -(size - t) / 2, 'bin:wall'));
    this.group.add(box(t, height, size - 2 * t, mat, (size - t) / 2, height / 2, 0, 'bin:wall'));
    this.group.add(box(t, height, size - 2 * t, mat, -(size - t) / 2, height / 2, 0, 'bin:wall'));
    const label = makeFlatLabel('REJECT', { w: 0.12, h: 0.035, color: '#ffb0b0' });
    label.position.set(0, DECK_TOP_Y - WORK_Y + 0.002, size / 2 + 0.03); // dán trên mặt bàn máy
    this.group.add(label);
  }
}

/** Khay/hộp cấp nắp: tấm đỡ có 4 trụ định vị; luôn trình một nắp tại LP (nạp vô hạn). */
export class LidMagazine {
  constructor() {
    const { x, z, size } = FIXTURES.lidMagazine;
    this.group = new THREE.Group();
    this.group.name = 'LidMagazine';
    this.group.position.set(x, WORK_Y, z);
    const plateH = WORK_Y - DECK_TOP_Y;
    this.group.add(box(size, plateH, size, std('#3a4654', 0.5, 0.5), 0, -plateH / 2, 0, 'magazine:plate'));
    const postMat = std('#9aa7b5', 0.7, 0.35);
    const o = 0.05; // trụ cách tâm 50 mm: chừa 20 mm mỗi bên cho ngón kẹp (mép nắp ở ±30 mm)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        this.group.add(box(0.008, 0.03, 0.008, postMat, sx * o, 0.015, sz * o, 'magazine:post'));
      }
    }
    const label = makeFlatLabel('LID', { w: 0.07, h: 0.03, color: '#8fb4ff' });
    label.position.set(0, DECK_TOP_Y - WORK_Y + 0.002, size / 2 + 0.03);
    this.group.add(label);
  }
}

/** Đèn tháp 3 màu: xanh / vàng / đỏ. */
export class TowerLight {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'TowerLight';
    this.group.position.set(-1.22, DECK_TOP_Y, -0.85);
    this.group.add(box(0.08, 0.01, 0.08, std('#2a323c', 0.6, 0.4), 0, 0.005, 0, 'tower:base'));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 16), std('#9aa7b5', 0.8, 0.3));
    pole.position.y = 0.2;
    pole.castShadow = true;
    this.group.add(pole);

    this.lamps = {};
    const defs = [['green', '#2ecc71', 0.42], ['yellow', '#ffb020', 0.465], ['red', '#ff4d4f', 0.51]];
    for (const [name, color, y] of defs) {
      const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.08, roughness: 0.3, metalness: 0.1 });
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 24), m);
      lamp.position.y = y;
      lamp.name = `tower:${name}`;
      this.group.add(lamp);
      this.lamps[name] = m;
    }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.012, 24), std('#2a323c', 0.6, 0.4));
    cap.position.y = 0.546;
    this.group.add(cap);
  }

  /** @param {{green?:boolean,yellow?:boolean,red?:boolean}} s */
  set(s) {
    for (const k of Object.keys(this.lamps)) this.lamps[k].emissiveIntensity = s[k] ? 2.2 : 0.08;
  }
}

/** Tủ điều khiển PLC/HMI trang trí, đặt ngoài vùng làm việc, đứng trên sàn. */
export class Cabinet {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'Cabinet';
    const w = 0.45; const h = 1.5; const d = 0.6;
    this.group.position.set(-1.75, FLOOR_Y + h / 2, -0.80);
    this.group.add(box(w, h, d, std('#2a3340', 0.4, 0.6), 0, 0, 0, 'cabinet:body'));
    this.group.add(box(w - 0.04, h - 0.1, 0.006, std('#323d4b', 0.4, 0.5), 0, 0, d / 2 + 0.003, 'cabinet:door'));
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.15),
      new THREE.MeshBasicMaterial({ color: '#0f3a2a' }),
    );
    screen.position.set(0, 0.25, d / 2 + 0.008);
    screen.name = 'cabinet:screen';
    this.group.add(screen);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), new THREE.MeshBasicMaterial({ color: '#3ddc84' }));
    label.position.set(-0.1, 0.1, d / 2 + 0.008);
    this.group.add(label);
  }
}

export class Fixtures {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'Fixtures';
    this.bin = new RejectBin();
    this.magazine = new LidMagazine();
    this.tower = new TowerLight();
    this.cabinet = new Cabinet();
    this.group.add(this.bin.group, this.magazine.group, this.tower.group, this.cabinet.group);
  }
}
