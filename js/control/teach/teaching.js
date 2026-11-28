// Dạy điểm & soạn job (Model thuần): nối kho dữ liệu dạy với 4 bộ điều khiển YRC và Teach Pendant.
//   • đồng bộ điểm P1xx trong kho ⇄ bảng vị trí của YRC (kể cả SET P1## P### do job ghi) và User Frame
//   • quyền sửa: chỉ ở TEACH khi PLC IDLE · phím hai bước (MODIFY / INSERT / … rồi ENTER)
//   • xuất / nạp toàn bộ dữ liệu (JSON) và từng job (.JBI)
import { ROBOT_IDS } from '../../config.js';
import { MM } from '../../utils/math.js';
import { PLC_STATE } from '../plc.js';
import { PointEditor } from './pointEditor.js';
import { JobEditor } from './jobEditor.js';
import { FRAME_POINTS } from './userFrames.js';
import { buildJobFile, importJobFile } from './jobFiles.js';
import { isUserPointId, pointFromRobot, USER_POINT_IDS } from './pointCheck.js';
import { pointRefs } from './jobSyntax.js';

const USER_POINT_NAME = 'điểm dạy';
const ok = (extra) => ({ ok: true, ...extra });
const same = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y && a.z === b.z && a.rz === b.rz;

/** Điểm khung: kho lưu mm, UserFrames dùng m. */
const scalePoints = (points, k) => points && Object.fromEntries(FRAME_POINTS.map((n) => {
  const p = points[n];
  return [n, p ? { x: p.x * k, y: p.y * k, z: p.z * k } : null];
}));

export class Teaching {
  /**
   * @param {{store:import('./teachStore.js').TeachStore, pendant:import('./pendantModel.js').PendantModel,
   *   yrcs:Object<string,import('../yrc.js').YRC>}} deps
   */
  constructor({ store, pendant, yrcs }) {
    this.store = store;
    this.pendant = pendant;
    this.yrcs = yrcs;
    this.pending = null;                // phím đang chờ ENTER: { key, token, context, run }
    this.points = new PointEditor(this);
    this.jobs = new JobEditor(this);
    pendant.teaching = this;
    for (const id of ROBOT_IDS) {
      this._syncPositions(id);
      this._restoreFrame(id);
      yrcs[id].onUserPoint = (pid, p) => store.setPoint(id, pid, p, { defer: true });
    }
    pendant.frames.onChange = (id) => this._saveFrame(id);
    store.events.on('change', (e) => this._onStoreChange(e));
    store.events.on('storageError', (e) => this.say('error', e.message, 'STORAGE'));
  }

  get robotId() {
    return this.pendant.robotId;
  }

  get yrc() {
    return this.yrcs[this.robotId];
  }

  say(kind, text, code = null) {
    this.pendant.say(kind, text, code);
  }

  /** Từ chối một thao tác kèm lý do hiển thị trên Pendant. */
  refuse(reason) {
    return this.pendant.refuse(reason);
  }

  /** Lý do chưa được sửa dữ liệu dạy, hoặc '' nếu được. */
  editGate() {
    if (this.pendant.mode !== 'TEACH') return `chỉ dạy / soạn job ở TEACH (đang ${this.pendant.mode})`;
    return this.pendant.plc.state === PLC_STATE.IDLE ? '' : `PLC đang ${this.pendant.plc.state} (chỉ dạy khi IDLE)`;
  }

  // ───────────── Phím hai bước + ENTER ─────────────

  /** @param {{key:string, prompt:string, context:()=>string, run:()=>{ok:boolean}}} op */
  arm({ key, prompt, context, run }) {
    const token = () => `${this.pendant.mode}|${this.robotId}|${context()}`;
    this.pending = { key, token: token(), context: token, run };
    this.say('info', prompt);
    return ok();
  }

  disarm() {
    this.pending = null;
  }

  enter() {
    const op = this.pending;
    if (!op) return this.refuse('ENTER: chưa chọn thao tác (INSERT / MODIFY / DELETE / CLEAR DATA…)');
    this.pending = null;
    if (op.context() !== op.token) return this.refuse(`${op.key}: đã đổi robot / chế độ / con trỏ — nhấn lại phím`);
    return op.run();
  }

  // ───────────── Điểm ─────────────

  /** Ghi tư thế hiện tại của robot đang gắn vào điểm người dùng `id`. */
  teachPoint(id) {
    const pose = pointFromRobot(this.yrc);
    return pose.ok ? this.store.setPoint(this.robotId, id, pose.point) : pose;
  }

  /** P### mà các job người dùng của robot đang gắn nhắc tới. */
  referencedPoints() {
    const out = new Set();
    for (const name of this.store.jobNames(this.robotId)) {
      for (const id of pointRefs(this.store.job(this.robotId, name))) out.add(id);
    }
    return out;
  }

  jobsUsing(pointId) {
    return this.store.jobNames(this.robotId).filter((n) => pointRefs(this.store.job(this.robotId, n)).has(pointId));
  }

  /** Ô P1xx trống kế tiếp: chưa có toạ độ VÀ không job nào đang nhắc tới (tránh gán nhầm nghĩa cho dòng đang đỏ). */
  nextFreePoint() {
    const used = this.referencedPoints();
    return USER_POINT_IDS.find((id) => !this.yrc.positions.has(id) && !used.has(id)) || null;
  }

  /** Ghi tư thế hiện tại vào ô trống kế tiếp (dùng khi INSERT lệnh MOV). */
  teachNextFree() {
    const id = this.nextFreePoint();
    if (!id) return { ok: false, reason: 'hết ô điểm người dùng P1xx trống' };
    const r = this.teachPoint(id);
    return r.ok ? ok({ id }) : r;
  }

  uniqueJobName(base) {
    const root = base.slice(0, 28);
    let name = base.slice(0, 32);
    for (let k = 2; this.store.hasJob(this.robotId, name); k++) name = `${root}-${k}`;
    return name;
  }

  // ───────────── Đồng bộ kho → YRC / Pendant ─────────────

  _onStoreChange({ robotId, kind }) {
    for (const id of robotId ? [robotId] : ROBOT_IDS) {
      if (kind === 'points' || kind === 'all') this._syncPositions(id);
      if (kind === 'all') this._restoreFrame(id);
    }
  }

  /** Bảng vị trí của YRC = điểm nhà máy (giữ nguyên) + đúng các điểm người dùng trong kho, theo thứ tự tăng dần. */
  _syncPositions(robotId) {
    const y = this.yrcs[robotId];
    const ids = this.store.pointIds(robotId);
    const current = [...y.positions.keys()].filter(isUserPointId);
    const unchanged = current.length === ids.length
      && ids.every((id) => same(y.positions.get(id), this.store.point(robotId, id)));
    if (unchanged) return;
    const old = new Map(current.map((id) => [id, y.positions.get(id)]));
    for (const id of current) y.positions.delete(id);
    for (const id of ids) {
      const p = this.store.point(robotId, id);
      const keep = old.get(id);
      y.positions.set(id, same(keep, p) ? keep : { id, name: USER_POINT_NAME, ...p });
    }
    y.posVersion++;
  }

  _saveFrame(robotId) {
    const s = this.pendant.frames.snapshot(robotId);
    this.store.setFrame(robotId, s && { points: scalePoints(s.points, 1 / MM), built: scalePoints(s.built, 1 / MM) });
  }

  _restoreFrame(robotId) {
    const f = this.store.frame(robotId);
    this.pendant.frames.restore(robotId, f && { points: scalePoints(f.points, MM), built: scalePoints(f.built, MM) });
  }

  // ───────────── Tệp ─────────────

  exportJson() {
    return { filename: 'teach-data.json', text: this.store.exportJson() };
  }

  /** Nạp JSON THAY toàn bộ dữ liệu dạy nên phải xác nhận bằng ENTER; tệp hỏng bị từ chối ngay. */
  requestImportJson(text) {
    const gate = this.editGate();
    if (gate) return this.refuse(gate);
    const info = this.store.inspectJson(text);
    if (!info.ok) return this.refuse(`Không nạp được JSON: ${info.errors[0]}`);
    return this.arm({
      key: 'NẠP JSON',
      prompt: `NẠP JSON sẽ THAY toàn bộ dữ liệu dạy bằng ${info.points} điểm, ${info.jobs} job — nhấn ENTER`,
      context: () => 'import',
      run: () => {
        const r = this.store.importJson(text);
        if (!r.ok) return this.refuse(`Không nạp được JSON: ${r.reason}`);
        this.say('info', `✔ Đã nạp dữ liệu dạy: ${info.points} điểm, ${info.jobs} job`);
        return ok();
      },
    });
  }

  exportJbi(name = this.jobs.name) {
    const r = buildJobFile(this, name);
    return r.ok ? r : this.refuse(`Không xuất được .JBI: ${r.reason}`);
  }

  importJbi(text) {
    const gate = this.editGate();
    if (gate) return this.refuse(gate);
    const r = importJobFile(this, text);
    if (!r.ok) return this.refuse(r.reason);
    this.jobs.select(r.name);
    const moved = [...r.renamed].map(([from, to]) => `${from}→${to}`).join(', ');
    this.say('info', `✔ Đã nạp job ${r.name}${moved ? ` (đổi tên điểm: ${moved})` : ''}`);
    return r;
  }
}
