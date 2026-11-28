// Kho dữ liệu dạy (Model thuần): mỗi robot có bảng điểm người dùng P100–P199 {x,y,z,rz} (BF, mm, °), danh sách job
// người dùng (tên → mảng dòng INFORM) và User Frame. Nơi lưu bền được TIÊM VÀO (adapter {load, save, backup?}):
// trang thật tạo adapter ở main.js, test headless dùng bộ nhớ RAM. P001–P099 không bao giờ nằm trong kho này.
import { EventBus } from '../../utils/eventBus.js';
import { checkUserPoint, pointIdError } from './pointCheck.js';
import {
  emptyData, emptyRobotData, jobLinesError, jobNameError, parseBundle, serialize,
} from './teachData.js';

/** Adapter bộ nhớ RAM (mặc định khi chạy headless). */
export function memoryStorage(initial = null) {
  let value = initial;
  return {
    load: () => value,
    save: (text) => { value = text; },
  };
}

const samePoint = (a, b) => !!a && a.x === b.x && a.y === b.y && a.z === b.z && a.rz === b.rz;
const ok = () => ({ ok: true });
const refuse = (reason, code) => ({ ok: false, reason, code });

export class TeachStore {
  /** @param {{storage?:{load:()=>string|null, save:(t:string)=>void, backup?:(t:string)=>void}}} [o] */
  constructor({ storage = memoryStorage() } = {}) {
    this.storage = storage;
    this.events = new EventBus();   // 'change' {robotId|null, kind:'points'|'jobs'|'frame'|'all'} · 'storageError' {message}
    this.rev = 0;
    this.loadError = null;
    this.saveError = null;
    this._dirty = false;
    this._data = emptyData();
    this._load();
  }

  _load() {
    let raw = null;
    try {
      raw = this.storage.load();
    } catch (e) {
      this.loadError = `Không đọc được dữ liệu dạy đã lưu: ${e.message}`;
      return;
    }
    if (raw === null || raw === undefined) return;
    const r = parseBundle(raw);
    this._data = r.data;
    if (!r.errors.length) return;
    this.loadError = `Dữ liệu dạy đã lưu có ${r.errors.length} mục bị bỏ: ${r.errors[0]}`;
    try {
      if (this.storage.backup) this.storage.backup(raw);      // giữ bản gốc trước khi lần lưu kế ghi đè
    } catch (e) {
      this.loadError += ` (không sao lưu được: ${e.message})`;
    }
  }

  _save() {
    this._dirty = false;
    try {
      this.storage.save(serialize(this._data));
      this.saveError = null;
    } catch (e) {
      this.saveError = `Không lưu được dữ liệu dạy: ${e.message} — thay đổi chỉ còn trong phiên này`;
      this.events.emit('storageError', { message: this.saveError });
    }
  }

  /** @param {{defer?:boolean}} [o] defer: chỉ đánh dấu, lưu khi gọi flush() (ghi từ job đang chạy) */
  _changed(robotId, kind, { defer = false } = {}) {
    this.rev++;
    if (defer) this._dirty = true;
    else this._save();
    this.events.emit('change', { robotId, kind });
  }

  flush() {
    if (this._dirty) this._save();
  }

  // ───────────── Điểm người dùng ─────────────

  /** @returns {{x:number,y:number,z:number,rz:number}|null} bản sao */
  point(robotId, id) {
    const p = this._data[robotId].points[id];
    return p ? { ...p } : null;
  }

  /** Tên các điểm đã dạy, tăng dần. */
  pointIds(robotId) {
    return Object.keys(this._data[robotId].points).sort();
  }

  /**
   * Ghi một điểm người dùng. Từ chối (kèm mã + lý do) nếu là điểm nhà máy hoặc không qua kiểm tra IK / giới hạn khớp /
   * vùng AABB / tầm với.
   */
  setPoint(robotId, id, point, opts) {
    const bad = pointIdError(id);
    if (bad) return refuse(bad.reason, bad.code);
    const check = checkUserPoint(robotId, point);
    if (!check.ok) return refuse(`${id} bị từ chối: ${check.reason}`, check.code);
    const next = { x: point.x, y: point.y, z: point.z, rz: point.rz };
    if (!samePoint(this._data[robotId].points[id], next)) {
      this._data[robotId].points[id] = next;
      this._changed(robotId, 'points', opts);
    }
    return ok();
  }

  clearPoint(robotId, id) {
    const bad = pointIdError(id);
    if (bad) return refuse(bad.reason, bad.code);
    if (!this._data[robotId].points[id]) return refuse(`${id} đang trống`, 'EMPTY');
    delete this._data[robotId].points[id];
    this._changed(robotId, 'points');
    return ok();
  }

  // ───────────── Job người dùng ─────────────

  jobNames(robotId) {
    return Object.keys(this._data[robotId].jobs).sort();
  }

  hasJob(robotId, name) {
    return Object.hasOwn(this._data[robotId].jobs, name);
  }

  /** @returns {string[]|null} bản sao */
  job(robotId, name) {
    return this.hasJob(robotId, name) ? this._data[robotId].jobs[name].slice() : null;
  }

  /** Tạo hoặc thay nội dung job. Dòng sai cú pháp vẫn lưu được (trình soạn tô đỏ), chỉ khung NOP…END là bắt buộc. */
  setJob(robotId, name, lines) {
    const bad = jobNameError(name) || jobLinesError(lines);
    if (bad) return refuse(bad, 'BAD_JOB');
    this._data[robotId].jobs[name] = lines.slice();
    this._changed(robotId, 'jobs');
    return ok();
  }

  removeJob(robotId, name) {
    if (!this.hasJob(robotId, name)) return refuse(`Không có job người dùng ${name}`, 'NO_JOB');
    delete this._data[robotId].jobs[name];
    this._changed(robotId, 'jobs');
    return ok();
  }

  // ───────────── User Frame ─────────────

  /** @returns {{points:object, built:object|null}|null} điểm theo mm, BF */
  frame(robotId) {
    const f = this._data[robotId].frame;
    return f ? JSON.parse(JSON.stringify(f)) : null;
  }

  setFrame(robotId, frame) {
    this._data[robotId].frame = frame;
    this._changed(robotId, 'frame');
  }

  // ───────────── Cả bộ dữ liệu ─────────────

  exportJson() {
    return serialize(this._data);
  }

  /** Xem trước một tệp JSON mà chưa thay đổi gì. */
  inspectJson(text) {
    const r = parseBundle(text);
    const count = (key) => Object.values(r.data).reduce((n, d) => n + Object.keys(d[key]).length, 0);
    return { ok: !r.fatal && r.errors.length === 0, errors: r.errors, points: count('points'), jobs: count('jobs') };
  }

  /** THAY toàn bộ dữ liệu dạy bằng nội dung tệp. Có bất kỳ mục hỏng nào thì không đổi gì cả. */
  importJson(text) {
    const r = parseBundle(text);
    if (r.fatal || r.errors.length) return { ok: false, errors: r.errors, reason: r.errors[0] };
    this._data = r.data;
    this._changed(null, 'all');
    return ok();
  }

  /** Xoá dữ liệu dạy của một robot, hoặc của tất cả. */
  clear(robotId = null) {
    if (robotId) this._data[robotId] = emptyRobotData();
    else this._data = emptyData();
    this._changed(robotId, 'all');
  }
}
