// Bảng PLAY của Pendant (thay vùng phím trục khi ở chế độ PLAY): chu kỳ STEP / 1 CYCLE / AUTO, START / HOLD, công tắc
// ảo I4…I7 và đèn Q4…Q7, chạy khô → triển khai / khôi phục job chu trình. Chỉ gọi API của JobRunner / Sandbox /
// Deployment (không chứa logic điều khiển).
import { CYCLES, RUN } from '../../control/teach/jobRunner.js';
import { PANEL_IO, DEPLOY } from '../../config.js';
import { el, setText, setOn, setAttr } from '../dom.js';
import { button, pad4 } from './widgets.js';

const STATE_TEXT = Object.freeze({
  [RUN.RUNNING]: '▶ đang chạy',
  [RUN.HOLD]: '❚❚ HOLD',
  [RUN.STEP]: '❚❚ chờ START cho bước kế',
  [RUN.PAUSE]: '❚❚ PAUSE trong job — START để chạy tiếp',
  [RUN.DONE]: '■ đã xong',
  [RUN.ERROR]: '⚠ lỗi',
});

export class PlayPanel {
  /**
   * @param {HTMLElement} root
   * @param {import('../../control/teach/pendantModel.js').PendantModel} model
   * @param {() => void} refresh
   */
  constructor(root, model, refresh) {
    this.model = model;
    this.refresh = refresh;
    this.box = el('div', 'pd-play', '', root);
    this._buildRun(this.box);
    this._buildPanelIo(this.box);
    this._buildDeploy(this.box);
  }

  _do(fn) {
    fn();
    this.refresh();
  }

  /** Job mà PLAY / chạy khô nhắm tới: job gốc của lượt đang chạy, nếu không có thì job đang chọn ở màn JOB. */
  _target() {
    const run = this.model.runner.info();
    return run && run.robotId === this.model.robotId ? run.root : this.model.teaching.jobs.name;
  }

  _buildRun(v) {
    this.title = el('div', 'pd-viewtitle', '', v);
    const cycles = el('div', 'pd-row pd-cycles', '', v);
    this.cycleBtns = CYCLES.map((c) => {
      const b = button('pd-key pd-cycle', c, cycles, `Chu kỳ ${c}`);
      b.dataset.cycle = c;
      b.addEventListener('click', () => this._do(() => this.model.runner.setCycle(c)));
      return b;
    });
    const row = el('div', 'pd-row', '', v);
    this.startBtn = button('pd-key pd-start', '▶ START', row, 'Chạy / chạy tiếp job đang chọn (cần SERVO ON READY)');
    this.startBtn.addEventListener('click', () => this._do(() => this.model.runner.start()));
    this.holdBtn = button('pd-key pd-hold', '❚❚ HOLD', row, 'Tạm dừng; START chạy tiếp');
    this.holdBtn.addEventListener('click', () => this._do(() => this.model.runner.hold()));
    this.state = el('div', 'pd-viewnote pd-runstate mono', '', v);
  }

  _buildPanelIo(v) {
    el('div', 'pd-viewtitle', 'CONTROL PANEL · công tắc ảo / đèn', v);
    const sw = el('div', 'pd-row', '', v);
    this.switchBtns = Object.entries(PANEL_IO.IN).map(([name, n]) => {
      const b = button('pd-key pd-pswitch', name, sw, `${name} = IN#(${n})`);
      b.dataset.switch = name;
      b.addEventListener('click', () => this._do(() => this.model.sandbox.setSwitch(name, !this.model.sandbox.switches[name])));
      return { name, b };
    });
    const lamps = el('div', 'pd-row pd-plamps', '', v);
    this.lamps = Object.entries(PANEL_IO.OUT).map(([name, n]) => {
      const cell = el('span', 'pd-lamp', '', lamps);
      cell.dataset.lamp = name;
      cell.title = `${name} = OT#(${n})`;
      el('span', 'led', '', cell);
      el('span', 'mono', name, cell);
      return { name, cell };
    });
    el('div', 'pd-hint dim', 'Cấp phôi chạy thử: IN/OUT → Bảng thử', v);
  }

  _buildDeploy(v) {
    el('div', 'pd-viewtitle', `TRIỂN KHAI VÀO CHU TRÌNH (chạy khô ≥ ${DEPLOY.MIN_CYCLES} chu kỳ)`, v);
    this.cycleJob = el('div', 'pd-viewnote pd-cyclejob', '', v);
    const row = el('div', 'pd-row pd-deploy', '', v);
    this.dryBtn = button('pd-key pd-dryrun', 'Chạy khô', row, 'Chạy thử job đang chọn trong chu trình trên một bản sao của ô');
    this.dryBtn.addEventListener('click', () => this._do(() => {
      const d = this.model.deploy;
      if (d.running) d.cancelDryRun();
      else d.startDryRun(this.model.robotId, this._target());
    }));
    this.deployBtn = button('pd-key pd-deploybtn', 'Triển khai', row);
    this.deployBtn.addEventListener('click', () => this._do(() => this.model.deploy.deploy(this.model.robotId, this._target())));
    this.restoreBtn = button('pd-key pd-restore', 'Khôi phục job gốc', row);
    this.restoreBtn.addEventListener('click', () => this._do(() => this.model.deploy.restore(this.model.robotId)));
    this.report = el('div', 'pd-viewnote pd-report', '', v);
  }

  update() {
    const m = this.model;
    const { runner, sandbox, deploy } = m;
    const id = m.robotId;
    const job = this._target();
    setText(this.title, `PLAY · ${id} · job ${job}${job === id ? ' (job gốc)' : ''}`);
    for (const b of this.cycleBtns) setOn(b, 'active', b.dataset.cycle === runner.cycle);
    const run = runner.info();
    setOn(this.startBtn, 'running', !!run && run.state === RUN.RUNNING);
    setOn(this.holdBtn, 'running', !!run && run.state === RUN.HOLD);
    setText(this.state, run
      ? `${STATE_TEXT[run.state]} · ${run.job} dòng ${pad4(Math.max(0, run.line))} · ${run.status} · xong ${run.cycles} lượt`
      : 'Chưa chạy. Chọn job ở màn JOB, nhấn SERVO ON READY rồi START.');
    setAttr(this.state, 'data-kind', run && run.state === RUN.ERROR ? 'error' : '');

    for (const { name, b } of this.switchBtns) {
      const on = sandbox.switches[name];
      setText(b, `${name} ${on ? 'ON' : 'OFF'}`);
      setOn(b, 'on', on);
      setAttr(b, 'aria-pressed', String(on));
    }
    for (const { name, cell } of this.lamps) setOn(cell, 'on', sandbox.lamp(id, name));
    this._updateDeploy(deploy, id, job);
  }

  _updateDeploy(deploy, id, job) {
    const main = deploy.jobOf(id);
    setText(this.cycleJob, `Chu trình ${id} đang dùng: ${main === id ? 'job gốc' : `${main} (đã triển khai)`}`);
    setOn(this.cycleJob, 'deployed', main !== id);
    const s = deploy.session;
    setText(this.dryBtn, s ? 'Huỷ chạy khô' : 'Chạy khô');
    setOn(this.dryBtn, 'locked', !s && job === id);
    const block = deploy.deployBlock(id, job);
    setOn(this.deployBtn, 'locked', !!block);
    setAttr(this.deployBtn, 'title', block || `Chu trình ${id} sẽ chạy job ${job}`);
    setOn(this.restoreBtn, 'locked', main === id);
    let text = '';
    let kind = '';
    const r = deploy.report;
    if (s) text = `Đang chạy khô ${s.job}: chu kỳ ${s.dry.cycles}…`;
    else if (r && r.robotId === id) {
      text = r.passed ? `✔ ${r.job}: ĐẠT ${r.cycles} chu kỳ, 0 vi phạm vùng, bảo toàn vật, OT#(3) đúng`
        : `✖ ${r.job}: ${r.reason}`;
      kind = r.passed ? 'good' : 'error';
    }
    setText(this.report, text);
    setAttr(this.report, 'title', text);
    setAttr(this.report, 'data-kind', kind);
  }
}
