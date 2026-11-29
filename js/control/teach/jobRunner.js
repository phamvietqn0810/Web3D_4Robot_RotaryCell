// Chạy cả job người dùng (Model thuần):
//   TEST  (TEACH): giữ INTERLOCK + TEST START — chạy một lượt, TCP ≤ 250 mm/s, buông / mất Enable = HOLD.
//   PLAY  (PLAY) : START / HOLD với chu kỳ STEP · 1 CYCLE · AUTO, tốc độ lập trình; quỹ đạo dự kiến đỏ ⇒ chặn START.
// Job chạy trên bộ thông dịch riêng (YRC.attachRun); job của chu trình đứng yên chờ. Con trỏ dòng bám lệnh đang chạy.
import { TEACH } from '../../config.js';
import { MM } from '../../utils/math.js';
import { STATUS } from '../inform/interpreter.js';
import { StepRun } from './stepRun.js';
import { loadJobs, programSignature, errorText } from './jobProgram.js';
import { planPath, planText } from './pathPlan.js';

export const CYCLES = Object.freeze(['STEP', '1 CYCLE', 'AUTO']);
export const RUN = Object.freeze({
  IDLE: 'IDLE', RUNNING: 'RUNNING', HOLD: 'HOLD', STEP: 'STEP', PAUSE: 'PAUSE', DONE: 'DONE', ERROR: 'ERROR',
});
const Q_SAME = 1e-9;

const ok = () => ({ ok: true });

export class JobRunner {
  /**
   * @param {{pendant:import('./pendantModel.js').PendantModel, teaching:import('./teaching.js').Teaching,
   *   logAlarm?:(msg:string)=>void}} deps
   */
  constructor({ pendant, teaching, logAlarm = null }) {
    this.pendant = pendant;
    this.teaching = teaching;
    this.logAlarm = logAlarm;
    this.steps = new StepRun(pendant, teaching);
    this.cycle = CYCLES[1];
    this.current = null;          // lượt chạy đang gắn vào một YRC
    this.testHeld = false;
    this.interlockKey = false;
    this.interlockLatch = false;
    pendant.runner = this;
  }

  get interlock() {
    return this.interlockKey || this.interlockLatch;
  }

  /** Đang có thao tác giữ (để 🔒 Giữ Enable không tự nhả giữa chừng). */
  get busy() {
    return this.testHeld || this.steps.moving;
  }

  get state() {
    const run = this.current;
    if (!run) return RUN.IDLE;
    const { interp } = run.yrc;
    if (interp.status === STATUS.ERROR) return RUN.ERROR;
    if (interp.status === STATUS.DONE) return RUN.DONE;
    if (run.yrc.runHeld) return RUN.HOLD;
    if (interp.status === STATUS.PAUSED) return interp.stepBreak ? RUN.STEP : RUN.PAUSE;
    return RUN.RUNNING;
  }

  /** Thông tin cho màn hình: null nếu không có lượt chạy. */
  info() {
    const run = this.current;
    if (!run) return null;
    const { interp } = run.yrc;
    return {
      robotId: run.robotId, kind: run.kind, root: run.root, state: this.state, cycles: run.cycles,
      job: interp.currentJob, line: interp.currentLine, status: interp.status,
    };
  }

  _finished() {
    const s = this.state;
    return s === RUN.DONE || s === RUN.ERROR;
  }

  setCycle(cycle) {
    if (!CYCLES.includes(cycle)) throw new Error(`Chu kỳ không tồn tại: ${cycle}`);
    this.cycle = cycle;
    const run = this.current;
    if (run && run.kind === 'PLAY') run.yrc.interp.singleStep = cycle === 'STEP';
  }

  // ───────────── INTERLOCK + TEST START ─────────────

  setInterlockKey(down) {
    this.interlockKey = !!down;
    this.pendant.enable.touch();
  }

  toggleInterlock() {
    if (this.pendant.mode !== 'TEACH') return this.pendant.refuse('INTERLOCK chỉ dùng ở TEACH');
    this.interlockLatch = !this.interlockLatch;
    this.pendant.enable.touch();
    return ok();
  }

  releaseInterlock() {
    this.interlockKey = false;
    this.interlockLatch = false;
  }

  testPress() {
    if (this.testHeld) return ok();
    const p = this.pendant;
    const gate = p.motionGate();
    if (gate) return p.refuse(`TEST START: ${gate}`);
    if (!this.interlock) return p.refuse('TEST START: phải giữ INTERLOCK (phím I hoặc nút INTERLOCK) cùng lúc');
    if (p.jog.active || this.steps.moving) return p.refuse('TEST START: robot đang di chuyển tay');
    const r = this._resumable('TEST') ? this._continue() : this._begin('TEST');
    if (!r.ok) return r;
    this.testHeld = true;
    p.enable.touch();
    p.say('info', `TEST: đang chạy ${this.current.root} (buông = HOLD)`);
    return ok();
  }

  testRelease() {
    if (!this.testHeld) return;
    this.testHeld = false;
    if (this.current && !this._finished()) {
      this._hold();
      this.pendant.say('info', 'TEST: HOLD — giữ INTERLOCK + TEST START để chạy tiếp');
    }
    this.pendant.enable.touch();
  }

  // ───────────── PLAY: START / HOLD ─────────────

  start() {
    const p = this.pendant;
    if (p.mode !== 'PLAY') return p.refuse(`START của job chỉ dùng ở PLAY (đang ${p.mode})`);
    if (p.estop) return p.refuse('E-STOP đang chốt — nhả E-STOP rồi RESET');
    if (!p.servoPower) return p.refuse('Servo OFF — nhấn SERVO ON READY');
    if (p.yrc.fault) return p.refuse('Robot đang báo lỗi');
    if (this._resumable('PLAY')) {
      if (this.state === RUN.RUNNING) return ok();
      this._continue();
    } else {
      const r = this._begin('PLAY');
      if (!r.ok) return r;
    }
    p.say('info', `PLAY ${this.current.root} · chu kỳ ${this.cycle}`);
    return ok();
  }

  hold() {
    const run = this.current;
    if (!run || run.kind !== 'PLAY' || this._finished() || run.yrc.runHeld) return this.pendant.refuse('HOLD: không có job đang PLAY');
    this._hold();
    this.pendant.say('info', 'HOLD — nhấn START để chạy tiếp');
    return ok();
  }

  // ───────────── Vòng đời một lượt chạy ─────────────

  /** Con trỏ còn đúng chỗ lượt chạy để lại ⇒ người dùng không chọn chỗ khác. */
  _cursorUnmoved() {
    const run = this.current;
    const ed = this.teaching.jobs;
    return !!run && run.robotId === this.pendant.robotId && ed.name === run.shown.name && ed.cursor === run.shown.line;
  }

  _resumable(kind) {
    return !!this.current && this.current.kind === kind && !this._finished() && this._cursorUnmoved();
  }

  _begin(kind) {
    const p = this.pendant;
    const label = kind === 'TEST' ? 'TEST START' : 'START';
    const yrc = p.yrc;
    const root = this._cursorUnmoved() ? this.current.root : this.teaching.jobs.name;
    this.steps.reset();
    this._end();
    if (yrc.jogging) return p.refuse(`${label}: robot đang di chuyển tay`);
    const loaded = loadJobs(this.teaching, yrc.id, root);
    if (!loaded.ok) return p.refuse(`${label} bị chặn — ${errorText(loaded.errors[0])}`);
    if (kind === 'PLAY') {
      const plan = planPath(yrc, loaded);
      if (!plan.ok) return p.refuse(`PLAY bị chặn — quỹ đạo: ${planText(plan)}`);
    }
    const interp = yrc.attachRun(loaded.jobs, { tcpLimit: kind === 'TEST' ? TEACH.MAX_TCP_SPEED_MM_S * MM : null });
    this.current = {
      kind, root, yrc, robotId: yrc.id, cycles: 0, reported: '', holdQ: null, shown: { name: root, line: 0 },
      rev: this.teaching.store.rev, posVersion: yrc.posVersion, signature: programSignature(loaded, yrc.positions),
    };
    interp.events.on('error', (e) => this._onError(e));
    interp.singleStep = kind === 'PLAY' && this.cycle === 'STEP';
    interp.start(root);
    if (interp.singleStep) interp.stepOnce();
    p.markOutputs(yrc.id);                       // về REMOTE thì tắt đèn / ngõ ra mà job để lại
    this.teaching.jobs.follow(root, 0);
    return ok();
  }

  /** Chạy tiếp lượt đang dừng: HOLD, giữa hai bước STEP, hoặc sau lệnh PAUSE. */
  _continue() {
    const { yrc } = this.current;
    yrc.releaseRun();
    const { interp } = yrc;
    if (interp.singleStep) interp.stepOnce();
    interp.unpause();
    this.current.reported = '';
    return ok();
  }

  _hold() {
    const run = this.current;
    if (!run || run.yrc.runHeld) return;
    this._follow();
    run.holdQ = run.yrc.q.slice();
    run.yrc.holdRun();
  }

  _end() {
    if (!this.current) return;
    this.testHeld = false;
    this.current.yrc.detachRun();
    this.current = null;
  }

  /** Bỏ hẳn lượt chạy và mọi bước dở (đổi chế độ / robot, dữ liệu đổi…). */
  reset(reason = '') {
    const had = !!this.current;
    this.steps.reset();
    this._end();
    this.releaseInterlock();
    if (had && reason) this.pendant.say('warn', reason);
  }

  /** Pendant buông mọi chuyển động TAY: dừng FWD / BWD và TEST (PLAY chỉ dừng khi mất servo hoặc nhấn HOLD). */
  releaseManual() {
    this.steps.release();
    if (this.testHeld) this.testRelease();
    else if (this.current && this.current.kind === 'TEST' && !this._finished()) this._hold();
  }

  _onError({ code, message }) {
    const run = this.current;
    if (!run) return;
    this.testHeld = false;
    run.reported = RUN.ERROR;
    this.pendant.say('error', `${run.kind} lỗi ${code} — ${message}`, code);
    if (this.logAlarm) this.logAlarm(`${run.robotId} ${run.kind} ${run.root}: ${code} — ${message}`);
  }

  _follow() {
    const run = this.current;
    const { interp } = run.yrc;
    const name = interp.currentJob;
    const line = interp.currentLine;
    if (line < 0 || (run.shown.name === name && run.shown.line === line)) return;
    run.shown = { name, line };
    this.teaching.jobs.follow(name, line);
  }

  /** Job hoặc điểm mà lượt chạy dùng có bị sửa không (điểm do chính job ghi bằng SET P1## không tính). */
  _programChanged() {
    const run = this.current;
    const { store } = this.teaching;
    if (run.rev === store.rev && run.posVersion === run.yrc.posVersion) return false;
    run.rev = store.rev;
    run.posVersion = run.yrc.posVersion;
    const loaded = loadJobs(this.teaching, run.robotId, run.root);
    return !loaded.ok || programSignature(loaded, run.yrc.positions) !== run.signature;
  }

  /** Gọi mỗi bước mô phỏng ở TEACH / PLAY, TRƯỚC yrc.step. */
  update() {
    if (this.pendant.estop) this.interlockLatch = false;
    this.steps.update();
    const run = this.current;
    if (!run) return;
    if (this._programChanged()) {
      this.reset('Job / điểm đã thay đổi — lượt chạy bị huỷ, chạy lại từ đầu');
      return;
    }
    const { yrc } = run;
    if (yrc.runHeld) {
      if (!yrc.q.every((v, i) => Math.abs(v - run.holdQ[i]) <= Q_SAME)) {
        this.reset('Robot đã bị di chuyển khi đang HOLD — chạy lại từ đầu job');
      }
      return;
    }
    if (!this._finished() && !this.pendant.servoPower) {
      this._hold();
      return;
    }
    this._follow();
    this._report();
  }

  _report() {
    const run = this.current;
    const state = this.state;
    if (state === RUN.DONE && run.kind === 'PLAY' && this.cycle === 'AUTO') {
      run.cycles++;
      run.yrc.interp.start(run.root, { keepPulses: true });
      return;
    }
    if (state === run.reported) return;
    run.reported = state;
    if (state === RUN.DONE) {
      run.cycles++;
      this.testHeld = false;
      this.releaseInterlock();
      this.pendant.say('info', run.kind === 'TEST' ? `✔ TEST: đã chạy hết ${run.root}` : `✔ PLAY: ${run.root} xong 1 chu kỳ`);
    } else if (state === RUN.PAUSE) {
      this.pendant.say('warn', `PAUSE trong job — ${run.kind === 'TEST' ? 'buông rồi giữ lại TEST START' : 'nhấn START'} để chạy tiếp`);
    }
  }
}
