// Triển khai job người dùng vào chu trình CÓ KIỂM CHỨNG (Model thuần): chỉ thay job gốc của một robot khi đúng nội
// dung đó đã chạy khô đạt. Sửa job / điểm đang triển khai ⇒ tự khôi phục job gốc. Không lưu qua lần tải lại trang.
import { ROBOT_IDS } from '../../config.js';
import { DEFAULT_SEED } from '../../utils/rng.js';
import { loadJobs, programSignature, errorText } from './jobProgram.js';
import { memoryStorage } from './teachStore.js';
import { RUN } from './jobRunner.js';
import { DryRun } from './dryRun.js';

const ok = (extra) => ({ ok: true, ...extra });

export class Deployment {
  /**
   * @param {{sim:import('../sim.js').Sim, makeSim:(o:object)=>import('../sim.js').Sim}} deps
   *   makeSim: tạo ô thứ hai để chạy khô (tiêm vào để tránh import vòng)
   */
  constructor({ sim, makeSim }) {
    this.sim = sim;
    this.makeSim = makeSim;
    this.active = new Map();       // robot → { job, loaded, signature }
    this.passed = new Map();       // robot → { job, signature, context } — lần chạy khô ĐẠT gần nhất
    this.session = null;           // { robotId, job, signature, context, dry }
    this.report = null;            // { robotId, job, passed, reason, cycles, work }
    this.version = 0;
    sim.teachStore.events.on('change', () => this._onStoreChange());
  }

  /** Job chính mà chu trình đang dùng cho robot. */
  jobOf(robotId) {
    return this.active.get(robotId)?.job || robotId;
  }

  get running() {
    return this.session !== null;
  }

  _changed() {
    this.version++;
  }

  _refuse(reason) {
    return this.sim.pendant.refuse(reason);
  }

  _load(robotId, job) {
    const loaded = loadJobs(this.sim.teaching, robotId, job);
    if (!loaded.ok) return { ok: false, reason: errorText(loaded.errors[0]) };
    return ok({ loaded, signature: programSignature(loaded, this.sim.yrcs[robotId].positions) });
  }

  /** Những thứ ngoài job mà lần chạy khô đã dựa vào: job chu trình của 3 robot còn lại và vùng biến của robot. */
  _context(robotId) {
    const others = ROBOT_IDS.filter((id) => id !== robotId).map((id) => this.active.get(id)?.signature || id);
    return JSON.stringify([others, this.sim.yrcs[robotId].vars.version]);
  }

  // ───────────── Chạy khô ─────────────

  /** Ô thứ hai: cùng dữ liệu dạy, cùng các job đang triển khai, cùng biến và công tắc; chỉ khác job đang kiểm. */
  _buildClone(robotId, job, loaded) {
    const { sim } = this;
    const clone = this.makeSim({ seed: DEFAULT_SEED, storage: memoryStorage(sim.teachStore.exportJson()) });
    for (const id of ROBOT_IDS) {
      const other = this.active.get(id);
      if (other && id !== robotId) clone.yrcs[id].setProgram(other.loaded.jobs, other.job);
      clone.yrcs[id].vars.copyFrom(sim.yrcs[id].vars);
    }
    for (const [name, on] of Object.entries(sim.sandbox.switches)) clone.sandbox.setSwitch(name, on);
    clone.yrcs[robotId].setProgram(loaded.jobs, job);
    return clone;
  }

  startDryRun(robotId, job) {
    if (this.session) return this._refuse('Đang chạy khô — chờ xong hoặc huỷ');
    if (job === robotId) return this._refuse('Job gốc không cần triển khai — chọn một job người dùng');
    const r = this._load(robotId, job);
    if (!r.ok) {
      this.report = { robotId, job, passed: false, reason: r.reason, cycles: 0 };
      this.passed.delete(robotId);
      this._changed();
      return this._refuse(`Chạy khô bị chặn — ${r.reason}`);
    }
    const dry = new DryRun({ sim: this._buildClone(robotId, job, r.loaded), robotId });
    this.session = { robotId, job, signature: r.signature, context: this._context(robotId), dry };
    this.passed.delete(robotId);
    this.report = null;
    this.sim.pendant.say('info', `Chạy khô ${job} trên bản sao của ô…`);
    this._changed();
    return ok();
  }

  cancelDryRun() {
    if (!this.session) return;
    this.session = null;
    this._changed();
  }

  /** Gọi mỗi khung hình (hoặc trong test) để chạy khô tiến thêm `steps` bước. */
  pump(steps) {
    const s = this.session;
    if (!s) return null;
    const result = s.dry.pump(steps);
    if (!result) return null;
    this.session = null;
    this.report = { robotId: s.robotId, job: s.job, ...result };
    if (result.passed) {
      this.passed.set(s.robotId, { job: s.job, signature: s.signature, context: s.context });
      this.sim.pendant.say('info', `✔ Chạy khô ${s.job} ĐẠT (${result.cycles} chu kỳ) — có thể triển khai`);
    } else {
      this.sim.pendant.say('error', `✖ Chạy khô ${s.job} KHÔNG đạt — ${result.reason}`, 'DRY_RUN_FAILED');
    }
    this._changed();
    return this.report;
  }

  runDryRunToEnd() {
    while (this.session) this.pump(1000);
    return this.report;
  }

  // ───────────── Triển khai / khôi phục ─────────────

  /** Lý do chưa được thay job chu trình của robot, hoặc ''. */
  swapGate(robotId) {
    const st = this.sim.idleStatus();
    if (!st.ok) return st.reason;
    const y = this.sim.yrcs[robotId];
    if (y.run && !this._runFinished(robotId)) return `${robotId} đang có job TEST / PLAY dở dang — gạt khoá chế độ để huỷ`;
    if (y.tool.isHolding) return `tool của ${robotId} đang giữ vật`;
    return y.isHome() ? '' : `${robotId} chưa ở HOME (ROBOT → Work Home Pos)`;
  }

  /** Vì sao chưa triển khai được job `job`, hoặc ''. */
  deployBlock(robotId, job) {
    const p = this.passed.get(robotId);
    if (!p || p.job !== job) return `${job} chưa chạy khô đạt`;
    const r = this._load(robotId, job);
    if (!r.ok || r.signature !== p.signature) return `${job} đã đổi sau lần chạy khô — chạy khô lại`;
    if (this._context(robotId) !== p.context) {
      return 'job chu trình của robot khác hoặc biến B/I/D đã đổi sau lần chạy khô — chạy khô lại';
    }
    return this.swapGate(robotId);
  }

  deploy(robotId, job) {
    const why = this.deployBlock(robotId, job);
    if (why) return this._refuse(`Không triển khai được: ${why}`);
    const { loaded, signature } = this._load(robotId, job);
    this._dropRun(robotId);
    this.sim.yrcs[robotId].setProgram(loaded.jobs, job);
    this.active.set(robotId, { job, loaded, signature });
    this.sim.pendant.say('info', `✔ Chu trình ${robotId} dùng job ${job} — gạt về REMOTE rồi START`);
    this.sim.plc.logAlarm(`${robotId}: triển khai job ${job} vào chu trình`);
    this._changed();
    return ok();
  }

  restore(robotId) {
    if (!this.active.has(robotId)) return this._refuse(`${robotId} đang dùng job gốc`);
    const why = this.swapGate(robotId);
    if (why) return this._refuse(`Không khôi phục được: ${why}`);
    this._restore(robotId);
    this.sim.pendant.say('info', `✔ Đã khôi phục job gốc ${robotId}`);
    return ok();
  }

  _runFinished(robotId) {
    const info = this.sim.runner.info();
    return !!info && info.robotId === robotId && (info.state === RUN.DONE || info.state === RUN.ERROR);
  }

  /** Bỏ lượt TEST / PLAY của robot (job của chu trình chỉ thay được khi không còn lượt chạy nào gắn vào). */
  _dropRun(robotId) {
    if (this.sim.yrcs[robotId].run) this.sim.runner.reset();
  }

  _restore(robotId) {
    this._dropRun(robotId);
    this.sim.yrcs[robotId].setProgram();
    this.active.delete(robotId);
    this._changed();
  }

  /** Job / điểm đang triển khai bị sửa, xoá hay bị thay bằng tệp nạp ⇒ trở về job gốc (không chạy bản chưa kiểm). */
  _onStoreChange() {
    for (const [robotId, d] of this.active) {
      const r = this._load(robotId, d.job);
      if (r.ok && r.signature === d.signature) continue;
      this._restore(robotId);
      this.passed.delete(robotId);
      const msg = `${robotId}: job triển khai ${d.job} đã bị sửa — khôi phục job gốc (cần chạy khô lại)`;
      this.sim.plc.logAlarm(msg);
      this.sim.pendant.say('warn', msg);
    }
  }
}
