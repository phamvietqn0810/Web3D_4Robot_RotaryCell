// Đường quỹ đạo dự kiến của job trong cảnh 3D (View): đoạn hợp lệ màu xanh, đoạn vượt vùng / lỗi IK màu đỏ, chấm tại
// điểm cuối mỗi đoạn. Chỉ ĐỌC PreviewModel; dựng lại geometry khi bản quỹ đạo đổi (4 draw call, không đổ bóng).
import * as THREE from 'three';
import { ROBOTS, PREVIEW, bfToWorld } from '../config.js';
import { MM } from '../utils/math.js';

const DOT_SIZE = 0.012;      // m

export class PathPreviewView {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'pathPreview';
    this.group.visible = false;
    const make = (color) => {
      const line = new THREE.LineSegments(new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }));
      const dots = new THREE.Points(new THREE.BufferGeometry(),
        new THREE.PointsMaterial({ color, size: DOT_SIZE, depthTest: false, transparent: true }));
      for (const o of [line, dots]) {
        o.renderOrder = 5;
        o.frustumCulled = false;
        this.group.add(o);
      }
      return { line, dots };
    };
    this.ok = make(PREVIEW.COLOR_OK);
    this.bad = make(PREVIEW.COLOR_BAD);
    this._version = -1;
  }

  /** @param {import('../control/teach/previewModel.js').PreviewModel} preview */
  sync(preview) {
    if (preview.planVersion === this._version) return;
    this._version = preview.planVersion;
    const { plan } = preview;
    this.group.visible = !!plan;
    if (!plan) return;
    const cfg = ROBOTS[preview.robotId];
    const buckets = { ok: { line: [], dots: [] }, bad: { line: [], dots: [] } };
    for (const seg of plan.segments) {
      const out = seg.ok ? buckets.ok : buckets.bad;
      let prev = null;
      for (let i = 0; i < seg.points.length; i += 3) {
        const w = bfToWorld(cfg, seg.points[i] / MM, seg.points[i + 1] / MM, seg.points[i + 2] / MM);
        if (prev) out.line.push(prev.x, prev.y, prev.z, w.x, w.y, w.z);
        prev = w;
      }
      if (prev) out.dots.push(prev.x, prev.y, prev.z);
    }
    for (const key of ['ok', 'bad']) {
      for (const part of ['line', 'dots']) this._fill(this[key][part], buckets[key][part]);
    }
  }

  _fill(object, values) {
    object.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
    object.geometry = g;
    object.visible = values.length > 0;
  }
}
