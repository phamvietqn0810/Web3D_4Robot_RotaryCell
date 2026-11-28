// Tab 2 — Điều khiển tay (Manual Jog) & động học thuận FK.
// Chọn robot R1…R4, kéo thanh trượt / bấm −/+ (bước 1° hoặc 5°, giữ chuột để lặp) / nhập góc cho từng khớp.
// Chỉ cho jog khi PLC IDLE (Sim.manualStatus); YRC.jogTo từ chối nếu vượt giới hạn khớp hoặc TCP ra ngoài vùng AABB.
// Bảng FK tính ĐỘC LẬP từ khớp hiện tại (kin.fk), hiển thị Base Frame (mm, °) và thế giới (m).
import { ROBOT_IDS, ROBOTS } from '../config.js';
import { DEG, MM } from '../utils/math.js';
import { positionToPose } from '../control/inform/positions.js';
import { el, setText, setOn, setDisabled } from './dom.js';

const HOLD_DELAY = 400;     // ms thực — giữ nút tới lúc bắt đầu lặp
const HOLD_PERIOD = 80;     // ms thực — chu kỳ lặp khi giữ
const STEPS = [1, 5];       // bước jog (° hoặc mm cho J3 SCARA)

export class TabJog {
  /**
   * @param {HTMLElement} root nội dung tab
   * @param {import('../control/sim.js').Sim} sim
   */
  constructor(root, sim) {
    this.sim = sim;
    this.id = 'R1';
    this.step = STEPS[0];
    this.rows = [];
    this._hold = null;
    this._w = { x: 0, y: 0, z: 0 };
    this._warn = '';

    const sel = el('div', 'seg', '', root);
    this.robotBtns = ROBOT_IDS.map((id) => {
      const b = el('button', 'seg-btn', id, sel);
      b.type = 'button';
      b.title = `${ROBOTS[id].name} — ${ROBOTS[id].tool}`;
      b.addEventListener('click', () => this.select(id));
      return b;
    });
    this.title = el('div', 'dim jog-title', '', root);
    this.lock = el('div', 'note lock', '', root);
    this.warn = el('div', 'note warn', '', root);

    const stepRow = el('div', 'jog-steprow', '', root);
    el('span', 'dim', 'Bước jog', stepRow);
    this.stepBtns = STEPS.map((s) => {
      const b = el('button', 'seg-btn', `${s}°`, stepRow);
      b.type = 'button';
      b.title = `Mỗi lần bấm ${s}° (J3 của SCARA: ${s} mm)`;
      b.addEventListener('click', () => { this.step = s; });
      return b;
    });
    this.servoBtn = el('button', 'mini-btn servo', 'SERVO ON', stepRow);
    this.servoBtn.type = 'button';
    this.servoBtn.title = 'Gửi lệnh HSES 0x83 (SERVO ON/OFF) tới máy chủ robot';
    this.servoBtn.addEventListener('click', () => sim.udp.setServo(this.id, !sim.yrcs[this.id].servoOn));

    this.jointBox = el('div', 'jog-joints', '', root);

    el('h3', 'sec-title', 'Động học thuận FK (TCP)', root);
    const fk = el('div', 'fk-grid', '', root);
    this.fk = {};
    [['x', 'X (mm)'], ['y', 'Y (mm)'], ['z', 'Z (mm)'], ['rz', 'Rz (°)'], ['wx', 'X thế giới (m)'], ['wy', 'Y thế giới (m)'], ['wz', 'Z thế giới (m)']]
      .forEach(([k, label]) => {
        const c = el('div', 'fk-cell', '', fk);
        el('span', 'dim', label, c);
        this.fk[k] = el('span', 'mono fk-val', '0.000', c);
      });
    this.homeNote = el('div', 'note show', '', root);

    const acts = el('div', 'jog-actions', '', root);
    this.homeBtn = el('button', 'act-btn', 'Về HOME', acts);
    this.homeBtn.type = 'button';
    this.homeBtn.addEventListener('click', () => this._result(sim.yrcs[this.id].jogTo(sim.yrcs[this.id].homeQ)));
    this.posSel = el('select', 'pos-sel', '', acts);
    this.gotoBtn = el('button', 'act-btn', 'Tới P###', acts);
    this.gotoBtn.type = 'button';
    this.gotoBtn.addEventListener('click', () => this._gotoP());
    for (const b of [this.homeBtn, this.gotoBtn]) b._tip = b.textContent;

    this.select('R1');
  }

  get yrc() {
    return this.sim.yrcs[this.id];
  }

  _toDisp(i, q) {
    return this.yrc.lim.kinds[i] === 'p' ? q / MM : q / DEG;
  }

  _fromDisp(i, v) {
    return this.yrc.lim.kinds[i] === 'p' ? v * MM : v * DEG;
  }

  /** Chọn robot: dựng lại các hàng khớp (≤ 6), danh sách P###. */
  select(id) {
    this._stopHold();
    this.id = id;
    this.robotBtns.forEach((b, i) => setOn(b, 'active', ROBOT_IDS[i] === id));
    const y = this.yrc;
    setText(this.title, `${y.cfg.name} · ${y.cfg.type} · ${y.cfg.tool}`);
    this.jointBox.replaceChildren();
    this.rows = y.q.map((_, i) => this._buildRow(i));
    this._buildPosOptions();
    this._warn = '';
    this._lastMsg = null;
  }

  /** Danh sách "Tới P###" — dựng lại khi đổi robot hoặc bảng điểm đổi (dạy / xoá điểm trên Pendant). */
  _buildPosOptions() {
    const y = this.yrc;
    const chosen = this.posSel.value;
    this._posVer = y.posVersion;
    this.posSel.replaceChildren();
    for (const p of y.positions.values()) {
      const o = el('option', '', `${p.id} · ${p.name}`, this.posSel);
      o.value = p.id;
    }
    if (y.positions.has(chosen)) this.posSel.value = chosen;
  }

  _buildRow(i) {
    const y = this.yrc;
    const prismatic = y.lim.kinds[i] === 'p';
    const unit = prismatic ? 'mm' : '°';
    const lo = this._toDisp(i, y.lim.min[i]);
    const hi = this._toDisp(i, y.lim.max[i]);
    const row = el('div', 'jog-row', '', this.jointBox);
    el('span', 'jog-name', `J${i + 1}`, row);
    const minus = el('button', 'step-btn', '−', row);
    const slider = el('input', 'jog-slider', '', row);
    slider.type = 'range';
    slider.min = String(lo);
    slider.max = String(hi);
    slider.step = '0.1';
    const plus = el('button', 'step-btn', '+', row);
    const num = el('input', 'jog-num', '', row);
    num.type = 'number';
    num.step = '0.1';
    num.setAttribute('aria-label', `Góc J${i + 1} (${unit})`);
    const sub = el('span', 'jog-sub mono dim', '', row);
    for (const b of [minus, plus, slider, num]) b._tip = '';
    minus.type = 'button';
    plus.type = 'button';

    const nudge = (dir) => this._apply(i, this._toDisp(i, this.yrc.jogTarget[i]) + dir * this.step);
    for (const [b, dir] of [[minus, -1], [plus, 1]]) {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this._startHold(() => nudge(dir)); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => this._stopHold());
      b.addEventListener('click', (e) => { if (e.detail === 0) nudge(dir); });   // bàn phím (Enter/Space)
    }
    slider.addEventListener('input', () => this._apply(i, Number(slider.value)));
    num.addEventListener('change', () => this._apply(i, Number(num.value)));
    return { slider, num, sub, minus, plus, lo, hi, unit };
  }

  _startHold(fn) {
    this._stopHold();
    fn();
    this._hold = { t: setTimeout(() => { this._hold.t = setInterval(fn, HOLD_PERIOD); }, HOLD_DELAY) };
  }

  _stopHold() {
    if (!this._hold) return;
    clearTimeout(this._hold.t);
    clearInterval(this._hold.t);
    this._hold = null;
  }

  _result(r) {
    this._warn = r.ok ? '' : `⚠ ${r.reason}`;
  }

  /** Đặt khớp i tới giá trị hiển thị `v` (° hoặc mm); chặn + cảnh báo nếu vượt giới hạn / ra ngoài vùng. */
  _apply(i, v) {
    const st = this._gate();
    if (st) { this._warn = `⚠ ${st}`; return; }
    const row = this.rows[i];
    if (!Number.isFinite(v)) return;
    if (v < row.lo - 1e-9 || v > row.hi + 1e-9) {
      this._warn = `⚠ J${i + 1} = ${v.toFixed(1)}${row.unit} vượt giới hạn [${row.lo} … ${row.hi}]${row.unit}`;
      return;
    }
    const target = this.yrc.jogTarget.slice();
    target[i] = this._fromDisp(i, v);
    this._result(this.yrc.jogTo(target));
  }

  /** Lý do KHÔNG được jog (chuỗi) hoặc '' nếu được. */
  _gate() {
    const st = this.sim.manualStatus();
    if (!st.ok) return st.reason;
    return this.yrc.servoOn ? '' : 'Servo đang OFF — bật SERVO ON';
  }

  _gotoP() {
    const y = this.yrc;
    const gate = this._gate();
    if (gate) { this._warn = `⚠ ${gate}`; return; }
    const p = y.positions.get(this.posSel.value);
    if (p) this._result(y.moveTo(positionToPose(p), 'MOVJ'));
  }

  onHide() {
    this._stopHold();
  }

  update() {
    const y = this.yrc;
    if (y.posVersion !== this._posVer) this._buildPosOptions();
    const gate = this._gate();
    const locked = gate !== '';
    setText(this.lock, locked ? `🔒 Jog bị khoá: ${gate}` : '');
    setOn(this.lock, 'show', locked);
    const msg = this._warn || (y.jogMessage ? `⚠ ${y.jogMessage}` : '');
    setText(this.warn, msg);
    setOn(this.warn, 'show', msg !== '');

    this.stepBtns.forEach((b, i) => setOn(b, 'active', STEPS[i] === this.step));
    const { plc } = this.sim;
    setText(this.servoBtn, y.servoOn ? 'SERVO ON' : 'SERVO OFF');
    setOn(this.servoBtn, 'on', y.servoOn);
    setDisabled(this.servoBtn, plc.running || !plc.remote,
      plc.running ? 'Không đổi servo khi hệ đang RUN' : 'Pendant đang giữ quyền (TEACH/PLAY)');
    setDisabled(this.homeBtn, locked, gate);
    setDisabled(this.gotoBtn, locked, gate);
    setDisabled(this.posSel, locked, gate);

    const tgt = y.jogTarget;
    this.rows.forEach((r, i) => {
      for (const c of [r.slider, r.num, r.minus, r.plus]) setDisabled(c, locked, gate);
      const cur = this._toDisp(i, y.q[i]);
      if (document.activeElement !== r.slider && document.activeElement !== r.num) {
        const t = this._toDisp(i, tgt[i]);
        const ts = t.toFixed(3);
        if (r.num._v !== ts) { r.num._v = ts; r.num.value = ts; r.slider.value = String(t); }
      }
      setText(r.sub, `hiện tại ${cur.toFixed(3)}${r.unit}  ·  [${r.lo} … ${r.hi}]`);
    });

    const f = y.kin.fk(y.q);                 // FK độc lập từ khớp hiện tại (cấp phát nhỏ, ≤ 10 Hz)
    const w = y.getTcpWorld(this._w);
    setText(this.fk.x, (f.x / MM).toFixed(3));
    setText(this.fk.y, (f.y / MM).toFixed(3));
    setText(this.fk.z, (f.z / MM).toFixed(3));
    setText(this.fk.rz, (f.yaw / DEG).toFixed(3));
    setText(this.fk.wx, w.x.toFixed(4));
    setText(this.fk.wy, w.y.toFixed(4));
    setText(this.fk.wz, w.z.toFixed(4));
    const home = y.isHome();
    setText(this.homeNote, home ? '✔ Robot ở HOME — có thể START' : '⚠ Robot lệch HOME — START bị chặn cho tới khi "Về HOME"');
    setOn(this.homeNote, 'warn', !home);
    setOn(this.homeNote, 'good', home);
  }
}
