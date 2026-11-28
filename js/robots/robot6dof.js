// Robot 6-DOF dùng chung cho R2/R3 (MotoMINI-like) và R4 (cỡ lớn), tham số hóa theo `spec`.
// Chuỗi nhóm khớp đúng công thức FK của sixDofKin.js (CLAUDE.md §3.3, pose 0 = cánh tay trên thẳng đứng):
//   Rz(J1)·Tz(d1)·Ry(J2)·Tz(a2)·Ry(J3)·Tx(d4)·Rx(J4)·Ry(J5)·Rx(J6)·Tx(d6 + tool)
import * as THREE from 'three';
import { RobotBase, getMat, makeCylinderZ, makeCylinderAxis, makeBox, meshesUnder } from './robotBase.js';

export class Robot6Dof extends RobotBase {
  constructor(id, mount = null) {
    super(id, mount);
  }

  _build() {
    const { spec, color, accent, baseRadius } = this.cfg;
    const { d1, a2, d4, d6 } = spec;
    const k = a2 / 0.26;                      // hệ số tỉ lệ so với MotoMINI (R4 ≈ 1.73)
    const body = getMat(color, 0.35, 0.4);
    const white = getMat(accent, 0.2, 0.4);
    const dark = getMat('#262d36', 0.6, 0.45);
    const steel = getMat('#aab4c0', 0.85, 0.3);
    const wr = baseRadius * 0.82;             // bán kính thân xoay J1

    // Phần tĩnh: đĩa đế.
    this.rig.add(makeCylinderZ(baseRadius, 0.025, dark));

    // J1: thân xoay + cụm vai (trục J2 ngang theo Y).
    this.g1 = new THREE.Group();
    this.g1.name = `${this.id}:J1`;
    this.rig.add(this.g1);
    this.g1.add(makeCylinderZ(wr, d1 - 0.025, body, { z0: 0.025 }));
    this.g1.add(makeCylinderZ(wr * 1.02, 0.012, white, { z0: 0.025 }));

    this.g2 = new THREE.Group();
    this.g2.name = `${this.id}:J2`;
    this.g2.position.z = d1;
    this.g1.add(this.g2);
    this.g2.add(makeCylinderAxis('y', wr * 0.95, wr * 2.3, body));
    this.g2.add(makeCylinderAxis('y', wr * 0.55, wr * 2.5, white));
    // Cánh tay trên: hộp dọc trục Z (0 → a2) bám trục khớp.
    this.g2.add(makeBox(0.075 * k, 0.07 * k, a2, body, [0, 0, a2 / 2]));

    // J3: khuỷu + cẳng tay (dọc +X).
    this.g3 = new THREE.Group();
    this.g3.name = `${this.id}:J3`;
    this.g3.position.z = a2;
    this.g2.add(this.g3);
    this.g3.add(makeCylinderAxis('y', 0.042 * k, 0.1 * k, body));
    this.g3.add(makeCylinderAxis('y', 0.026 * k, 0.115 * k, white));
    this.g3.add(makeBox(d4, 0.06 * k, 0.06 * k, body, [d4 / 2, 0, 0]));

    // J4: cổ tay cuộn (dọc +X) tại cuối cẳng tay.
    this.g4 = new THREE.Group();
    this.g4.name = `${this.id}:J4`;
    this.g4.position.x = d4;
    this.g3.add(this.g4);
    this.g4.add(makeCylinderAxis('x', 0.032 * k, 0.07 * k, white, [0.015 * k, 0, 0]));

    // J5: cổ tay gập (trục Y).
    this.g5 = new THREE.Group();
    this.g5.name = `${this.id}:J5`;
    this.g4.add(this.g5);
    this.g5.add(makeCylinderAxis('y', 0.034 * k, 0.075 * k, body));

    // J6: mặt bích (dọc +X) dài d6.
    this.g6 = new THREE.Group();
    this.g6.name = `${this.id}:J6`;
    this.g5.add(this.g6);
    this.g6.add(makeCylinderAxis('x', 0.024 * k, d6, steel, [d6 / 2, 0, 0]));
    this.g6.add(makeCylinderAxis('x', 0.03 * k, 0.006, white, [d6, 0, 0]));

    // Khung tool: gốc tại mặt bích (x = d6), +Z_tool trùng +X_g6 ⇒ xoay Y +90°.
    this.toolMount.position.x = d6;
    this.toolMount.rotation.y = Math.PI / 2;
    this.g6.add(this.toolMount);
  }

  _jointLinks() {
    const g = [this.g1, this.g2, this.g3, this.g4, this.g5, this.g6];
    // Khâu k = mesh dưới nhóm Jk nhưng không thuộc nhóm J(k+1); J6 gồm mặt bích + tool (trừ điểm giữ vật ở TCP).
    return g.map((group, i) => meshesUnder(group, [g[i + 1] || this.tcpObject]));
  }

  _apply(q) {
    this.g1.rotation.z = q[0];
    this.g2.rotation.y = q[1];
    this.g3.rotation.y = q[2];
    this.g4.rotation.x = q[3];
    this.g5.rotation.y = q[4];
    this.g6.rotation.x = q[5];
  }

  /**
   * Khung vật trong khung tool. Tool = Ry(90°) trên g6: X_tool = −Z_g6, Y_tool = Y_g6, Z_tool = X_g6.
   * Tool-down: X vật = Z_g6 (cột 2 của R, hướng yaw) = −X_tool; Y vật (lên) = −Z_tool; Z vật = −Y_tool.
   */
  _anchorBasis() {
    return [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0)];
  }
}
