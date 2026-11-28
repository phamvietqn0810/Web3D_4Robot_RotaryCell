// Robot 1 — SCARA 4-DOF (Z-up, Base Frame). Mesh bám đúng FK của scaraKin.js:
//   x = L1·cos J1 + L2·cos(J1+J2) · y = L1·sin J1 + L2·sin(J1+J2) · z_TCP = armPlaneH − toolLength − J3
// Chuỗi nhóm: j1 (xoay Z) → j2 (xoay Z, tại L1) → j4 (xoay Z, tại L2) → carriage (tịnh tiến Z = armPlaneH − J3) → tool.
import * as THREE from 'three';
import { RobotBase, getMat, makeCylinderZ, makeBox, meshesUnder } from './robotBase.js';

// Cao độ các lớp (m, so với mặt làm việc). Link 2 nằm TRÊN link 1; đáy link 2 = armPlaneH.
const BASE_H = 0.03;
const COLUMN_TOP = 0.175;
const LINK1_H = 0.045;     // link 1: 0.175 → 0.22
const LINK2_H = 0.045;     // link 2: 0.22 → 0.265
const HOUSING_TOP = 0.285; // đỉnh vỏ quill — giữ ≤ 0.30 để đỉnh hộp bao ≤ Y = 1.10 (dưới ống kính camera 1.25)

export class Scara4 extends RobotBase {
  constructor(id = 'R1', mount = null) {
    super(id, mount);
  }

  _build() {
    const { spec, color, accent, baseRadius } = this.cfg;
    const { L1, L2, armPlaneH } = spec;
    const white = getMat(color, 0.25, 0.4);
    const orange = getMat(accent, 0.3, 0.4);
    const dark = getMat('#2b323b', 0.6, 0.45);
    const steel = getMat('#aab4c0', 0.85, 0.3);

    // Phần tĩnh: đĩa đế + cột.
    this.rig.add(makeCylinderZ(baseRadius, BASE_H, dark));
    this.rig.add(makeCylinderZ(0.045, COLUMN_TOP - BASE_H, white, { z0: BASE_H }));

    // J1: moay-ơ + link 1.
    this.j1 = new THREE.Group();
    this.j1.name = 'scara:j1';
    this.rig.add(this.j1);
    this.j1.add(makeCylinderZ(0.052, armPlaneH - COLUMN_TOP, white, { z0: COLUMN_TOP }));
    this.j1.add(makeCylinderZ(0.054, 0.012, orange, { z0: COLUMN_TOP }));
    this.j1.add(makeBox(L1, 0.075, LINK1_H, white, [L1 / 2, 0, COLUMN_TOP + LINK1_H / 2]));
    this.j1.add(makeCylinderZ(0.0375, armPlaneH - COLUMN_TOP, white, { z0: COLUMN_TOP }).translateX(L1));

    // J2: link 2 nằm trên link 1.
    this.j2 = new THREE.Group();
    this.j2.name = 'scara:j2';
    this.j2.position.x = L1;
    this.j1.add(this.j2);
    this.j2.add(makeCylinderZ(0.042, LINK2_H, orange, { z0: armPlaneH }));
    this.j2.add(makeBox(L2, 0.07, LINK2_H, white, [L2 / 2, 0, armPlaneH + LINK2_H / 2]));

    // Quill: vỏ quay J4 tại cuối link 2, trục tịnh tiến J3.
    this.quillAxis = new THREE.Group();
    this.quillAxis.position.x = L2;
    this.j2.add(this.quillAxis);
    this.quillAxis.add(makeCylinderZ(0.038, LINK2_H, white, { z0: armPlaneH }));
    this.quillAxis.add(makeCylinderZ(0.03, HOUSING_TOP - armPlaneH - LINK2_H, orange, { z0: armPlaneH + LINK2_H }));

    this.j4 = new THREE.Group();
    this.j4.name = 'scara:j4';
    this.quillAxis.add(this.j4);

    this.carriage = new THREE.Group();       // đầu dưới quill: z = armPlaneH − J3
    this.carriage.name = 'scara:carriage';
    this.j4.add(this.carriage);
    // Trục quill: gốc tại đầu dưới carriage, vươn LÊN (J3 + 0.03) để luôn chui vào vỏ.
    const shaftGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 20);
    shaftGeo.rotateX(Math.PI / 2);
    shaftGeo.translate(0, 0, 0.5);
    this.shaft = new THREE.Mesh(shaftGeo, steel);
    this.shaft.castShadow = true;
    this.carriage.add(this.shaft);

    // Khung tool: +Z_tool hướng xuống (−Z_zup) ⇒ xoay π quanh X.
    this.toolMount.rotation.x = Math.PI;
    this.carriage.add(this.toolMount);
  }

  _jointLinks() {
    return [
      meshesUnder(this.j1, [this.j2]),                       // khâu 1
      meshesUnder(this.j2, [this.j4]),                       // khâu 2 + vỏ quill
      meshesUnder(this.carriage, [this.toolMount]),          // J3: trục quill tịnh tiến
      meshesUnder(this.toolMount, [this.tcpObject]),         // J4: đầu hút xoay
    ];
  }

  _apply(q) {
    this.j1.rotation.z = q[0];
    this.j2.rotation.z = q[1];
    this.j4.rotation.z = q[3];
    this.carriage.position.z = this.cfg.spec.armPlaneH - q[2];
    this.shaft.scale.z = q[2] + 0.03;
  }

  /**
   * Khung vật trong khung tool (X_tool = X_zup, Y_tool = −Y_zup, Z_tool = −Z_zup):
   * X vật = X_zup, Y vật (lên) = Z_zup = −Z_tool, Z vật = −Y_zup = Y_tool.
   */
  _anchorBasis() {
    return [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)];
  }
}
