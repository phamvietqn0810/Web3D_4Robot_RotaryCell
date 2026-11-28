// Màn hình của Teach Pendant: CURRENT POSITION + Main menu JOB · VARIABLE · IN/OUT · ROBOT.
// DOM dựng một lần; danh sách job / vị trí chỉ dựng lại khi nội dung đổi (jobScreen.js, variableScreen.js).
import { MODE } from '../../control/teach/pendantModel.js';
import { FRAME_POINTS } from '../../control/teach/userFrames.js';
import { PANEL_IO } from '../../config.js';
import { DEG } from '../../utils/math.js';
import { el, setText, setOn } from '../dom.js';
import { bindHold } from './holdButton.js';
import { JobScreen } from './jobScreen.js';
import { VariableScreen } from './variableScreen.js';
import { TrialScreen } from './trialScreen.js';
import { button } from './widgets.js';

export const MENUS = Object.freeze([['job', 'JOB'], ['variable', 'VARIABLE'], ['io', 'IN/OUT'], ['robot', 'ROBOT']]);
const IO_TABS = [['manual', 'OT# bằng tay'], ['trial', 'Bảng thử · công tắc I4–I7 · phôi']];

const panelNames = (map) => Object.fromEntries(Object.entries(map).map(([name, n]) => [n, name]));
const IN_PANEL = panelNames(PANEL_IO.IN);
const OUT_PANEL = panelNames(PANEL_IO.OUT);
const IN_MEANING = ['cho phép chạy (DO_1x)', 'có việc tại trạm', 'cờ NG / ô thùng bit0', 'ô thùng bit1',
  ...[5, 6, 7, 8].map((n) => `công tắc ảo ${IN_PANEL[n]}`)];
const OUT_MEANING = ['hút / kẹp', 'vít / laser', 'DONE → PLC', '', ...[5, 6, 7, 8].map((n) => `đèn ${OUT_PANEL[n]}`)];
const f3 = (v) => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3);

export class Screens {
  /**
   * @param {HTMLElement} root
   * @param {import('../../control/teach/pendantModel.js').PendantModel} model
   * @param {() => void} refresh
   */
  constructor(root, model, refresh) {
    this.model = model;
    this.refresh = refresh;
    this.menu = 'job';
    this._stops = [];
    this._buildPosition(root);
    const bar = el('div', 'pd-menu', '', root);
    this.menuBtns = new Map();
    this.views = new Map();
    const body = el('div', 'pd-screen', '', root);
    for (const [id, label] of MENUS) {
      const b = button('pd-menubtn', label, bar);
      b.dataset.menu = id;
      b.addEventListener('click', () => this.show(id));
      this.menuBtns.set(id, b);
      const v = el('div', 'pd-view', '', body);
      v.dataset.view = id;
      this.views.set(id, v);
    }
    this.job = new JobScreen(this.views.get('job'), model, refresh);
    this.variable = new VariableScreen(this.views.get('variable'), model, refresh);
    this._stops.push(this.variable.stopHold);
    this._buildIo(this.views.get('io'));
    this._buildRobot(this.views.get('robot'));
    this.show('job');
  }

  show(id) {
    this.releaseHolds();
    if (id !== this.menu) this.model.teaching.disarm();     // phím đang chờ ENTER không theo sang màn khác
    this.menu = id;
    for (const [k, v] of this.views) {
      v.hidden = k !== id;
      setOn(this.menuBtns.get(k), 'active', k === id);
    }
    this.model.enable.touch();
    this.refresh();
  }

  releaseHolds() {
    for (const stop of this._stops) stop();
  }

  _buildPosition(root) {
    const box = el('div', 'pd-pos', '', root);
    this.posTitle = el('div', 'pd-postitle', 'CURRENT POSITION', box);
    this.jointCells = Array.from({ length: 6 }, () => el('span', 'mono pd-joint', '', box));
    this.baseLine = el('div', 'mono pd-posline', '', box);
    this.userLine = el('div', 'mono pd-posline dim', '', box);
  }

  _buildIo(v) {
    const tabs = el('div', 'pd-iotabs', '', v);
    const panes = new Map();
    const showPane = (key) => {
      this.ioTab = key;
      for (const [k, pane] of panes) {
        pane.box.hidden = k !== key;
        setOn(pane.btn, 'active', k === key);
      }
    };
    for (const [key, label] of IO_TABS) {
      const btn = button('pd-iotab', label, tabs);
      btn.dataset.iotab = key;
      btn.addEventListener('click', () => { showPane(key); this.refresh(); });
      panes.set(key, { btn, box: el('div', 'pd-iopane', '', v) });
    }
    this.trial = new TrialScreen(panes.get('trial').box, this.model, this.refresh);
    const manual = panes.get('manual').box;
    showPane(IO_TABS[0][0]);
    el('div', 'pd-viewtitle', 'IN/OUT — OT# bật/tắt bằng tay (chỉ ở TEACH)', manual);
    const cols = el('div', 'pd-io', '', manual);
    const inCol = el('div', '', '', cols);
    this.inCells = IN_MEANING.map((meaning, i) => {
      const row = el('div', 'pd-iorow', '', inCol);
      const led = el('span', 'led', '', row);
      el('span', 'mono pd-ioname', `IN#(${i + 1})`, row);
      el('span', 'dim pd-iodesc', meaning, row);
      return { row, led };
    });
    const outCol = el('div', '', '', cols);
    this.outBtns = OUT_MEANING.map((meaning, i) => {
      const row = el('div', 'pd-iorow', '', outCol);
      const b = button('pd-otbtn mono', `OT#(${i + 1})`, row);
      b.dataset.ot = String(i + 1);
      const state = el('span', 'mono pd-otstate', 'OFF', row);
      el('span', 'dim pd-iodesc', meaning, row);
      b.addEventListener('click', () => { this.model.toggleOutput(i + 1); this.refresh(); });
      return { b, state };
    });
    this.heldLine = el('div', 'pd-viewnote', '', manual);
  }

  _buildRobot(v) {
    const hold = (btn, kind) => this._stops.push(bindHold(btn,
      () => { this.model.startGoto(kind); this.refresh(); },
      () => { this.model.stopGoto(); this.refresh(); }));
    el('div', 'pd-viewtitle', 'WORK HOME POS', v);
    this.homeTarget = el('div', 'mono pd-viewnote', '', v);
    const row = el('div', 'pd-row', '', v);
    this.homeBtn = button('pd-key pd-fwd', '▶ FWD · giữ để về Home', row);
    hold(this.homeBtn, 'HOME');
    this.alignBtn = button('pd-key pd-align', 'Dựng tool thẳng xuống (giữ)', row);
    hold(this.alignBtn, 'ALIGN');
    this.homeState = el('div', 'pd-viewnote', '', v);

    el('div', 'pd-viewtitle', 'USER FRAME (ORG / XX / XY — khung nằm ngang)', v);
    this.frameRows = FRAME_POINTS.map((name) => {
      const r = el('div', 'pd-framerow', '', v);
      const b = button('pd-key pd-record', `Ghi ${name}`, r);
      b.dataset.point = name;
      b.addEventListener('click', () => { this.model.recordFramePoint(name); this.refresh(); });
      return { name, b, value: el('span', 'mono pd-framevalue', '', r) };
    });
    const act = el('div', 'pd-row', '', v);
    this.buildBtn = button('pd-key pd-build', 'Tạo khung', act);
    this.buildBtn.addEventListener('click', () => { this.model.buildFrame(); this.refresh(); });
    this.clearBtn = button('pd-key pd-clear', 'Xoá khung', act);
    this.clearBtn.addEventListener('click', () => { this.model.clearFrame(); this.refresh(); });
    this.frameState = el('div', 'pd-viewnote', '', v);
  }

  update() {
    this._updatePosition();
    if (this.menu === 'job') this.job.update();
    else if (this.menu === 'variable') this.variable.update();
    else if (this.menu === 'io') {
      if (this.ioTab === 'trial') this.trial.update();
      this._updateIo();
    } else this._updateRobot();
  }

  _updatePosition() {
    const p = this.model.currentPosition();
    this.jointCells.forEach((cell, i) => {
      const j = p.joints[i];
      setText(cell, j ? `J${i + 1} ${f3(j.value)}${j.unit}` : '');
    });
    const line = (name, q) => `${name}  X ${f3(q.x)}  Y ${f3(q.y)}  Z ${f3(q.z)}  Rz ${f3(q.rz)}`;
    setText(this.baseLine, line('BASE', p.base));
    setText(this.userLine, p.user ? line('USER', p.user) : 'USER  (chưa có User Frame)');
  }

  _updateIo() {
    const y = this.model.yrc;
    this.inCells.forEach((c, i) => setOn(c.row, 'on', !!y.in[i + 1]));
    this.outBtns.forEach((c, i) => {
      const on = !!y.out[i + 1];
      setOn(c.b, 'on', on);
      setOn(c.b, 'locked', this.model.mode !== MODE.TEACH);
      setText(c.state, on ? 'ON' : 'OFF');
    });
    setText(this.heldLine, y.tool.held ? `Tool đang giữ vật: ${y.tool.held.id}` : 'Tool không giữ vật');
  }

  _updateRobot() {
    const m = this.model;
    const y = m.yrc;
    const h = y.positions.get('P001');
    setText(this.homeTarget, `P001  X ${f3(h.x)}  Y ${f3(h.y)}  Z ${f3(h.z)}  Rz ${f3(h.rz)}`);
    setText(this.homeState, y.isHome() ? '✔ Robot đang ở Work Home Pos' : '⚠ Robot lệch Work Home Pos — START bị chặn');
    setOn(this.homeState, 'good', y.isHome());
    const teach = m.mode === MODE.TEACH;
    this.alignBtn.hidden = y.cfg.dof !== 6;
    for (const b of [this.homeBtn, this.alignBtn, this.buildBtn, this.clearBtn]) setOn(b, 'locked', !teach);
    const points = m.frames.points(m.robotId);
    for (const r of this.frameRows) {
      setOn(r.b, 'locked', !teach);
      const p = points[r.name];
      setText(r.value, p ? `X ${f3(p.x * 1000)}  Y ${f3(p.y * 1000)}  Z ${f3(p.z * 1000)}` : '— chưa ghi —');
    }
    const frame = m.frames.get(m.robotId);
    setText(this.frameState, frame
      ? `Khung đang dùng: gốc (${f3(frame.origin.x * 1000)}, ${f3(frame.origin.y * 1000)}, ${f3(frame.origin.z * 1000)}) mm · θ = ${(frame.theta / DEG).toFixed(3)}°`
      : 'Chưa có User Frame');
  }
}
