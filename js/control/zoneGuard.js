// Giám sát vùng làm việc (CLAUDE.md §5.2): TCP của mỗi robot chỉ được ở trong AABB vùng của mình (§4.9).
// Mỗi bước mô phỏng gọi check(); vi phạm ⇒ ghi log + gọi onViolation (PLC chốt E-Stop + báo `ZONE VIOLATION`).
import { ROBOT_IDS, zoneOf } from '../config.js';

const EPS = 1e-6;
const LOG_MAX = 100;

export class ZoneGuard {
  /**
   * @param {Object<string,import('./yrc.js').YRC>} yrcs
   * @param {(msg:string)=>void} [onViolation]
   */
  constructor(yrcs, onViolation = null) {
    this.yrcs = yrcs;
    this.onViolation = onViolation;
    this.count = 0;               // tổng số bước vi phạm
    this.log = [];                // { t, robot, x, y, z } — vi phạm gần nhất (tối đa LOG_MAX)
    this._zones = ROBOT_IDS.map((id) => ({ id, zone: zoneOf(id) }));
    this._p = { x: 0, y: 0, z: 0 };
  }

  /** @param {number} t thời gian mô phỏng (s) */
  check(t) {
    for (const { id, zone } of this._zones) {
      const p = this.yrcs[id].getTcpWorld(this._p);
      const bad = p.x < zone.xMin - EPS || p.x > zone.xMax + EPS || p.z < zone.zMin - EPS || p.z > zone.zMax + EPS
        || p.y < zone.yMin - EPS || p.y > zone.yMax + EPS;
      if (!bad) continue;
      this.count++;
      this.log.push({ t, robot: id, x: p.x, y: p.y, z: p.z });
      if (this.log.length > LOG_MAX) this.log.shift();
      if (this.onViolation) this.onViolation(`ZONE VIOLATION ${id} (${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)})`);
    }
  }
}
