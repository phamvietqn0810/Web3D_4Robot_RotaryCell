// Đầu vít/laser của R3: mũi vít quay + tia laser mảnh phát sáng + tia lửa tại TCP, CHỈ khi OT#(2) bật.
// Khung tool: +Z ra xa mặt bích; TCP tại đầu mũi vít (z = 0.12), tia laser dài 10 mm xuống mặt nắp.
import * as THREE from 'three';
import { ToolBase } from './toolBase.js';
import { getMat, makeCylinderZ, makeBox } from '../robotBase.js';
import { TOOLING } from '../../config.js';

const LENGTH = 0.12;
const BEAM_LEN = 0.010;    // m — TCP cách mặt nắp 10 mm (CLAUDE.md §4.7)
const SPARK_COUNT = 6;

export class ScrewLaserHead extends ToolBase {
  constructor() {
    super(LENGTH);
    const white = getMat('#e8edf3', 0.2, 0.4);
    const blue = getMat('#1e6fd9', 0.35, 0.4);
    const dark = getMat('#2b323b', 0.6, 0.45);
    const steel = getMat('#aab4c0', 0.85, 0.3);
    const g = this.group;
    g.name = 'screwLaserHead';
    g.add(makeCylinderZ(0.024, 0.008, dark));
    g.add(makeCylinderZ(0.026, 0.05, white, { z0: 0.008 }));                 // động cơ
    g.add(makeCylinderZ(0.027, 0.01, blue, { z0: 0.03 }));                   // vòng màu
    g.add(makeBox(0.014, 0.02, 0.03, dark, [0.03, 0, 0.075]));               // module phát laser bên hông

    // Mũi vít quay (gồm trục + 2 cánh để nhìn thấy chuyển động quay).
    this.spindle = new THREE.Group();
    this.spindle.position.z = 0.058;
    this.spindle.add(makeCylinderZ(0.012, 0.03, steel));
    this.spindle.add(makeCylinderZ(0.004, LENGTH - 0.088, steel, { z0: 0.03 }));
    this.spindle.add(makeBox(0.02, 0.003, 0.012, steel, [0, 0, 0.034]));
    g.add(this.spindle);

    // Tia laser: trụ phát sáng dài BEAM_LEN từ TCP hướng ra ngoài (xuống mặt nắp).
    this.beam = makeCylinderZ(0.0012, BEAM_LEN, new THREE.MeshBasicMaterial({ color: '#ff3b3b' }), { z0: LENGTH, segments: 8 });
    this.beam.castShadow = false;
    this.beam.visible = false;
    g.add(this.beam);

    // Tia lửa: vài hạt nhỏ phát sáng nhấp nháy quanh điểm chạm.
    const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffd24a' });
    const sparkGeo = new THREE.SphereGeometry(0.0013, 6, 4);
    this.sparks = [];
    for (let i = 0; i < SPARK_COUNT; i++) {
      const s = new THREE.Mesh(sparkGeo, sparkMat);
      s.visible = false;
      g.add(s);
      this.sparks.push(s);
    }
    this._t = 0;
  }

  /**
   * Theo OT#(2) của model: tia laser + tia lửa CHỈ hiện khi bật; mũi vít quay.
   * @param {number} [dt] dt thực của khung (s) — chỉ dùng cho hoạt hình trang trí
   */
  update(dt = 0) {
    const on = !!this.model && this.model.out2;
    if (on !== this.beam.visible) {
      this.beam.visible = on;
      for (const s of this.sparks) s.visible = on;
    }
    if (!on) return;
    this._t += dt;
    this.spindle.rotation.z += TOOLING.screwSpinRate * dt;
    // Hạt lửa bay ngắn quanh điểm chạm (xác định theo thời gian, không dùng ngẫu nhiên).
    for (let i = 0; i < this.sparks.length; i++) {
      const ph = (this._t * 9 + i * 0.37) % 1;
      const ang = i * 2.399 + Math.floor(this._t * 9 + i * 0.37) * 1.7;
      const r = 0.002 + ph * 0.012;
      this.sparks[i].position.set(Math.cos(ang) * r, Math.sin(ang) * r, LENGTH + BEAM_LEN - ph * 0.004);
      this.sparks[i].scale.setScalar(1 - ph * 0.7);
    }
  }
}