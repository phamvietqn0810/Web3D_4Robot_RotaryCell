// Lớp debug: 4 vùng AABB an toàn của TCP (CLAUDE.md §4.9), marker đích chuẩn (xanh) và HOME (vàng).
// Chỉ hiện khi ?debug=1 hoặc nhấn phím Z.
import * as THREE from 'three';
import {
  ZONES, ROBOT_IDS, ROBOTS, PALETTE, WORK_Y, workPoints, homePoint, worldToBf,
} from '../config.js';
import { MM } from '../utils/coords.js';
import { makeFlatLabel } from './labels.js';

export class ZoneOverlay {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'ZoneOverlay';
    this.group.visible = false;
    this._lines = [];
    this._build();
  }

  _build() {
    // ── Vùng AABB ──
    for (const z of ZONES) {
      const w = z.xMax - z.xMin;
      const h = z.yMax - z.yMin;
      const d = z.zMax - z.zMin;
      const color = PALETTE.zones[z.id];
      const geo = new THREE.BoxGeometry(w, h, d);
      const cx = (z.xMin + z.xMax) / 2;
      const cy = (z.yMin + z.yMax) / 2;
      const cz = (z.zMin + z.zMax) / 2;

      const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.09, depthWrite: false,
      }));
      fill.position.set(cx, cy, cz);
      fill.name = `zone:${z.id}`;
      fill.renderOrder = 1;
      this.group.add(fill);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }),
      );
      edges.position.copy(fill.position);
      this.group.add(edges);

      const label = makeFlatLabel(`${z.id} · ${z.robot}`, { w: 0.2, h: 0.045, color });
      label.position.set(cx, WORK_Y + 0.004, z.zMin + 0.035);
      this.group.add(label);

      this._lines.push(
        `${z.id} (${z.robot}): x[${z.xMin.toFixed(2)}, ${z.xMax.toFixed(2)}]  z[${z.zMin.toFixed(2)}, ${z.zMax.toFixed(2)}]`,
      );
    }

    // ── Marker đích chuẩn & HOME ──
    const sphere = new THREE.SphereGeometry(0.007, 12, 8);
    const ringGeo = new THREE.RingGeometry(0.014, 0.019, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const goodMat = new THREE.MeshBasicMaterial({ color: PALETTE.marker, depthTest: false });
    const homeMat = new THREE.MeshBasicMaterial({ color: PALETTE.markerHome, depthTest: false });

    const addMarker = (x, y, z, mat, name) => {
      const m = new THREE.Mesh(sphere, mat);
      m.position.set(x, y, z);
      m.renderOrder = 5;
      m.name = name;
      this.group.add(m);
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.set(x, WORK_Y + 0.0015, z);
      ring.renderOrder = 5;
      this.group.add(ring);
    };

    for (const id of ROBOT_IDS) {
      for (const p of workPoints(id)) {
        const y = WORK_Y + p.zBF_mm * MM;
        addMarker(p.x, y, p.z, goodMat, `target:${id}:${p.id}`);
        const bf = worldToBf(id, p.x, y, p.z);
        this._lines.push(
          `${id}:${p.id.padEnd(3)} T(${p.x.toFixed(3)}, ${y.toFixed(3)}, ${p.z.toFixed(3)})  BF(${bf.x_mm.toFixed(1)}, ${bf.y_mm.toFixed(1)}, ${bf.z_mm.toFixed(0)})`,
        );
      }
      const h = homePoint(id);
      addMarker(h.x, h.y, h.z, homeMat, `home:${id}`);
      const home = ROBOTS[id].home_mm;
      this._lines.push(
        `${id}:HOME T(${h.x.toFixed(3)}, ${h.y.toFixed(3)}, ${h.z.toFixed(3)})  BF(${home.x}, ${home.y}, ${home.z})`,
      );
    }
  }

  setVisible(v) {
    this.group.visible = v;
  }

  toggle() {
    this.group.visible = !this.group.visible;
    return this.group.visible;
  }

  get visible() {
    return this.group.visible;
  }

  /** Các dòng mô tả vùng/điểm (đưa lên bảng debug để đối chiếu số). */
  describe() {
    return this._lines;
  }
}
