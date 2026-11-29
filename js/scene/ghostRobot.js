// Robot "bóng" bán trong suốt đứng tại điểm P### đang chọn trên Pendant (View). Chỉ ĐỌC PreviewModel + góc khớp YRC.
// Mỗi robot dựng một bản bóng khi cần lần đầu rồi dùng lại; mọi mesh dùng chung một vật liệu, không đổ bóng.
import * as THREE from 'three';
import { PREVIEW } from '../config.js';

const SAME_Q = 0.002;        // rad / m — robot thật đã đứng đúng chỗ bóng thì ẩn bóng (tránh hai mesh chồng nhau)

export class GhostRobots {
  /**
   * @param {{scene:THREE.Scene, createRobot:(id:string)=>{robot:object}}} deps
   *   createRobot: tiêm từ main.js (robots/robotCell.js → buildRobotView)
   */
  constructor({ scene, createRobot }) {
    this.scene = scene;
    this.createRobot = createRobot;
    this.material = new THREE.MeshBasicMaterial({
      color: PREVIEW.GHOST_COLOR, transparent: true, opacity: PREVIEW.GHOST_OPACITY, depthWrite: false,
    });
    this._robots = new Map();
    this._shown = null;
    this._version = -1;
  }

  _ghostOf(id) {
    let robot = this._robots.get(id);
    if (robot) return robot;
    robot = this.createRobot(id).robot;
    robot.base.traverse((o) => {
      if (!o.isMesh || o === robot.tcpMarker) return;
      o.material = this.material;
      o.castShadow = false;
      o.receiveShadow = false;
      o.renderOrder = 4;
    });
    robot.base.name = `ghost:${id}`;
    this.scene.add(robot.base);
    this._robots.set(id, robot);
    return robot;
  }

  /** @returns {object|null} robot bóng đang hiện */
  get visibleGhost() {
    return this._shown && this._shown.base.visible ? this._shown : null;
  }

  /**
   * @param {import('../control/teach/previewModel.js').PreviewModel} preview
   */
  sync(preview) {
    const { ghost } = preview;
    if (preview.ghostVersion !== this._version) {
      this._version = preview.ghostVersion;
      if (this._shown) this._shown.base.visible = false;
      this._shown = ghost ? this._ghostOf(ghost.robotId) : null;
      if (this._shown) this._shown.setJoints(ghost.q);
    }
    if (!this._shown) return;
    const actual = preview.yrcs[ghost.robotId].q;
    let apart = false;
    for (let i = 0; i < actual.length; i++) if (Math.abs(actual[i] - ghost.q[i]) > SAME_Q) apart = true;
    this._shown.base.visible = apart;
  }
}
