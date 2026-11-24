// Lớp nền mesh đầu công tác (View). Khung tool: gốc tại mặt bích, +Z hướng RA XA mặt bích, TCP tại z = length.
// Logic hút/kẹp/snap nằm ở control/toolModel.js; view chỉ đọc trạng thái của model (out1/out2/gap) để hoạt hình.
import * as THREE from 'three';

export class ToolBase {
  /** @param {number} length chiều dài từ mặt bích tới TCP (m) — phải khớp spec.toolLength */
  constructor(length) {
    this.group = new THREE.Group();
    this.group.name = 'tool';
    this.length = length;
    /** @type {import('../../control/toolModel.js').ToolModel|null} */
    this.model = null;
  }

  /** Nối với ToolModel của YRC. */
  bind(model) {
    this.model = model;
  }

  /** Hoạt hình theo trạng thái model; gọi mỗi khung với dt thực của khung (s) — chỉ để trang trí. */
  update() {}
}
