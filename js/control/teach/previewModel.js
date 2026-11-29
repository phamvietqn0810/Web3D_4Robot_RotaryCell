// Dữ liệu xem trước cho cảnh 3D (Model thuần): robot "bóng" tại điểm P### đang chọn và quỹ đạo dự kiến của job đang
// xem / đang chạy. View (scene/ghostRobot.js, scene/pathPreview.js) chỉ đọc `ghost`, `plan`, `robotId`.
// Quỹ đạo chỉ tính lại khi job / điểm / tư thế đứng yên của robot đổi; đang chạy thì giữ nguyên bản tính lúc đứng yên.
import { loadJobs, errorText } from './jobProgram.js';
import { planPath, planText } from './pathPlan.js';
import { motionTarget, PLACEHOLDER } from './jobSyntax.js';
import { solvePoint } from '../inform/motion.js';
import { positionToPose } from '../inform/positions.js';

export const FOCUS = Object.freeze({ JOB: 'job', VARIABLE: 'variable' });

export class PreviewModel {
  /**
   * @param {{pendant:import('./pendantModel.js').PendantModel, teaching:import('./teaching.js').Teaching,
   *   runner:import('./jobRunner.js').JobRunner, yrcs:Object<string,import('../yrc.js').YRC>}} deps
   */
  constructor({ pendant, teaching, runner, yrcs }) {
    this.pendant = pendant;
    this.teaching = teaching;
    this.runner = runner;
    this.yrcs = yrcs;
    this.enabled = true;
    this.robotId = null;
    this.plan = null;          // kết quả planPath, hoặc null
    this.planVersion = 0;
    this.note = '';            // câu tóm tắt cho Pendant
    this.noteKind = '';        // '' | 'error'
    this.ghost = null;         // {robotId, pointId, q} hoặc null
    this.ghostVersion = 0;
    this._planKey = '';
    this._ghostKey = '';
  }

  setEnabled(on) {
    this.enabled = !!on;
  }

  /** @param {'job'|'variable'|null} focus màn đang xem trên Pendant; null = Pendant đóng ⇒ không hiện gì */
  refresh(focus) {
    if (!this.enabled || !focus) {
      this._setPlan('', null, '', '');
      this._setGhost('', null);
      return;
    }
    this._refreshPlan();
    this._refreshGhost(focus);
  }

  _setPlan(key, plan, note, noteKind) {
    this.note = note;
    this.noteKind = noteKind;
    if (key === this._planKey) return;
    this._planKey = key;
    this.plan = plan;
    this.planVersion++;
  }

  _refreshPlan() {
    const { runner, teaching, pendant } = this;
    const run = runner.info();
    const yrc = pendant.yrc;
    // Đang chạy / đang dừng giữa chừng / đang jog: giữ bản đã tính lúc đứng yên.
    const busy = yrc.jogging || runner.busy || (run && run.state !== 'DONE' && run.state !== 'ERROR');
    if (busy && this.plan && this.robotId === yrc.id) return;
    const root = run && run.robotId === yrc.id ? run.root : teaching.jobs.name;
    const key = `${yrc.id}|${root}|${teaching.store.rev}|${yrc.posVersion}|${yrc.q.map((v) => v.toFixed(4)).join(',')}`;
    if (key === this._planKey) return;
    this.robotId = yrc.id;
    const loaded = loadJobs(teaching, yrc.id, root);
    if (!loaded.ok) {
      this._setPlan(key, null, `✖ Chưa xem trước được — ${errorText(loaded.errors[0])}`, 'error');
      return;
    }
    const plan = planPath(yrc, loaded);
    this._setPlan(key, plan, planText(plan), plan.ok ? '' : 'error');
  }

  /** P### đang chọn: ô trên màn VARIABLE, hoặc điểm đích của lệnh MOV tại con trỏ trên màn JOB. */
  selectedPoint(focus) {
    const { teaching } = this;
    if (focus === FOCUS.VARIABLE) return teaching.points.selected;
    const id = motionTarget(teaching.jobs.lines[teaching.jobs.cursor] || '');
    return id && id !== PLACEHOLDER ? id : null;
  }

  _setGhost(key, ghost) {
    if (key === this._ghostKey) return;
    this._ghostKey = key;
    this.ghost = ghost;
    this.ghostVersion++;
  }

  _refreshGhost(focus) {
    const yrc = this.pendant.yrc;
    const id = this.selectedPoint(focus);
    const p = id ? yrc.positions.get(id) : null;
    if (!p) {
      this._setGhost('', null);
      return;
    }
    const key = `${yrc.id}|${id}|${p.x},${p.y},${p.z},${p.rz}`;
    if (key === this._ghostKey) return;
    const r = solvePoint(yrc.kin, positionToPose(p), yrc.q);
    this._setGhost(key, r.ok ? { robotId: yrc.id, pointId: id, q: r.q.slice() } : null);
  }
}
