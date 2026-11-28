// Tab 4 — "Nguyên lý" từng robot: cấu tạo & I/O · động học (sơ đồ, DH, FK/IK thay số sống) · không gian làm việc.
// Chữ lấy từ docs/robotDocs.js; mọi SỐ lấy từ config.js / kinematics. Rê chuột vào khớp (bảng hoặc sơ đồ) chỉ ghi vào
// đối tượng `highlight` {robot, joint}; View 3D đọc để tô sáng — không đổi Model. Listener uỷ quyền gắn MỘT lần.
import { ROBOT_IDS, ROBOTS, TCP_Z_MM, MAX_REACH_RATIO, zoneOf } from '../config.js';
import { MM, DEG } from '../utils/math.js';
import { dhTable, reachRadii } from '../kinematics/dh.js';
import { ROBOT_DOCS } from './docs/robotDocs.js';
import { MOTOMINI_REF, MODEL_DIFFERENCES } from './docs/motominiRef.js';
import { explainFK, explainIK, fmtMm, fmtDeg } from './docs/fkExplain.js';
import { buildKinDiagram } from './kinDiagram.js';
import { buildWorkspaceMap, workspacePoints } from './workspaceMap.js';
import { el, setText, setOn } from './dom.js';

const VIEWS = [['build', 'Cấu tạo & I/O'], ['kin', 'Động học'], ['space', 'Làm việc']];
const num = (v) => String(+v.toFixed(3));

/** Bảng đơn giản: mỗi dòng là mảng ô (chuỗi, hoặc {t, k} với k = khoá dữ liệu cho test). */
function table(parent, cls, head, rows) {
  const box = el('div', `th-table ${cls}`, '', parent);
  const h = el('div', 'th-tr th-head', '', box);
  head.forEach((t) => el('span', '', t, h));
  return rows.map((cells) => {
    const tr = el('div', 'th-tr', '', box);
    for (const c of cells) {
      const isObj = typeof c === 'object';
      const td = el('span', '', isObj ? c.t : c, tr);
      if (isObj) td.dataset.k = c.k;
    }
    return tr;
  });
}

const kv = (k, t) => ({ k, t });

export class TabTheory {
  /**
   * @param {HTMLElement} root nội dung tab
   * @param {import('../control/sim.js').Sim} sim
   * @param {{robot:string|null, joint:number}} highlight trạng thái tô sáng dùng chung với View
   */
  constructor(root, sim, highlight) {
    this.sim = sim;
    this.highlight = highlight;
    this.id = 'R1';
    this.view = 'build';

    const sel = el('div', 'seg', '', root);
    this.robotBtns = ROBOT_IDS.map((id) => this._segBtn(sel, id, () => this.select(id)));
    const sub = el('div', 'seg th-sub', '', root);
    this.viewBtns = VIEWS.map(([v, label]) => this._segBtn(sub, label, () => this.showView(v)));
    this.body = el('div', 'th-body', '', root);

    root.addEventListener('pointerover', (e) => this._hover(e.target));
    root.addEventListener('pointerout', (e) => this._hover(e.relatedTarget));
    root.addEventListener('focusin', (e) => this._hover(e.target));
    root.addEventListener('focusout', (e) => this._hover(e.relatedTarget));

    this.select('R1');
  }

  _segBtn(parent, label, onClick) {
    const b = el('button', 'seg-btn', label, parent);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  get cfg() {
    return ROBOTS[this.id];
  }

  /** Phần tử đang trỏ (hoặc null) → ghi highlight + tô đồng bộ bảng và sơ đồ. */
  _hover(target) {
    const hit = target && target.closest ? target.closest('[data-joint]') : null;
    const joint = hit ? Number(hit.getAttribute('data-joint')) : 0;
    this._setHighlight(joint);
  }

  _setHighlight(joint) {
    this.highlight.robot = joint ? this.id : null;
    this.highlight.joint = joint;
    for (const n of this.body.querySelectorAll('[data-joint]')) {
      setOn(n, 'hl', Number(n.getAttribute('data-joint')) === joint);
    }
  }

  select(id) {
    this.id = id;
    this.robotBtns.forEach((b, i) => setOn(b, 'active', ROBOT_IDS[i] === id));
    this._render();
  }

  showView(v) {
    this.view = v;
    this._render();
  }

  _render() {
    this._setHighlight(0);
    this.viewBtns.forEach((b, i) => setOn(b, 'active', VIEWS[i][0] === this.view));
    this.body.replaceChildren();
    this.live = null;
    if (this.view === 'build') this._buildStructure();
    else if (this.view === 'kin') this._buildKinematics();
    else this._buildSpace();
    this.update();
  }

  _title(text) {
    el('h3', 'sec-title', text, this.body);
  }

  // ───────────── Cấu tạo & I/O ─────────────
  _buildStructure() {
    const { cfg } = this;
    const doc = ROBOT_DOCS[this.id];
    const card = el('div', 'card', '', this.body);
    el('div', 'th-name', `${cfg.name} · ${cfg.type} · ${cfg.dof} bậc tự do · ${cfg.tool}`, card);
    el('div', 'th-p', doc.role, card);
    doc.principle.forEach((t) => el('p', 'th-p', t, this.body));

    this._title('Thông số (config.js)');
    const spec = cfg.spec;
    const lenKeys = cfg.dof === 4 ? ['L1', 'L2', 'quillStroke', 'armPlaneH', 'toolLength', 'reach'] : ['d1', 'a2', 'd4', 'd6', 'toolLength', 'reach'];
    const names = { quillStroke: 'Hành trình quill', armPlaneH: 'H (mặt phẳng tay)', toolLength: 'Lt (dài tool)', reach: 'Tầm với ngang' };
    table(this.body, 'th-2', ['Đại lượng', 'Giá trị'], [
      ...lenKeys.map((k) => [names[k] || k, kv(`spec.${k}`, `${num(spec[k] / MM)} mm`)]),
      ['HOME (BF)', kv('home', `${cfg.home_mm.x}, ${cfg.home_mm.y}, ${cfg.home_mm.z} mm`)],
      ['Z_travel · H_APP', kv('travel', `${cfg.zTravel_mm} mm · ${cfg.hApp_mm} mm`)],
      ['Đế (Three x, z) · yaw', kv('base', `${num(cfg.base.x)}, ${num(cfg.base.z)} m · ${num(cfg.yawDeg)}°`)],
      ['Bán kính đế', kv('baseRadius', `${num(cfg.baseRadius / MM)} mm`)],
      ['Vùng TCP (x; z, m)', kv('zone', this._zoneText())],
    ]);

    this._title('Khớp — rê chuột để tô sáng khâu trên 3D');
    const unit = (i) => (cfg.dof === 4 && i === 2 ? 'm' : '°');
    const rows = doc.joints.map((j, i) => {
      const u = unit(i);
      const lo = u === 'm' ? cfg.limits.min[i] / MM : cfg.limits.min[i];
      const hi = u === 'm' ? cfg.limits.max[i] / MM : cfg.limits.max[i];
      const sp = u === 'm' ? cfg.maxSpeed[i] / MM : cfg.maxSpeed[i];
      const du = u === 'm' ? 'mm' : '°';
      return [
        `J${i + 1}${j.yaskawa ? ` (${j.yaskawa})` : ''}`,
        kv(`lim.${i}`, `${num(lo)} … ${num(hi)} ${du}`),
        kv(`spd.${i}`, `${num(sp)} ${du}/s`),
      ];
    });
    table(this.body, 'th-joints', ['Khớp', 'Giới hạn', 'Tốc độ tối đa'], rows).forEach((tr, i) => {
      tr.dataset.joint = String(i + 1);
      tr.tabIndex = 0;
      el('span', 'th-motion dim', doc.joints[i].motion, tr);
    });

    this._title(`Đầu công tác — ${doc.tool}`);
    doc.toolPrinciple.forEach((t) => el('p', 'th-p', t, this.body));

    this._title('I/O robot');
    table(this.body, 'th-io', ['Tín hiệu', 'Ý nghĩa'], doc.io.map((s) => [s.sig, s.desc]));
    this._title(`Chu trình job ${this.id}`);
    const ol = el('ol', 'th-steps', '', this.body);
    doc.steps.forEach((t) => el('li', '', t, ol));
    this._buildMotoMini();
  }

  _zoneText() {
    const z = zoneOf(this.id);
    return `${num(z.xMin)} … ${num(z.xMax)}; ${num(z.zMin)} … ${num(z.zMax)}`;
  }

  _buildMotoMini() {
    if (this.cfg.dof === 4) {
      this._title('Đối chiếu máy thật');
      el('p', 'th-p dim', 'Tài liệu thí nghiệm chỉ mô tả robot 6 trục (MotoMINI). SCARA không có trục S/L/U/R/B/T nên không đối chiếu.', this.body);
      return;
    }
    const cfg = this.cfg;
    this._title('Đối chiếu MotoMINI thật ↔ mô hình');
    if (this.id === 'R4') el('p', 'th-p dim', 'R4 là robot cỡ lớn, không phải MotoMINI — bảng chỉ để so cách đặt tên trục và dải khớp.', this.body);
    el('p', 'th-p dim', `Máy thật: tải ${MOTOMINI_REF.payload_kg} kg · lặp lại ±${MOTOMINI_REF.repeatability_mm} mm · bán kính làm việc ${MOTOMINI_REF.workRadius_mm} mm · ${MOTOMINI_REF.controller}. Mô hình ${this.id}: tầm ngang ${num(cfg.spec.reach / MM)} mm. Nguồn: ${MOTOMINI_REF.source}.`, this.body);
    table(this.body, 'th-moto', ['Trục', 'Thật (°)', '°/s', `${this.id} (°)`, '°/s'], MOTOMINI_REF.axes.map((a, i) => [
      `${a.name} ↔ J${i + 1}`,
      kv(`ref.${i}`, `${a.min} … ${a.max}`),
      kv(`refspd.${i}`, String(a.speed)),
      kv(`model.${i}`, `${cfg.limits.min[i]} … ${cfg.limits.max[i]}`),
      kv(`modelspd.${i}`, String(cfg.maxSpeed[i])),
    ]));
    const ul = el('ul', 'th-steps', '', this.body);
    MODEL_DIFFERENCES.forEach((t) => el('li', '', t, ul));
  }

  // ───────────── Động học ─────────────
  _buildKinematics() {
    const { cfg } = this;
    this._title('Sơ đồ động học (mm)');
    el('div', 'th-diagram', '', this.body).appendChild(buildKinDiagram(cfg));

    this._title('Bảng DH:  Rz(θ)·Tz(d)·Tx(a)·Rx(α)');
    table(this.body, 'th-dh', ['i', 'θ', 'd (mm)', 'a (mm)', 'α'], dhTable(cfg).map((r, i) => {
      let theta = r.joint === null ? '0' : `${r.sign < 0 ? '−' : ''}J${r.joint + 1}`;
      if (r.theta0) theta += ` ${r.theta0 < 0 ? '−' : '+'} ${num(Math.abs(r.theta0) / DEG)}°`;
      const d = r.dJoint !== null ? `J${r.dJoint + 1}` : kv(`dh.d.${i}`, r.d0 ? `${r.dName} = ${num(r.d0 / MM)}` : '0');
      return [String(i + 1), theta, d, kv(`dh.a.${i}`, r.a ? `${r.aName} = ${num(r.a / MM)}` : '0'), kv(`dh.al.${i}`, `${num(r.alpha / DEG)}°`)];
    }));

    this._title('Khớp hiện tại');
    const q = el('div', 'th-q mono card', '', this.body);
    this._title('Động học thuận FK — thay số');
    const fkBox = el('div', 'th-eq', '', this.body);
    const result = el('div', 'th-result mono card', '', this.body);
    this._title('Động học nghịch IK — từ TCP hiện tại tính ngược ra khớp');
    const ikNote = el('div', 'note', '', this.body);
    const ikBox = el('div', 'th-eq', '', this.body);
    this.live = { q, fkBox, fkRows: new Map(), result, ikNote, ikBox, ikRows: new Map(), key: null };
  }

  /** Tạo/cập nhật các dòng công thức (chỉ dựng lại khi tập khoá đổi). */
  _eqRows(box, map, lines) {
    if (map.size !== lines.length || lines.some((l) => !map.has(l.key))) {
      box.replaceChildren();
      map.clear();
      for (const l of lines) {
        const row = el('div', 'th-eqrow', '', box);
        row.dataset.eq = l.key;
        map.set(l.key, {
          formula: el('div', 'th-formula', '', row),
          sub: el('div', 'th-sub-num mono dim', '', row),
          result: el('div', 'th-val mono', '', row),
        });
      }
    }
    for (const l of lines) {
      const r = map.get(l.key);
      setText(r.formula, l.formula);
      setText(r.sub, `= ${l.sub}`);
      setText(r.result, `= ${l.result}`);
    }
  }

  update() {
    const live = this.live;
    if (!live) return;
    const q = this.sim.yrcs[this.id].q;
    const key = q.map((v) => v.toFixed(6)).join(',');
    if (key === live.key) return;
    live.key = key;
    const prismatic = (i) => this.cfg.dof === 4 && i === 2;
    setText(live.q, q.map((v, i) => `J${i + 1}=${prismatic(i) ? `${fmtMm(v)} mm` : `${fmtDeg(v)}°`}`).join('  '));
    const fk = explainFK(this.cfg, q);
    this._eqRows(live.fkBox, live.fkRows, fk.lines);
    setText(live.result, `TCP (BF):  X ${fmtMm(fk.x)}  Y ${fmtMm(fk.y)}  Z ${fmtMm(fk.z)} mm  ·  yaw ${fmtDeg(fk.yaw)}°`);
    const ik = explainIK(this.cfg, q);
    this._eqRows(live.ikBox, live.ikRows, ik.lines);
    let note = ik.reason;
    if (ik.applicable) {
      note = ik.matches ? '✔ IK trả đúng bộ khớp hiện tại.'
        : 'ⓘ IK dùng cấu hình cố định (khuỷu hướng lên / J1 = θ + α) nên cho bộ khớp khác với tư thế hiện tại — cùng một TCP.';
    }
    setText(live.ikNote, note);
    setOn(live.ikNote, 'show', true);
    setOn(live.ikNote, 'good', ik.applicable && ik.matches);
    setOn(live.ikNote, 'warn', !ik.applicable);
  }

  // ───────────── Không gian làm việc ─────────────
  _buildSpace() {
    const { cfg } = this;
    this._title('Hình chiếu bằng không gian làm việc');
    el('div', 'th-diagram', '', this.body).appendChild(buildWorkspaceMap(this.id));
    const r = reachRadii(cfg);
    table(this.body, 'th-2', ['Bán kính', 'Giá trị'], [
      ['Tầm ngang tối đa', kv('radius.max', `${num(r.max / MM)} mm`)],
      [`Giới hạn làm việc (${MAX_REACH_RATIO * 100} %)`, kv('radius.safe', `${num((r.max * MAX_REACH_RATIO) / MM)} mm`)],
      [cfg.dof === 4 ? 'Gần nhất (J2 gập hết)' : 'Vai → cổ tay gần nhất (J3 gập hết)', kv('radius.min', `${num(r.min / MM)} mm`)],
    ]);
    if (cfg.dof === 6) el('p', 'th-p dim', `Cung vẽ theo dải J1 ${cfg.limits.min[0]}° … ${cfg.limits.max[0]}°. Vòng trong tính từ vai tới tâm cổ tay.`, this.body);

    this._title('Điểm làm việc (cao độ gắp/đặt)');
    table(this.body, 'th-pts', ['Điểm', 'X BF', 'Y BF', 'Z', 'r (mm)', '% tầm'], workspacePoints(this.id).map((p) => [
      p.point,
      kv(`pt.${p.point}.x`, p.x_mm.toFixed(1)),
      kv(`pt.${p.point}.y`, p.y_mm.toFixed(1)),
      kv(`pt.${p.point}.z`, String(p.z_mm)),
      kv(`pt.${p.point}.r`, p.r_mm.toFixed(0)),
      kv(`pt.${p.point}.ratio`, `${(p.ratio * 100).toFixed(1)} %`),
    ]));
    if (this.id === 'R3') el('p', 'th-p dim', `TCP chạy contour ở Z = ${TCP_Z_MM.LASER} mm (trên mặt nắp).`, this.body);
  }

  onHide() {
    this._setHighlight(0);
  }

  onShow() {
    this.update();
  }
}
