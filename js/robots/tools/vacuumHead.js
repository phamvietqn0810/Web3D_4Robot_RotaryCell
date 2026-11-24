// Đầu hút chân không của R1 (SCARA): hút thân vỏ từ băng tải, nhả vào nest / thùng phế.
// Khung tool: +Z ra xa mặt bích; TCP tại mặt đệm cao su (z = 0.07).
import { ToolBase } from './toolBase.js';
import { getMat, makeCylinderZ, makeCylinderAxis } from '../robotBase.js';

const LENGTH = 0.07;

export class VacuumHead extends ToolBase {
  constructor() {
    super(LENGTH);
    const dark = getMat('#2b323b', 0.6, 0.45);
    const steel = getMat('#aab4c0', 0.85, 0.3);
    const orange = getMat('#ff7a1a', 0.3, 0.4);
    const rubber = getMat('#14171b', 0.05, 0.9);
    const g = this.group;
    g.name = 'vacuumHead';
    g.add(makeCylinderZ(0.02, 0.008, dark));                                    // mặt bích
    g.add(makeCylinderZ(0.011, 0.027, steel, { z0: 0.008 }));                   // cổ
    g.add(makeCylinderZ(0.02, 0.023, orange, { z0: 0.035 }));                   // thân
    g.add(makeCylinderZ(0.026, 0.012, rubber, { z0: 0.058, radiusBottom: 0.014 })); // đệm cao su loe ra
    const nipple = makeCylinderAxis('x', 0.005, 0.02, steel, [0.026, 0, 0.045]);  // cút nối ống hút
    g.add(nipple);
  }

}
