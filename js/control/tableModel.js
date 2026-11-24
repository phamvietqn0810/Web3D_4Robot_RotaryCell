// Mô hình mâm xoay (Model thuần, không THREE/DOM): góc quay, index 90° CW, ánh xạ nest ↔ trạm.
// View (scene/rotaryTable.js) chỉ đọc `angle` để xoay mesh. Quy ước (CLAUDE.md §3.4):
//   angle = rotor.rotation.y (rad); mỗi lần index giảm π/2; nest j ban đầu ở trạm j, sau n lần ở trạm (j + n) mod 4.
import { TABLE, STATIONS, TIMING, WORK_Y } from '../config.js';
import { easeCosine } from '../utils/math.js';
import { EventBus } from '../utils/eventBus.js';

const N = TABLE.stationsCount;

export class TableModel {
  constructor() {
    this.events = new EventBus();   // 'indexStart', 'indexed'
    this.count = 0;                 // số lần index ĐÃ HOÀN TẤT
    this.moving = false;
    this.angle = 0;                 // rad quanh +Y
    this.duration = TIMING.T_INDEX;
    this._from = 0;
    this._to = 0;
    this._t = 0;
    /** Toạ độ nest j so với tâm mâm lúc đứng yên ở index 0 (m). */
    this._local = STATIONS.map((s) => ({ x: s.x - TABLE.cx, z: s.z - TABLE.cz }));
  }

  get isMoving() {
    return this.moving;
  }

  /** Bắt đầu index 90° (Tây → Bắc → Đông → Nam). @returns {boolean} false nếu đang quay */
  index() {
    if (this.moving) return false;
    this._from = this.angle;
    this._to = this._from - TABLE.indexAngle;
    this._t = 0;
    this.moving = true;
    this.events.emit('indexStart', { count: this.count });
    return true;
  }

  /** Tiến dt_sim (s). Kết thúc index snap về đúng bội của π/2 (không tích lũy sai số). */
  update(dt) {
    if (!this.moving) return;
    this._t += dt;
    if (this._t >= this.duration) {
      this.count++;
      const k = this.count % N;
      this.angle = k === 0 ? 0 : -k * TABLE.indexAngle;
      this.moving = false;
      this.events.emit('indexed', { count: this.count });
      return;
    }
    this.angle = this._from + (this._to - this._from) * easeCosine(this._t / this.duration);
  }

  /** Chỉ số trạm (0…3) mà nest j đang đứng (có nghĩa khi !moving). */
  stationOfNest(j) {
    return (j + this.count) % N;
  }

  /** Chỉ số nest (0…3) đang đứng ở trạm s (0…3). */
  nestAtStation(s) {
    return (((s - this.count) % N) + N) % N;
  }

  /** Toạ độ thế giới (Three, m) của tâm nest j — giải tích từ góc quay (không cần cập nhật ma trận cảnh). */
  nestWorld(j, out = {}) {
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    const n = this._local[j];
    out.x = TABLE.cx + n.x * c + n.z * s;
    out.y = WORK_Y;
    out.z = TABLE.cz - n.x * s + n.z * c;
    return out;
  }
}
