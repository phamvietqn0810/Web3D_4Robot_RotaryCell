// Lắp 4 robot + tool (View) vào cảnh. Hoàn toàn thụ động: mỗi khung chỉ ĐỌC góc khớp / trạng thái tool từ YRC (Model)
// rồi vẽ; không chứa logic điều khiển (CLAUDE.md §2.1).
import { ROBOT_IDS, ROBOTS } from '../config.js';
import { Scara4 } from './scara4.js';
import { Robot6Dof } from './robot6dof.js';
import { VacuumHead } from './tools/vacuumHead.js';
import { Gripper2F } from './tools/gripper2f.js';
import { ScrewLaserHead } from './tools/screwLaserHead.js';
import { SuctionPad } from './tools/suctionPad.js';

const TOOL_OF = { R1: VacuumHead, R2: Gripper2F, R3: ScrewLaserHead, R4: SuctionPad };

/** Dựng mesh một robot đã lắp đúng đầu công tác (chưa nối với Model) — dùng cho robot thật và robot "bóng". */
export function buildRobotView(id, mount = null) {
  const robot = ROBOTS[id].dof === 4 ? new Scara4(id, mount) : new Robot6Dof(id, mount);
  const tool = new TOOL_OF[id]();
  robot.mountTool(tool);
  return { robot, tool };
}

export class RobotCell {
  /**
   * @param {{floorDeck?:object, yrcs:Object<string,import('../control/yrc.js').YRC>, scene?:object,
   *          anchors?:Object<string,object>}} deps
   *   floorDeck.mounts cấp điểm gắn (đế + yaw); thiếu thì robot tự dựng nhóm đế (thêm vào `scene`) — dùng trong test.
   *   anchors: đối tượng rỗng dùng chung với ProductViews; được điền điểm giữ vật của từng robot.
   */
  constructor({ floorDeck = null, yrcs, scene = null, anchors = {} }) {
    this.yrcs = yrcs;
    this.anchors = anchors;
    this.robots = {};
    this.tools = {};
    for (const id of ROBOT_IDS) {
      const mount = floorDeck ? floorDeck.mounts[id] : null;
      const { robot, tool } = buildRobotView(id, mount);
      if (!mount && scene) scene.add(robot.base);
      if (floorDeck) floorDeck.setMarkerVisible(id, false);   // robot thật thay dấu đánh dấu đế
      tool.bind(yrcs[id].tool);
      this.robots[id] = robot;
      this.tools[id] = tool;
      this.anchors[id] = robot.anchor;
    }
    this.sync(0);
  }

  /** Đồng bộ mesh từ Model: góc khớp (YRC) + hoạt hình tool. @param {number} dtReal dt thực của khung (s) */
  sync(dtReal) {
    for (const id of ROBOT_IDS) {
      this.robots[id].setJoints(this.yrcs[id].q);
      this.tools[id].update(dtReal);
    }
  }

  /** Tô sáng theo trạng thái UI `{robot, joint}` (robot = null ⇒ bỏ tô). Rẻ khi không đổi. */
  applyHighlight(h) {
    for (const id of ROBOT_IDS) this.robots[id].highlightJoint(h.robot === id ? h.joint : 0);
  }

  setMarkersVisible(v) {
    for (const id of ROBOT_IDS) this.robots[id].setMarkerVisible(v);
  }

  /** Dòng mô tả cho bảng debug. */
  describe() {
    return ROBOT_IDS.map((id) => {
      const y = this.yrcs[id];
      const f = y.getTcp();
      const hold = y.tool.held ? ` giữ ${y.tool.held.id}` : '';
      const line = y.currentLine >= 0 ? ` @${String(y.currentLine).padStart(4, '0')}` : '';
      return `${id} TCP BF(${(f.x * 1000).toFixed(1)}, ${(f.y * 1000).toFixed(1)}, ${(f.z * 1000).toFixed(1)}) mm · ${y.status}${line} · OT3=${y.out[3] ? 1 : 0}${hold}`;
    });
  }
}
