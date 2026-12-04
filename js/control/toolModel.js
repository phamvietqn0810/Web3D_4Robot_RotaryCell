// Đầu công tác ở mức Model (không THREE/DOM): OT#(1) hút/kẹp, OT#(2) vít/laser, giữ & thả vật.
// Giữ vật chỉ khi OT#(1) bật VÀ TCP cách điểm giữ chuẩn ≤ pickTol; tắt OT#(1) ⇒ thả, snap vào Receptacle (≤ snapRadius).
// View (robots/tools/*) chỉ đọc `out1/out2/gap/held`; vật đang giữ được ProductViews gắn vào điểm giữ của robot.
import { PRODUCT, TOOLING, ROBOT_IDS } from '../config.js';
import { OWNER, verdictNG } from './cellModel.js';
import { beltPose } from '../vision/poseModel.js';
import { EventBus } from '../utils/eventBus.js';

/** Loại tool theo robot. */
export const TOOL_KIND = Object.freeze({ R1: 'vacuum', R2: 'gripper', R3: 'screw', R4: 'suction' });

/** Khoảng từ TCP xuống đáy vật khi giữ (m): nắp giữ giữa độ dày; thân/thành phẩm giữ mặt trên. */
export function holdDrop(p) {
  if (p.kind === 'lid') return PRODUCT.lid.h / 2;
  return PRODUCT.body.h + (p.lidId ? PRODUCT.lid.h : 0);
}

const SCREW_MIN_TIME = 1.0;   // s — OT#(2) bật ≥ 1 s mới tính là đã siết xong
const SCREW_RADIUS = 0.05;    // m — thân trong nest cách TCP (XZ) trong bán kính này là thân đang được siết

export class ToolModel {
  /**
   * @param {string} robotId 'R1'…'R4'
   * @param {import('./cellLogic.js').CellLogic} cell
   * @param {(out:{x:number,y:number,z:number})=>object} tcpFn ghi toạ độ TCP thế giới vào `out`
   */
  constructor(robotId, cell, tcpFn, yawFn = () => 0) {
    if (!ROBOT_IDS.includes(robotId)) throw new Error(`Robot không tồn tại: ${robotId}`);
    this.id = robotId;
    this.kind = TOOL_KIND[robotId];
    this.cell = cell;
    this.tcpFn = tcpFn;
    this.yawFn = yawFn;                      // () => yaw đầu công tác trong Robot World (rad)
    this.out1 = false;                       // OT#(1): hút / kẹp
    this.out2 = false;                       // OT#(2): vít / laser
    this.gap = TOOLING.fingerOpen;           // m — khe 2 ngón (chỉ kẹp)
    this.held = null;                        // sản phẩm đang giữ
    this.lastSnap = 0;                       // m — khoảng dịch của lần thả gần nhất (vật → toạ độ chuẩn)
    this.events = new EventBus();            // 'grabbed', 'released', 'dropFault'
    this._tcp = { x: 0, y: 0, z: 0 };
    this._pose = { x: 0, z: 0, yaw: 0 };
    this._screwT = 0;
  }

  holdDrop(p) {
    return holdDrop(p);
  }

  /** Vật này tool có gắp được không. */
  canPick(p) {
    switch (this.kind) {
      case 'vacuum': return p.kind === 'body' && p.owner.kind === OWNER.ON_BELT;
      case 'gripper': return p.kind === 'lid' && p.owner.kind === OWNER.IN_MAGAZINE;
      case 'suction': return p.kind === 'body' && p.owner.kind === OWNER.IN_NEST && !!p.lidId;
      default: return false;
    }
  }

  /** Chỉ giữ chắc sau khi ngón kẹp đã khép xong. */
  grabReady() {
    return this.kind !== 'gripper' || this.gap <= TOOLING.fingerClosed + 1e-9;
  }

  get isHolding() {
    return this.held !== null;
  }

  /** Ghi OT#(n): 1 = hút/kẹp, 2 = công cụ phụ. Tắt OT#(1) khi đang giữ ⇒ thả (snap). */
  setOutput(n, on) {
    if (n === 1) {
      if (on === this.out1) return;
      this.out1 = on;
      if (!on && this.held) this._release();
    } else if (n === 2) {
      if (on === this.out2) return;
      this.out2 = on;
      if (on) this._screwT = 0;
      else if (this.kind === 'screw') this._finishScrew();
    }
  }

  /** Tiến mô phỏng dt_sim (s). */
  update(dt) {
    if (this.kind === 'gripper') {
      const target = this.out1 ? TOOLING.fingerClosed : TOOLING.fingerOpen;
      const step = TOOLING.fingerSpeed * dt;
      const d = target - this.gap;
      this.gap = Math.abs(d) <= step ? target : this.gap + Math.sign(d) * step;
    }
    if (this.out2) this._screwT += dt;
    if (this.out1 && !this.held && this.grabReady()) this._tryGrab();
  }

  _tryGrab() {
    const tcp = this.tcpFn(this._tcp);
    const p = this.cell.findPickable(this, tcp);
    if (!p) return;
    // Thân gắp từ băng: nhớ nó lệch yaw bao nhiêu so với đầu hút (View vẽ đúng, và nắn thẳng khi đặt).
    const gripYaw = p.owner.kind === OWNER.ON_BELT ? beltPose(p, this._pose).yaw - this.yawFn() : 0;
    this.cell.model.transfer(p.id, OWNER.IN_TOOL, { tool: this.id });
    p.gripYaw = Math.abs(gripYaw) < 1e-9 ? 0 : Math.atan2(Math.sin(gripYaw), Math.cos(gripYaw));
    this.held = p;
    this.events.emit('grabbed', { id: p.id });
  }

  /** Thả: tìm Receptacle trong bán kính snap, chuyển chủ trong model (vật hiện đúng toạ độ chuẩn nhờ View). */
  _release() {
    const p = this.held;
    this.held = null;
    p.gripYaw = 0;
    const tcp = this.tcpFn(this._tcp);
    const origin = { x: tcp.x, y: tcp.y - holdDrop(p), z: tcp.z };
    const rec = this.cell.findReceptacle(p, origin);
    if (!rec) {
      // chụp thông tin TRƯỚC khi loại vật: gỡ khỏi model làm mất liên kết thân–nắp
      const info = { id: p.id, kind: p.kind, isNG: !!verdictNG(p), hasLid: !!p.lidId };
      this.cell.discard(p);
      this.events.emit('dropFault', info);
      return;
    }
    this.cell.commit(p, rec);
    this.lastSnap = rec.dist;
    this.events.emit('released', { id: p.id, rec, snap: rec.dist });
  }

  /** R3: OT#(2) tắt sau khi bật đủ lâu trên thân có nắp ⇒ đánh dấu đã siết. */
  _finishScrew() {
    if (this._screwT < SCREW_MIN_TIME) return;
    const body = this.cell.bodyNear(this.tcpFn(this._tcp), SCREW_RADIUS);
    if (body && body.lidId && !body.screwed) this.cell.model.markScrewed(body.id);
  }
}
