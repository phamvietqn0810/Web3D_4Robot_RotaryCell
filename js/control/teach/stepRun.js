// TEST từng bước (Model thuần): giữ FWD / BWD đi tới lệnh MOV kế tiếp / trước ở tốc độ tay; buông là dừng.
// Thứ tự lệnh = thứ tự viết trong job, CALL được mở ra tại chỗ (không xét điều kiện nhánh). Mỗi lần nhấn đi MỘT bước.
import { INFORM, TEACH } from '../../config.js';
import { MM, DEG, angleDiff } from '../../utils/math.js';
import { parseProgram } from '../inform/parser.js';
import { buildMotion } from '../inform/motion.js';
import { jobSources } from './jobProgram.js';

const MOVES = new Set(['MOVJ', 'MOVL', 'MOVC']);
const AT_POS = 1e-5;     // m — TCP cách điểm ≤ mức này coi là "đang đứng tại điểm"
const AT_ANG = 1e-4;     // rad
const Q_SAME = 1e-9;

const sameQ = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= Q_SAME);

/** Danh sách phẳng mọi dòng theo thứ tự đọc: dòng CALL được nối tiếp bằng nội dung job được gọi. */
export function flattenJob(sources, root, positions) {
  const out = [];
  const walk = (name, chain) => {
    for (const node of parseProgram(sources[name], { positions }).nodes) {
      out.push({ job: name, line: node.line, node });
      if (node.op === 'CALL' && Object.hasOwn(sources, node.job) && !chain.includes(node.job)
        && chain.length < INFORM.CALL_DEPTH_MAX) walk(node.job, [...chain, node.job]);
    }
  };
  walk(root, [root]);
  return out;
}

export class StepRun {
  /**
   * @param {import('./pendantModel.js').PendantModel} pendant
   * @param {import('./teaching.js').Teaching} teaching
   */
  constructor(pendant, teaching) {
    this.pendant = pendant;
    this.teaching = teaching;
    this.active = null;      // { yrc, motion, dir, pos }
    this._parked = null;     // bước đang dở sau khi buông: giữ tiếp cùng chiều thì đi nốt đúng đường đó
    this._session = null;    // { key, entries, index }
  }

  get moving() {
    return this.active !== null;
  }

  /** @param {1|-1} dir +1 = FWD, −1 = BWD */
  press(dir) {
    const p = this.pendant;
    const name = dir > 0 ? 'FWD' : 'BWD';
    const gate = p.motionGate();
    if (gate) return p.refuse(`${name}: ${gate}`);
    if (this.active) return { ok: true };
    if (p.jog.active || p.yrc.jogging) return p.refuse(`${name}: robot đang di chuyển tay`);
    const yrc = p.yrc;
    const session = this._sessionFor(yrc);
    const kept = this._parked;
    let step;
    if (kept && kept.session === session && kept.dir === dir && kept.index === session.index && sameQ(kept.q, yrc.q)) {
      step = { motion: kept.motion, pos: kept.pos };
    } else {
      step = this._plan(yrc, session, dir);
      if (!step.ok) return p.refuse(`${name}: ${step.reason}`);
    }
    const r = yrc.startStep(step.motion, { tcpLimit: TEACH.MAX_TCP_SPEED_MM_S * MM });
    if (!r.ok) return p.refuse(`${name}: ${r.reason}`);
    this._parked = null;
    this.active = { yrc, motion: step.motion, dir, pos: step.pos };
    p.enable.touch();
    p.say('info', `${name}: đang tới ${step.pos} (giữ phím)`);
    return { ok: true, pos: step.pos };
  }

  /** Buông phím (hoặc mất servo): dừng ngay, nhớ bước đang dở. */
  release() {
    const a = this.active;
    if (!a) return;
    this.active = null;
    if (!a.yrc.isMoving(a.motion)) { this._finish(a); return; }
    a.yrc.stopStep(a.motion);
    this._parked = {
      session: this._session, index: this._session.index, dir: a.dir, motion: a.motion, pos: a.pos, q: a.yrc.q.slice(),
    };
    this.pendant.enable.touch();
  }

  /** Quên mọi bước (đổi robot / chế độ, bắt đầu chạy cả job). */
  reset() {
    this.release();
    this._parked = null;
    this._session = null;
  }

  /** Gọi mỗi bước mô phỏng: phát hiện bước đã xong hoặc bị chặn. */
  update() {
    const a = this.active;
    if (!a || a.yrc.isMoving(a.motion)) return;
    this.active = null;
    this._finish(a);
  }

  _finish(a) {
    const name = a.dir > 0 ? 'FWD' : 'BWD';
    if (a.motion.t >= a.motion.duration && !a.yrc.jogMessage) this.pendant.say('info', `✔ ${name}: đã tới ${a.pos}`);
    else this.pendant.say('warn', `${name} dừng: ${a.yrc.jogMessage || 'chuyển động bị huỷ'}`);
  }

  /** Phiên bước hiện tại còn đúng khi con trỏ vẫn ở nơi phiên để lại; người dùng dời con trỏ ⇒ tính lại từ đó. */
  _sessionFor(yrc) {
    const ed = this.teaching.jobs;
    const key = `${yrc.id}|${this.teaching.store.rev}|${yrc.posVersion}`;
    const s = this._session;
    if (s && s.key === key) {
      const e = s.entries[s.index];
      if (e.job === ed.name && e.line === ed.cursor) return s;
    }
    const entries = flattenJob(jobSources(this.teaching, yrc.id), ed.name, yrc.positions);
    const index = entries.findIndex((e) => e.job === ed.name && e.line === ed.cursor);
    this._session = { key, entries, index: Math.max(0, index) };
    return this._session;
  }

  _atPoint(yrc, id) {
    const p = yrc.positions.get(id);
    if (!p) return false;
    const f = yrc.getTcp();
    return Math.hypot(f.x - p.x * MM, f.y - p.y * MM, f.z - p.z * MM) <= AT_POS
      && Math.abs(angleDiff(f.yaw, p.rz * DEG)) <= AT_ANG;
  }

  /** Chọn lệnh MOV đích, dựng quỹ đạo ở tốc độ tay và dời con trỏ tới đó. */
  _plan(yrc, session, dir) {
    const { entries, index } = session;
    const here = entries[index].node;
    const arrived = MOVES.has(here.op) && this._atPoint(yrc, here.pos);
    let target = -1;
    if (dir > 0) {
      for (let i = arrived ? index + 1 : index; i < entries.length && target < 0; i++) {
        if (MOVES.has(entries[i].node.op)) target = i;
      }
    } else {
      for (let i = index - 1; i >= 0 && target < 0; i--) if (MOVES.has(entries[i].node.op)) target = i;
    }
    if (target < 0) return { ok: false, reason: `hết lệnh MOV phía ${dir > 0 ? 'sau' : 'trước'}` };
    const node = dir > 0 ? entries[target].node : reverseNode(arrived ? here : null, entries[target].node);
    const rate = this.pendant.rate;
    const vj = 100 * Math.min(...yrc.lim.kinds.map((k, i) => (
      (k === 'p' ? rate.slide_mm_s * MM : rate.joint_deg_s * DEG) / yrc.lim.maxSpeed[i])));
    const motion = buildMotion(node, {
      kin: yrc.kin, lim: yrc.lim, positions: yrc.positions, q: yrc.q, vj, v_ms: rate.linear_mm_s * MM,
    });
    if (!motion.ok) return { ok: false, reason: motion.error };
    session.index = target;
    this.teaching.jobs.follow(entries[target].job, entries[target].line);
    return { ok: true, pos: entries[target].node.pos, motion: { kind: motion.kind, m: motion.m, t: 0, duration: motion.duration } };
  }
}

/**
 * Lệnh đi LÙI về điểm của `target`. `from` (lệnh vừa tới nơi) cho biết đoạn đường cần đi ngược: đúng kiểu nội suy
 * đó, riêng cung MOVC đi ngược chiều. Không đứng ở điểm nào thì đi theo kiểu của lệnh đích (cung ⇒ đường thẳng).
 */
function reverseNode(from, target) {
  const segment = from || target;
  if (segment.op === 'MOVJ') return { op: 'MOVJ', pos: target.pos };
  if (from && from.arc && from.from === target.pos) {
    return { op: 'MOVC', pos: target.pos, from: from.pos, arc: [...from.arc].reverse() };
  }
  return { op: 'MOVL', pos: target.pos };
}
