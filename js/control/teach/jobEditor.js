// Màn soạn job của pendant (Model thuần): chọn / tạo / sao chép job, con trỏ dòng, dòng buffer,
// INSERT / MODIFY / DELETE + ENTER. Job gốc R# chỉ đọc. Chèn lệnh MOV với P*** tự ghi vị trí hiện tại vào P1xx trống.
import { ROBOT_IDS } from '../../config.js';
import {
  checkLine, diagnoseJob, motionTarget, normalizeLine, withMotionTarget, PLACEHOLDER,
} from './jobSyntax.js';
import { jobNameError, normalizeJobName } from './teachData.js';
import { SAMPLE_JOBS } from './sampleJobs.js';

export const EDIT_KEYS = Object.freeze(['INSERT', 'MODIFY', 'DELETE']);

const ok = (extra) => ({ ok: true, ...extra });

export class JobEditor {
  /** @param {import('./teaching.js').Teaching} host */
  constructor(host) {
    this.host = host;
    this.rev = 0;                          // tăng khi job đang xem / buffer / con trỏ đổi
    this._state = Object.fromEntries(ROBOT_IDS.map((id) => [id, { name: id, cursor: 0, buffer: '' }]));
    this._diag = null;
    this._diagKey = '';
  }

  /** Trạng thái soạn của robot đang gắn Pendant. Job đã bị xoá / thay ⇒ quay về job gốc. */
  get state() {
    const id = this.host.robotId;
    const s = this._state[id];
    if (s.name !== id && !this.host.store.hasJob(id, s.name)) {
      s.name = id;
      s.cursor = 0;
    }
    return s;
  }

  get name() {
    return this.state.name;
  }

  get isFactory() {
    return this.state.name === this.host.robotId;
  }

  get lines() {
    return this.isFactory ? this.host.yrc.programLines : this.host.store.job(this.host.robotId, this.name);
  }

  get cursor() {
    return Math.min(this.state.cursor, this.lines.length - 1);
  }

  get buffer() {
    return this.state.buffer;
  }

  /** Job gốc + job người dùng của robot đang gắn. */
  list() {
    const id = this.host.robotId;
    return [{ name: id, factory: true }, ...this.host.store.jobNames(id).map((name) => ({ name, factory: false }))];
  }

  select(name) {
    const id = this.host.robotId;
    if (name !== id && !this.host.store.hasJob(id, name)) return this.host.refuse(`Không có job ${name}`);
    this.host.disarm();
    Object.assign(this._state[id], { name, cursor: 0 });
    this.rev++;
    return ok();
  }

  /** @param {{take?:boolean}} [o] take: đưa lệnh tại con trỏ lên buffer (bấm vào cột lệnh) */
  setCursor(i, { take = false } = {}) {
    const s = this.state;
    const next = Math.max(0, Math.min(this.lines.length - 1, i));
    if (next !== s.cursor) this.host.disarm();
    s.cursor = next;
    if (take) s.buffer = this.lines[next];
    this.host.pendant.enable.touch();
    this.rev++;
  }

  setBuffer(text) {
    this.state.buffer = String(text);
    this.rev++;
  }

  /** Con trỏ bám lệnh đang chạy (FWD / BWD, TEST, PLAY): chuyển sang job được CALL nếu cần, không đụng buffer. */
  follow(name, line) {
    const s = this.state;
    if (s.name === name && s.cursor === line) return;
    this.host.disarm();
    Object.assign(s, { name, cursor: line });
    this.rev++;
  }

  /** Kiểm ngay dòng buffer đang soạn. */
  bufferCheck() {
    return checkLine(this.buffer, this.host.yrc.positions);
  }

  /** Lỗi / cảnh báo theo dòng của job đang xem (tính lại khi nội dung hoặc bảng điểm đổi). */
  diagnostics() {
    const { robotId, yrc, store } = this.host;
    const key = `${robotId}|${this.name}|${store.rev}|${yrc.posVersion}`;
    if (key !== this._diagKey) {
      this._diagKey = key;
      this._diag = diagnoseJob(this.lines, {
        positions: yrc.positions, jobNames: new Set([robotId, ...store.jobNames(robotId)]),
      });
    }
    return this._diag;
  }

  // ───────────── JOB: tạo / sao chép / xoá / job mẫu ─────────────

  _newJob(name, lines, message) {
    const r = this.host.store.setJob(this.host.robotId, name, lines);
    if (!r.ok) return this.host.refuse(r.reason);
    this.select(name);
    this.host.say('info', message);
    return ok({ name });
  }

  /** JOB → Create new job. */
  create(rawName) {
    const gate = this.host.editGate();
    if (gate) return this.host.refuse(gate);
    const name = normalizeJobName(rawName);
    const bad = jobNameError(name);
    if (bad) return this.host.refuse(bad);
    if (this.host.store.hasJob(this.host.robotId, name)) return this.host.refuse(`Đã có job ${name}`);
    return this._newJob(name, ['NOP', 'END'], `✔ Đã tạo job ${name}`);
  }

  /** Sao chép job đang xem (kể cả job gốc) thành job người dùng. Bỏ trống tên ⇒ tự đặt "<tên>-COPY". */
  copy(rawName = '') {
    const gate = this.host.editGate();
    if (gate) return this.host.refuse(gate);
    const robotId = this.host.robotId;
    const source = this.name;
    const lines = this.isFactory ? ['NOP', ...this.lines, 'END'] : this.lines;
    let name = normalizeJobName(rawName);
    if (!name) name = this.host.uniqueJobName(`${source}-COPY`);
    else if (this.host.store.hasJob(robotId, name)) return this.host.refuse(`Đã có job ${name}`);
    return this._newJob(name, lines, `✔ Đã sao chép ${source} thành ${name}`);
  }

  /** Xoá job người dùng đang xem (cần ENTER xác nhận). */
  requestRemove() {
    const gate = this.host.editGate() || (this.isFactory ? 'job gốc không xoá được' : '');
    if (gate) return this.host.refuse(gate);
    const name = this.name;
    return this.host.arm({
      key: 'DELETE JOB',
      prompt: `Xoá job ${name}? Nhấn ENTER để xác nhận`,
      context: () => `job|${this.name}`,
      run: () => {
        const r = this.host.store.removeJob(this.host.robotId, name);
        if (!r.ok) return this.host.refuse(r.reason);
        this.rev++;
        this.host.say('info', `Đã xoá job ${name}`);
        return ok();
      },
    });
  }

  /** Nạp job mẫu Bài 1 của robot đang gắn. Job trùng tên đã có thì giữ nguyên (không ghi đè bài đang sửa). */
  loadSamples() {
    const gate = this.host.editGate();
    if (gate) return this.host.refuse(gate);
    const id = this.host.robotId;
    const all = Object.entries(SAMPLE_JOBS[id]);
    if (!all.length) return this.host.refuse(`Không có job mẫu cho ${id} (job mẫu thuộc R1, R2, R4)`);
    const added = all.filter(([name]) => !this.host.store.hasJob(id, name));
    if (!added.length) return this.host.refuse('Các job mẫu đã có sẵn — xoá job muốn nạp lại bản gốc');
    for (const [name, lines] of added) this.host.store.setJob(id, name, lines);
    this.select(added[0][0]);
    this.host.say('info', `✔ Đã nạp job mẫu: ${added.map(([n]) => n).join(', ')}`);
    return ok({ added: added.map(([n]) => n) });
  }

  // ───────────── INSERT / MODIFY / DELETE + ENTER ─────────────

  /** Điều kiện để một phím soạn thảo có tác dụng tại con trỏ hiện tại. */
  _editError(key) {
    const gate = this.host.editGate();
    if (gate) return gate;
    if (this.isFactory) return 'job gốc chỉ đọc — dùng "Sao chép thành job người dùng"';
    if (key !== 'INSERT' && (this.cursor === 0 || this.cursor === this.lines.length - 1)) {
      return 'dòng NOP đầu và END cuối của job không sửa / xoá được';
    }
    if (key === 'DELETE') return '';
    const check = this.bufferCheck();
    if (check.empty) return 'dòng buffer trống — chọn lệnh trong INFORM LIST';
    return check.ok ? '' : `buffer sai cú pháp: ${check.error}`;
  }

  press(key) {
    if (!EDIT_KEYS.includes(key)) throw new Error(`Phím soạn thảo không tồn tại: ${key}`);
    const why = this._editError(key);
    if (why) return this.host.refuse(`${key}: ${why}`);
    this.host.pendant.enable.touch();
    return this.host.arm({
      key,
      prompt: `${key} — nhấn ENTER để xác nhận`,
      context: () => `job|${this.name}|${this.cursor}`,
      run: () => this._execute(key),
    });
  }

  _execute(key) {
    const why = this._editError(key);            // buffer / quyền có thể đã đổi giữa phím và ENTER
    if (why) return this.host.refuse(`${key}: ${why}`);
    const lines = this.lines.slice();
    const at = this.cursor;
    if (key === 'DELETE') {
      const [gone] = lines.splice(at, 1);
      return this._write(lines, at, `Đã xoá dòng: ${gone}`);
    }
    const resolved = this._resolve(key, normalizeLine(this.buffer), at);
    if (!resolved.ok) return this.host.refuse(`${key}: ${resolved.reason}`);
    // INSERT chèn SAU dòng con trỏ như pendant thật; con trỏ ở END thì chèn ngay trước END.
    const target = key === 'INSERT' ? Math.min(at + 1, lines.length - 1) : at;
    lines.splice(target, key === 'INSERT' ? 0 : 1, resolved.line);
    return this._write(lines, target, `✔ ${key}: ${resolved.line}${resolved.note}`);
  }

  /** Thay P*** bằng điểm thật: INSERT ghi vị trí hiện tại vào ô trống; MODIFY giữ nguyên điểm của dòng đang sửa. */
  _resolve(key, line, at) {
    if (motionTarget(line) !== PLACEHOLDER) return { ok: true, line, note: '' };
    if (key === 'MODIFY') {
      const keep = motionTarget(this.lines[at]);
      return keep ? { ok: true, line: withMotionTarget(line, keep), note: ` (giữ vị trí ${keep})` }
        : { ok: false, reason: `dòng này chưa có vị trí — dùng INSERT hoặc gõ P### thay cho ${PLACEHOLDER}` };
    }
    const taught = this.host.teachNextFree();
    return taught.ok ? { ok: true, line: withMotionTarget(line, taught.id), note: ` (đã ghi vị trí hiện tại vào ${taught.id})` }
      : taught;
  }

  _write(lines, cursor, message) {
    const r = this.host.store.setJob(this.host.robotId, this.name, lines);
    if (!r.ok) return this.host.refuse(r.reason);
    this.state.cursor = Math.min(cursor, lines.length - 1);
    this.rev++;
    this.host.say('info', message);
    return ok();
  }
}
