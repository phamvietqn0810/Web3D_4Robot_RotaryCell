// Kẹp 2 ngón của R2: mở 0.070 m / kẹp 0.060 m (TOOLING), kẹp nắp ở giữa độ dày, mang nắp như con của tool.
// Khung tool: +Z ra xa mặt bích; ngón di chuyển dọc ±X_tool (= dọc cạnh nắp); TCP tại giữa độ dày nắp (z = 0.12).
import { ToolBase } from './toolBase.js';
import { getMat, makeBox, makeCylinderZ } from '../robotBase.js';
import { TOOLING, PRODUCT } from '../../config.js';

const LENGTH = 0.12;
const FINGER_T = 0.008;     // bề dày ngón
const FINGER_START = 0.05;  // ngón bắt đầu sau thân kẹp

export class Gripper2F extends ToolBase {
  constructor() {
    super(LENGTH);
    const white = getMat('#e8edf3', 0.2, 0.4);
    const dark = getMat('#2b323b', 0.6, 0.45);
    const steel = getMat('#aab4c0', 0.85, 0.3);
    const g = this.group;
    g.name = 'gripper2f';
    g.add(makeCylinderZ(0.024, 0.008, dark));
    g.add(makeBox(0.09, 0.04, 0.042, white, [0, 0, 0.008 + 0.021]));              // thân kẹp
    g.add(makeBox(0.1, 0.012, 0.008, steel, [0, 0, FINGER_START - 0.004]));       // ray dẫn

    // Ngón: dài tới đáy nắp (TCP + nửa độ dày nắp) để chạm mép nắp tại khay.
    const tipZ = LENGTH + PRODUCT.lid.h / 2;
    const fingerLen = tipZ - FINGER_START;
    this.fingers = [-1, 1].map((s) => {
      const f = makeBox(FINGER_T, 0.03, fingerLen, steel, [0, 0, FINGER_START + fingerLen / 2]);
      f.userData.side = s;
      g.add(f);
      return f;
    });
    this.gap = TOOLING.fingerOpen;
    this._layout();
  }

  /** Ngón kẹp đi theo khe gap của model (mở 0.070 → khép 0.060). */
  update() {
    if (this.model && this.model.gap !== this.gap) {
      this.gap = this.model.gap;
      this._layout();
    }
  }

  _layout() {
    for (const f of this.fingers) f.position.x = f.userData.side * (this.gap / 2 + FINGER_T / 2);
  }
}
