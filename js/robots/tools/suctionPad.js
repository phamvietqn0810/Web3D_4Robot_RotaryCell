// Giác hút của R4 (6-DOF lớn): vòi xếp nếp + ống hút; hút thành phẩm (thân + nắp) ở Ô4, nhả vào 4 ô thùng.
// Khung tool: +Z ra xa mặt bích; TCP tại mặt giác (z = 0.18).
import { ToolBase } from './toolBase.js';
import { getMat, makeCylinderZ, makeCylinderAxis } from '../robotBase.js';

const LENGTH = 0.18;

export class SuctionPad extends ToolBase {
  constructor() {
    super(LENGTH);
    const dark = getMat('#262d36', 0.6, 0.45);
    const blue = getMat('#144a9c', 0.35, 0.4);
    const steel = getMat('#aab4c0', 0.85, 0.3);
    const rubber = getMat('#14171b', 0.05, 0.9);
    const g = this.group;
    g.name = 'suctionPad';
    g.add(makeCylinderZ(0.04, 0.01, dark));                                    // mặt bích
    g.add(makeCylinderZ(0.032, 0.06, blue, { z0: 0.01 }));                     // thân phân phối chân không
    g.add(makeCylinderZ(0.012, 0.04, steel, { z0: 0.07 }));                    // cổ
    // Vòi xếp nếp: 3 tầng nón loe dần về phía mặt giác (z = LENGTH).
    g.add(makeCylinderZ(0.016, 0.014, rubber, { z0: 0.11, radiusBottom: 0.012 }));
    g.add(makeCylinderZ(0.021, 0.014, rubber, { z0: 0.124, radiusBottom: 0.014 }));
    g.add(makeCylinderZ(0.026, 0.014, rubber, { z0: 0.138, radiusBottom: 0.018 }));
    g.add(makeCylinderZ(0.028, 0.028, rubber, { z0: 0.152, radiusBottom: 0.022 })); // miệng giác (< nửa bề ngang sản phẩm 0.03)
    g.add(makeCylinderAxis('x', 0.007, 0.05, steel, [0.04, 0, 0.04]));          // cút nối ống hút bên hông
  }

}
