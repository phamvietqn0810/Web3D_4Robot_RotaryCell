// Bộ điều khiển robot kiểu YRC1000micro (Model thuần): ghép bộ thông dịch INFORM + quỹ đạo (MOVJ/MOVL) + giới hạn khớp
// + I/O robot (IN#/OT#) + đầu công tác. Robot (View) chỉ đọc `q`; PLC chỉ giao tiếp qua IN#/OT# (CLAUDE.md §6.2).
//   IN#(1) cho phép chạy chu trình · IN#(2) có việc · IN#(3) NG (R1) / bit0 ô thùng (R4) · IN#(4) bit1 ô thùng (R4)
//   OT#(1) hút/kẹp · OT#(2) vít/laser · OT#(3) DONE (báo xong trạm → PLC)
import { ROBOTS, WORK_Y, UDP, TEACH, zoneOf } from '../config.js';
import { MM, DEG, clamp } from '../utils/math.js';
import { EventBus } from '../utils/eventBus.js';
import { getKin } from '../kinematics/robotKin.js';
import { violation } from '../kinematics/limits.js';
import { MoveL } from '../kinematics/trajectory.js';
import { parseProgram } from './inform/parser.js';
import { Interpreter, STATUS, ERR } from './inform/interpreter.js';
import { buildMotion, sampleMotion } from './inform/motion.js';
import { USER_MOTION } from './userMotion.js';
import { Variables } from './inform/variables.js';
import { buildPositions, positionToPose, applyVisionPlan } from './inform/positions.js';
import { PROGRAMS } from './inform/programs/index.js';
import { ToolModel } from './toolModel.js';

const HOME_TOL = 0.001;       // m — "ở HOME" khi TCP cách điểm HOME ≤ 1 mm (và tool hướng xuống)
const IO_COUNT = 8;

export class YRC {
  /**
   * @param {string} robotId
   * @param {{cell:import('./cellLogic.js').CellLogic, program?:string[]}} deps
   */
  constructor(robotId, { cell, program = PROGRAMS[robotId] }) {
    this.id = robotId;
    this.cfg = ROBOTS[robotId];
    this.kin = getKin(this.cfg);
    this.lim = this.kin.limits;
    this.positions = buildPositions(robotId);
    this.posVersion = 0;                  // tăng khi bảng điểm đổi: SET P### P###, dạy / xoá điểm (UI dựng lại bảng)
    this.onUserPoint = null;              // (id, {x,y,z,rz}) — job ghi điểm người dùng ⇒ kho dạy lưu lại
    this.vars = new Variables();          // B / I / D của bộ điều khiển này
    this.programLines = program;
    this.parsed = parseProgram(program, { positions: this.positions });
    if (this.parsed.errors.length) {
      const e = this.parsed.errors[0];
      throw new Error(`INFORM ${robotId}: dòng ${e.line}: ${e.message}`);
    }
    this.in = new Array(IO_COUNT + 1).fill(false);    // chỉ số 1…8 (0 bỏ trống cho đúng cú pháp IN#(n))
    this.out = new Array(IO_COUNT + 1).fill(false);
    this.tool = new ToolModel(robotId, cell, (o) => this.getTcpWorld(o), () => this.getToolYawWorld());
    this.held = false;
    this.servoOn = true;                // SERVO ON/OFF (lệnh HSES 0x83); OFF ⇒ robot đứng yên, không cho START
    this.fault = null;
    this.jogMessage = null;             // lý do jog/di chuyển tay bị huỷ giữa chừng (UI hiển thị)
    this._motion = null;
    this._jog = null;                   // { q, frac } — đang tiến dần tới khớp đích (jog / lệnh di chuyển tay)
    this._zone = zoneOf(robotId);
    this._ik = { ok: false, error: null, q: [] };
    this._pose = { x: 0, y: 0, z: 0, yaw: 0 };
    this._fk = this.kin.fk(new Array(this.cfg.dof).fill(0));
    this._cand = new Array(this.cfg.dof).fill(0);
    this._w = { x: 0, y: 0, z: 0 };

    const h = this.positions.get('P001');
    this.q = new Array(this.cfg.dof).fill(0);
    const r = this.kin.ik(positionToPose(h));
    if (!r.ok) throw new Error(`IK HOME ${robotId}: ${r.error}`);
    for (let i = 0; i < this.q.length; i++) this.q[i] = r.q[i];
    this.homeQ = this.q.slice();        // khớp tại HOME (nút "Về HOME" của tab Jog)
    this._home = { x: h.x * MM, y: h.y * MM, z: h.z * MM };

    // Hệ BF → thế giới (giải tích, không cấp phát): world.x = bx + (c·x − s·y), world.z = bz − (s·x + c·y).
    const yaw = this.cfg.yawDeg * DEG;
    this._c = Math.cos(yaw);
    this._s = Math.sin(yaw);

    this.events = new EventBus();         // 'error' — lỗi của BẤT KỲ bộ thông dịch nào đang gắn với robot này
    this.mainJob = robotId;               // job chính của chu trình: job gốc, hoặc job người dùng đã triển khai
    this.run = null;                      // lượt chạy job người dùng (TEST / PLAY): job gốc đứng yên chờ
    this.runHeld = false;                 // HOLD của lượt chạy (độc lập với hold() của E-Stop)
    this._host = {
      readIn: (n) => this.in[n],
      setOut: (n, on) => this._setOut(n, on),
      startMove: (node, vj) => this._startMove(node, vj),
      moveBusy: () => this._motion !== null,
      stopMove: () => { this._motion = null; },
      copyPosition: (dst, src) => this._copyPosition(dst, src),
      vars: this.vars,
    };
    this.interp = this._makeInterp({ [robotId]: this.parsed });
  }

  _makeInterp(jobs) {
    const interp = new Interpreter(jobs, this._host);
    interp.events.on('error', (e) => this.events.emit('error', e));
    return interp;
  }

  /** Bắt đầu chạy job chính (vòng lặp chờ IN#(1)). */
  start() {
    this.interp.start(this.mainJob);
  }

  /** Dòng lệnh của job mà bộ thông dịch đang đứng trong đó (job gốc, job triển khai hoặc job đang TEST / PLAY). */
  activeNodes() {
    const jobs = this.interp.jobs;
    return (jobs[this.interp.currentJob] || jobs[this.mainJob] || this.parsed).nodes;
  }

  // ───────────── Job trong chu trình (triển khai / khôi phục) ─────────────

  /**
   * Thay job chính của chu trình. Chỉ gọi khi ô đang rảnh (teach/deploy.js kiểm). Bỏ trống ⇒ khôi phục job gốc.
   * @param {Object<string,object>|null} [jobs] job đã parse theo tên (gồm job được CALL)
   * @param {string} [main]
   */
  setProgram(jobs = null, main = this.id) {
    if (this.run) throw new Error(`${this.id}: đang chạy job người dùng, không thay được job chu trình`);
    this.interp.stopPulses();
    if (this.out[3]) this._setOut(3, false);
    this._motion = null;
    this.mainJob = jobs ? main : this.id;
    this.interp = this._makeInterp(jobs || { [this.id]: this.parsed });
    this.start();
    if (this.held) this.interp.hold();
  }

  // Lượt chạy TEST / PLAY (attachRun, holdRun…) và bước FWD / BWD: control/userMotion.js gắn vào lớp này.

  get status() {
    return this.fault ? STATUS.ERROR : this.interp.status;
  }

  get currentLine() {
    return this.interp.currentLine;
  }

  /** Tạm dừng / chạy tiếp: khớp đứng yên ngay (≤ 1 bước), chạy tiếp liên tục từ đúng chỗ dừng. */
  hold() {
    this.held = true;
    this.interp.hold();
  }

  resume() {
    this.held = false;
    this.interp.resume();
  }

  /** Chạy tiếp sau lệnh PAUSE trong job. */
  unpause() {
    return this.interp.unpause();
  }

  /** SET P### P###: chép toạ độ vào điểm người dùng (điểm nhà máy không bao giờ bị ghi đè). */
  _copyPosition(dst, src) {
    const from = this.positions.get(src);
    const n = Number(dst.slice(1));
    const [lo, hi] = TEACH.USER_P_RANGE;
    if (!from || !(n >= lo && n <= hi)) return false;
    this.positions.set(dst, { id: dst, name: `chép từ ${src}`, x: from.x, y: from.y, z: from.z, rz: from.rz });
    this.posVersion++;
    if (this.onUserPoint) this.onUserPoint(dst, { x: from.x, y: from.y, z: from.z, rz: from.rz });
    return true;
  }

  _setOut(n, on) {
    this.out[n] = on;
    if (n === 1 || n === 2) this.tool.setOutput(n, on);
  }

  /** Ghi OT#(n) bằng tay (màn IN/OUT của Teach Pendant). */
  setOutput(n, on) {
    this._setOut(n, on);
  }

  /** Tiến dt_sim (s): chuyển động → thông dịch → tool. */
  step(dt) {
    if (this.held) return;
    if (!this.servoOn) { this.tool.update(dt); return; }   // mất servo: khớp và job đứng yên, đầu công tác (khí) vẫn chạy
    this._advanceMotion(dt);
    this._advanceJog(dt);
    if (!this.runHeld) this.interp.update(dt);
    this.tool.update(dt);
  }

  // ───────────── Di chuyển tay (jog / lệnh HSES 0x8A, 0x8B) — chỉ khi PLC IDLE (Sim.manualStatus kiểm) ─────────────

  /** Đích jog hiện tại (khớp); không jog thì là khớp hiện tại. */
  get jogTarget() {
    return this._jog ? this._jog.q : this.q;
  }

  get jogging() {
    return this._jog !== null || this._motion !== null;
  }

  /** TCP (BF → thế giới) của FK `f` có nằm trong vùng AABB của robot không. */
  tcpInZone(f) {
    const w = this._toWorld(f, this._w);
    const z = this._zone;
    return w.x >= z.xMin && w.x <= z.xMax && w.z >= z.zMin && w.z <= z.zMax && w.y >= z.yMin && w.y <= z.yMax;
  }

  _toWorld(f, out) {
    out.x = this.cfg.base.x + (this._c * f.x - this._s * f.y);
    out.y = WORK_Y + f.z;
    out.z = this.cfg.base.z - (this._s * f.x + this._c * f.y);
    return out;
  }

  /**
   * Tiến dần (các khớp tới đích cùng lúc) tới khớp đích `q` (rad / m). Từ chối nếu vượt giới hạn khớp hoặc
   * TCP đích nằm ngoài vùng AABB của robot (CLAUDE.md §5.2). Gọi lại để đổi đích khi đang kéo thanh trượt.
   * @param {number[]} q khớp đích
   * @param {number} [speedFrac] tỉ lệ tốc độ khớp tối đa (0…1]
   * @returns {{ok:boolean, reason?:string}}
   */
  jogTo(q, speedFrac = UDP.JOG_SPEED_FRAC) {
    if (this.fault) return { ok: false, reason: 'robot đang báo lỗi' };
    if (!this.servoOn) return { ok: false, reason: 'servo đang OFF' };
    if (this._motion) return { ok: false, reason: 'robot đang chuyển động' };
    const bad = violation(q, this.lim);
    if (bad !== -1) return { ok: false, reason: `J${bad + 1} vượt giới hạn khớp` };
    if (!this.tcpInZone(this.kin.fk(q, this._fk))) return { ok: false, reason: `TCP đích ra ngoài vùng ${this._zone.id}` };
    this._jog = { q: q.slice(), frac: clamp(speedFrac, 0.01, 1) };
    this.jogMessage = null;
    return { ok: true };
  }

  /**
   * Di chuyển tay tới pose BF (m, rad): MOVJ = nội suy khớp, MOVL = đường thẳng TCP.
   * @param {{x:number,y:number,z:number,yaw:number}} pose
   * @param {'MOVJ'|'MOVL'} op
   * @param {number} speed MOVJ: tỉ lệ tốc độ khớp (0…1]; MOVL: m/s
   * @returns {{ok:boolean, reason?:string}}
   */
  moveTo(pose, op = 'MOVJ', speed = UDP.JOG_SPEED_FRAC) {
    this._ik.q = this.q.slice();
    const r = this.kin.ik(pose, this._ik);
    if (!r.ok) return { ok: false, reason: `IK ${r.error}` };
    if (op === 'MOVJ') return this.jogTo(r.q, speed);
    if (this._jog || this._motion) return { ok: false, reason: 'robot đang chuyển động' };
    if (!this.servoOn || this.fault) return { ok: false, reason: this.fault || 'servo đang OFF' };
    if (!this.tcpInZone(this.kin.fk(r.q, this._fk))) return { ok: false, reason: `TCP đích ra ngoài vùng ${this._zone.id}` };
    const f = this.kin.fk(this.q, this._fk);
    const m = new MoveL({ x: f.x, y: f.y, z: f.z, yaw: f.yaw }, pose, speed, (p, o) => this.kin.ik(p, o), this.q);
    this._motion = { kind: 'L', m, t: 0, duration: m.duration };
    return { ok: true };
  }

  cancelJog() {
    this._jog = null;
  }

  _advanceJog(dt) {
    const j = this._jog;
    if (!j) return;
    const { maxSpeed } = this.lim;
    let need = 0;
    for (let i = 0; i < this.q.length; i++) {
      need = Math.max(need, Math.abs(j.q[i] - this.q[i]) / (maxSpeed[i] * j.frac * dt));
    }
    const c = this._cand;
    for (let i = 0; i < c.length; i++) c[i] = need <= 1 ? j.q[i] : this.q[i] + (j.q[i] - this.q[i]) / need;
    if (!this.tcpInZone(this.kin.fk(c, this._fk))) {
      this._jog = null;
      this.jogMessage = `Jog dừng: TCP sắp ra ngoài vùng ${this._zone.id}`;
      return;
    }
    for (let i = 0; i < c.length; i++) this.q[i] = c[i];
    if (need <= 1) this._jog = null;
  }

  _fail(msg, code = ERR.MOVE_FAILED) {
    // Job người dùng (TEST / PLAY) lỗi chỉ dừng job đó; job của chu trình lỗi thì PLC chốt E-Stop.
    if (!this.run) this.fault = `${this.id}: ${msg}`;
    this._motion = null;
    this.interp.abort(code, msg);         // dừng hẳn; cần khởi động lại
  }

  _startMove(node, vj = node.vj) {
    if (this.fault) return false;
    const r = buildMotion(node, {
      kin: this.kin, lim: this.lim, positions: this.positions, q: this.q, vj, v_ms: node.v * MM,
    });
    if (!r.ok) { this._fail(r.error, r.code); return false; }
    this._motion = { kind: r.kind, m: r.m, t: 0, duration: r.duration, guard: this.run ? this.run.guard : null };
    return true;
  }

  _advanceMotion(dt) {
    const c = this._motion;
    if (!c) return;
    if (c.guard) { this._advanceChecked(dt, c); return; }       // TEST / PLAY / FWD: userMotion.js
    c.t += dt;
    const done = c.t >= c.duration;
    if (!sampleMotion(c, done ? c.duration : c.t, this.q)) { this._fail(`IK ${c.m.lastError} giữa đường MOVL`); return; }
    if (violation(this.q, this.lim) !== -1) { this._fail('khớp vượt giới hạn'); return; }
    if (done) this._motion = null;
  }

  // ───────────── Trạng thái ─────────────

  getJointState() {
    return this.q.slice();
  }

  /** TCP trong Base Frame: {x, y, z (m), yaw (rad)} — bản sao. */
  getTcp() {
    const f = this.kin.fk(this.q, this._fk);
    return { x: f.x, y: f.y, z: f.z, yaw: f.yaw };
  }

  /** Yaw của đầu công tác trong Robot World (rad, CCW nhìn từ trên) = yaw BF + yaw của đế. */
  getToolYawWorld() {
    return this.kin.fk(this.q, this._fk).yaw + this.cfg.yawDeg * DEG;
  }

  /**
   * (R1) PLC ghi điểm gắp / đặt động theo kết quả ảnh (CLAUDE.md §6.4.1). `null` ⇒ trả về điểm nhà máy.
   * @param {{x_mm:number,y_mm:number,rzPick_deg:number,rzPlace_deg:number}|null} plan
   */
  setVisionPick(plan) {
    if (this.id !== 'R1') return;
    if (applyVisionPlan(this.positions, plan)) this.posVersion++;
  }

  resetVisionPick() {
    this.setVisionPick(null);
  }

  /** TCP thế giới (Three, m) ghi vào `out` — không cấp phát. */
  getTcpWorld(out) {
    return this._toWorld(this.kin.fk(this.q, this._fk), out);
  }

  /** Robot đang ở HOME (TCP trong dung sai, không chuyển động). */
  isHome() {
    if (this._motion || this._jog) return false;
    const f = this.kin.fk(this.q, this._fk);
    return Math.abs(f.x - this._home.x) <= HOME_TOL && Math.abs(f.y - this._home.y) <= HOME_TOL
      && Math.abs(f.z - this._home.z) <= HOME_TOL;
  }

}

Object.assign(YRC.prototype, USER_MOTION);
