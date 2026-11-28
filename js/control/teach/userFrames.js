// User Frame của từng robot: 3 điểm dạy ORG / XX / XY và khung dựng từ chúng (Model thuần; teaching.js lưu vào kho).
import { TEACH } from '../../config.js';
import { MM } from '../../utils/math.js';
import { buildUserFrame } from '../../kinematics/frames.js';

export const FRAME_POINTS = Object.freeze(['ORG', 'XX', 'XY']);

const emptyPoints = () => ({ ORG: null, XX: null, XY: null });

export class UserFrames {
  /** @param {string[]} robotIds */
  constructor(robotIds) {
    this._points = Object.fromEntries(robotIds.map((id) => [id, emptyPoints()]));
    this._frames = Object.fromEntries(robotIds.map((id) => [id, null]));
    this._built = Object.fromEntries(robotIds.map((id) => [id, null]));   // 3 điểm đã dùng để dựng khung đang chạy
    this.onChange = null;                                                  // (robotId) — để lưu lại
  }

  _notify(robotId) {
    if (this.onChange) this.onChange(robotId);
  }

  /** Dữ liệu đủ để dựng lại đúng trạng thái (m), hoặc null nếu chưa dạy gì. Điểm có thể đã ghi lại sau khi tạo khung. */
  snapshot(robotId) {
    const points = this._points[robotId];
    const built = this._built[robotId];
    if (!built && FRAME_POINTS.every((n) => !points[n])) return null;
    return { points: { ...points }, built: built ? { ...built } : null };
  }

  /** Khôi phục từ snapshot (không gọi onChange). */
  restore(robotId, data) {
    this._points[robotId] = emptyPoints();
    this._frames[robotId] = null;
    this._built[robotId] = null;
    if (!data) return;
    if (data.built) {
      const r = buildUserFrame(data.built.ORG, data.built.XX, data.built.XY, TEACH.FRAME_MIN_MM * MM);
      if (r.ok) {
        this._frames[robotId] = r.frame;
        this._built[robotId] = { ...data.built };
      }
    }
    this._points[robotId] = { ...emptyPoints(), ...data.points };
  }

  points(robotId) {
    return this._points[robotId];
  }

  /** Khung đang dùng của robot, hoặc null nếu chưa tạo. */
  get(robotId) {
    return this._frames[robotId];
  }

  /** @param {{x:number,y:number,z:number}} pose BF, m */
  setPoint(robotId, name, pose) {
    if (!FRAME_POINTS.includes(name)) throw new Error(`Điểm khung không tồn tại: ${name}`);
    this._points[robotId][name] = { x: pose.x, y: pose.y, z: pose.z };
    this._notify(robotId);
  }

  missing(robotId) {
    return FRAME_POINTS.filter((n) => !this._points[robotId][n]);
  }

  /** Dựng khung từ 3 điểm đã ghi; lỗi thì giữ nguyên khung cũ. */
  build(robotId) {
    const p = this._points[robotId];
    const r = buildUserFrame(p.ORG, p.XX, p.XY, TEACH.FRAME_MIN_MM * MM);
    if (r.ok) {
      this._frames[robotId] = r.frame;
      this._built[robotId] = { ORG: p.ORG, XX: p.XX, XY: p.XY };
      this._notify(robotId);
    }
    return r;
  }

  clear(robotId) {
    this.restore(robotId, null);
    this._notify(robotId);
  }
}
