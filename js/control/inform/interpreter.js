// Bộ thông dịch INFORM: chạy tuần tự từng dòng theo THỜI GIAN MÔ PHỎNG (không dùng Date/setTimeout).
// Lệnh không tốn thời gian (DOUT, PULSE, SET, JUMP, IF, CALL…) chạy tức thì; lệnh chặn: MOVJ/MOVL/MOVC (tới khi
// chuyển động xong), TIMER (đếm dt_sim), WAIT (tới khi IN# thoả hoặc hết T=), PAUSE (tới khi unpause()).
import { INFORM } from '../../config.js';
import { EventBus } from '../../utils/eventBus.js';
import { evalCondition, operandValue, IO_INDEX_MAX } from './conditions.js';
import { Variables, applyVarOp, varName } from './variables.js';

export const STATUS = Object.freeze({
  IDLE: 'IDLE', RUNNING: 'RUNNING', WAITING: 'WAITING', TIMER: 'TIMER', PAUSED: 'PAUSED', DONE: 'DONE', ERROR: 'ERROR',
  HOLD: 'HOLD',
});

/** Mã lỗi của bộ thông dịch — UI và test so mã, không so chuỗi thông báo. */
export const ERR = Object.freeze({
  LOOP_LIMIT: 'LOOP_LIMIT',           // quá INFORM.MAX_INSTR_PER_STEP lệnh không tốn thời gian trong một bước
  NO_JOB: 'NO_JOB',                   // start / CALL tới job không tồn tại
  MOVE_FAILED: 'MOVE_FAILED',         // chuyển động không thực hiện được (IK, giới hạn khớp, cung không hợp lệ)
  STACK_OVERFLOW: 'STACK_OVERFLOW',   // CALL lồng quá INFORM.CALL_DEPTH_MAX tầng
  VAR_OVERFLOW: 'VAR_OVERFLOW',       // kết quả phép toán ngoài miền của loại biến
  NO_POSITION: 'NO_POSITION',         // P### chưa có toạ độ
  ZONE_BLOCKED: 'ZONE_BLOCKED',       // job người dùng (TEST / PLAY) bị chặn trước khi TCP ra khỏi vùng của robot
});

const TIME_EPS = 1e-9;   // s — bù sai số cộng dồn dấu phẩy động khi đếm PULSE / WAIT … T=
/** Dòng không "làm gì" — chu kỳ STEP đi qua chúng mà không tính là một bước. */
const PASSIVE_OPS = new Set(['NOP', 'COMMENT', 'LABEL', 'ENDIF', 'ELSE', 'ELSEIF', 'END']);

export class Interpreter {
  /**
   * @param {Object<string,{nodes:object[],labels:Map<string,number>}>} jobs chương trình đã parse theo tên job
   * @param {{readIn:(n:number)=>boolean, setOut:(n:number,on:boolean)=>void,
   *          startMove:(node:object, vj?:number)=>boolean, moveBusy:()=>boolean, stopMove?:()=>void,
   *          copyPosition?:(dst:string, src:string)=>boolean, vars?:Variables}} host cầu nối với YRC
   */
  constructor(jobs, host) {
    this.jobs = jobs;
    this.host = host;
    this.vars = host.vars || new Variables();
    this.events = new EventBus();       // 'exec' { line, node, job } · 'error' { code, line, message, job }
    this.status = STATUS.IDLE;
    this.error = null;                  // thông báo cho người đọc
    this.errorCode = null;              // một trong ERR
    this.errorLine = -1;
    this.currentLine = -1;              // dòng đang chạy / đang chặn (0-based)
    this.currentJob = null;
    this.speedVJ = INFORM.DEFAULT_VJ;   // % — đặt bằng SPEED VJ=, dùng cho MOVJ không ghi VJ=
    this.timeoutFlag = false;           // $TIMEOUT — kết quả của WAIT … T= gần nhất
    this._pc = 0;
    this._stack = [];
    this._timer = 0;
    this._waitNode = null;
    this._moving = false;
    this._until = null;
    this._held = false;
    this._statusBeforeHold = STATUS.IDLE;
    this._pulse = new Array(IO_INDEX_MAX + 1).fill(0);   // s còn lại của PULSE trên từng OT#
    this._pulsing = 0;
    this.singleStep = false;            // chu kỳ STEP: mỗi lần stepOnce() chỉ chạy một lệnh
    this.stepBreak = false;             // PAUSED vì hết lượt STEP (khác PAUSED do lệnh PAUSE)
    this._budget = 0;
  }

  /** Độ sâu CALL hiện tại. */
  get callDepth() {
    return this._stack.length;
  }

  /**
   * Bắt đầu chạy job từ dòng đầu. Biến B/I/D được giữ nguyên.
   * @param {{keepPulses?:boolean}} [o] keepPulses: chu kỳ AUTO lặp lại mà không cắt ngang xung đang đếm
   */
  start(jobName, { keepPulses = false } = {}) {
    if (!keepPulses) this.stopPulses();
    this.stepBreak = false;
    this.currentJob = jobName;
    this._pc = 0;
    this._stack.length = 0;
    this._moving = false;
    this._until = null;
    this._waitNode = null;
    this._held = false;
    this.error = null;
    this.errorCode = null;
    this.errorLine = -1;
    this.currentLine = -1;
    this.speedVJ = INFORM.DEFAULT_VJ;
    this.timeoutFlag = false;
    this.status = STATUS.RUNNING;
    if (!this.jobs[jobName]) this._fail(ERR.NO_JOB, `không có job ${jobName}`);
  }

  hold() {
    if (this._held) return;
    this._held = true;
    this._statusBeforeHold = this.status;
    this.status = STATUS.HOLD;
  }

  resume() {
    if (!this._held) return;
    this._held = false;
    this.status = this._statusBeforeHold;
  }

  /** Chạy tiếp sau lệnh PAUSE. @returns {boolean} false nếu job không ở trạng thái PAUSED */
  unpause() {
    if (this.status !== STATUS.PAUSED) return false;
    this.status = STATUS.RUNNING;
    this.stepBreak = false;
    return true;
  }

  /** Chu kỳ STEP: cho phép chạy thêm đúng một lệnh (chạy tiếp nếu đang dừng giữa hai bước). */
  stepOnce() {
    this._budget = 1;
    if (this.stepBreak) this.unpause();
  }

  /** Bộ điều khiển dừng job vì lỗi nằm ngoài bộ thông dịch (VD IK hỏng giữa đường). */
  abort(code, message) {
    this._fail(code, message);
  }

  _fail(code, message) {
    if (this.status === STATUS.ERROR) return;
    const line = this.currentLine;
    this.status = STATUS.ERROR;
    this.errorCode = code;
    this.errorLine = line;
    this.error = line >= 0 ? `Dòng ${line}: ${message}` : message;
    this._moving = false;
    this._until = null;
    this.events.emit('error', { code, line, message: this.error, job: this.currentJob });
  }

  _test(cond) {
    return evalCondition(cond, this.host.readIn, this.vars, this.timeoutFlag);
  }

  // ───────────── PULSE (không chặn: job chạy tiếp, ngõ ra tự tắt sau T giây) ─────────────

  _startPulse(n, t) {
    if (this._pulse[n] === 0) this._pulsing++;
    this._pulse[n] = t;
    this.host.setOut(n, true);
  }

  /** DOUT lên cùng ngõ ra thì lấy lại quyền điều khiển (huỷ xung đang đếm). */
  _cancelPulse(n) {
    if (this._pulse[n] === 0) return;
    this._pulse[n] = 0;
    this._pulsing--;
  }

  _tickPulses(dt) {
    for (let n = 1; n < this._pulse.length; n++) {
      if (this._pulse[n] === 0) continue;
      this._pulse[n] -= dt;
      if (this._pulse[n] > TIME_EPS) continue;
      this._cancelPulse(n);
      this.host.setOut(n, false);
    }
  }

  /** Tắt ngay mọi xung đang đếm. */
  stopPulses() {
    for (let n = 1; n < this._pulse.length; n++) {
      if (this._pulse[n] === 0) continue;
      this._cancelPulse(n);
      this.host.setOut(n, false);
    }
  }

  // ───────────── Vòng thực thi ─────────────

  /** Tiến dt_sim (s). */
  update(dt) {
    if (this._held) return;
    if (this._pulsing > 0) this._tickPulses(dt);   // xung vẫn tắt đúng hạn kể cả khi job đã DONE / PAUSED
    const s = this.status;
    if (s === STATUS.IDLE || s === STATUS.DONE || s === STATUS.ERROR || s === STATUS.PAUSED) return;
    if (this._release(dt)) this._run();
  }

  /** Giải phóng lệnh chặn hiện tại (nếu có). @returns {boolean} true nếu được chạy lệnh kế */
  _release(dt) {
    if (this.status === STATUS.TIMER) {
      this._timer -= dt;
      if (this._timer > 0) return false;
    } else if (this.status === STATUS.WAITING) {
      const node = this._waitNode;
      const met = this.host.readIn(node.n) === node.on;
      if (node.t === null) {
        if (!met) return false;
      } else if (met) {
        this.timeoutFlag = false;
      } else {
        this._timer -= dt;
        if (this._timer > TIME_EPS) return false;
        this.timeoutFlag = true;
      }
    } else if (this._moving) {
      if (this._until && this._test(this._until)) this.host.stopMove();   // MOVL … UNTIL: dừng ngay tại chỗ
      else if (this.host.moveBusy()) return false;
      this._moving = false;
      this._until = null;
      return true;
    } else {
      return true;
    }
    this.status = STATUS.RUNNING;
    return true;
  }

  /** Chạy các lệnh kế tiếp tới khi gặp lệnh chặn; đếm lệnh không tốn thời gian để chống treo. */
  _run() {
    let instant = 0;
    for (;;) {
      const job = this.jobs[this.currentJob];
      const node = job.nodes[this._pc];
      if (node) {
        this.currentLine = node.line;
        if (this.singleStep && !PASSIVE_OPS.has(node.op)) {
          if (this._budget === 0) {          // hết lượt: dừng TRƯỚC lệnh kế, con trỏ đứng ở lệnh sắp chạy
            this.status = STATUS.PAUSED;
            this.stepBreak = true;
            return;
          }
          this._budget--;
        }
        if (this.events.count('exec')) this.events.emit('exec', { line: node.line, node, job: this.currentJob });
        if (this._exec(node, job)) return;
      } else if (!this._return()) {        // hết chương trình = END
        return;
      }
      if (++instant > INFORM.MAX_INSTR_PER_STEP) {
        this._fail(ERR.LOOP_LIMIT, `quá ${INFORM.MAX_INSTR_PER_STEP} lệnh không tốn thời gian trong một bước `
          + '(vòng lặp thiếu TIMER / WAIT / MOV)');
        return;
      }
    }
  }

  /** @returns {boolean} true nếu phải dừng ở bước này (lệnh chặn, kết thúc hoặc lỗi) */
  _exec(node, job) {
    switch (node.op) {
      case 'END':
        return !this._return();
      case 'MOVJ':
      case 'MOVL':
      case 'MOVC':
        return this._execMove(node);
      case 'DOUT':
        this._cancelPulse(node.n);
        this.host.setOut(node.n, node.on);
        break;
      case 'PULSE':
        this._startPulse(node.n, node.t);
        break;
      case 'TIMER':
        if (node.t <= 0) break;
        this._pc++;
        this._timer = node.t;
        this.status = STATUS.TIMER;
        return true;
      case 'WAIT':
        if (this.host.readIn(node.n) === node.on) {
          if (node.t !== null) this.timeoutFlag = false;
          break;
        }
        this._pc++;
        this._waitNode = node;
        this._timer = node.t === null ? 0 : node.t;
        this.status = STATUS.WAITING;
        return true;
      case 'PAUSE':
        if (node.cond && !this._test(node.cond)) break;
        this._pc++;
        this.status = STATUS.PAUSED;
        return true;
      case 'DIN':
        this.vars.set(node.dst.type, node.dst.index, this.host.readIn(node.n) ? 1 : 0);
        break;
      case 'SET':
      case 'ADD':
      case 'SUB':
      case 'INC':
      case 'DEC':
      case 'AND':
      case 'OR':
        if (!applyVarOp(this.vars, node.op, node.dst, node.src ? operandValue(node.src, this.vars) : 0)) {
          this._fail(ERR.VAR_OVERFLOW, `${node.op} làm ${varName(node.dst.type, node.dst.index)} tràn miền giá trị`);
          return true;
        }
        break;
      case 'SETP':
        if (!this.host.copyPosition(node.dst, node.src)) {
          this._fail(ERR.NO_POSITION, `không chép được ${node.src} vào ${node.dst}`);
          return true;
        }
        break;
      case 'SPEED':
        this.speedVJ = node.vj;
        break;
      case 'JUMP':
        if (node.cond && !this._test(node.cond)) break;
        this._pc = job.labels.get(node.label);
        return false;
      case 'CALL':
        return this._execCall(node);
      case 'RET':
        if (node.cond && !this._test(node.cond)) break;
        return !this._return();
      case 'IF':
        this._pc = this._branch(job.nodes, this._pc);
        return false;
      case 'ELSEIF':
      case 'ELSE':                        // đi tới đây từ nhánh vừa chạy xong ⇒ nhảy qua phần còn lại của khối
        this._pc = (node.end ?? job.nodes.length - 1) + 1;
        return false;
      default:                            // NOP, COMMENT, LABEL, ENDIF
    }
    this._pc++;
    return false;
  }

  _execMove(node) {
    this._pc++;
    if (node.until && this._test(node.until)) return false;   // điều kiện UNTIL đã thoả: không chuyển động
    const started = this.host.startMove(node, node.op === 'MOVJ' ? node.vj ?? this.speedVJ : undefined);
    if (!started) {
      this._fail(ERR.MOVE_FAILED, 'chuyển động không thực hiện được');
      return true;
    }
    this._moving = true;
    this._until = node.until || null;
    return true;
  }

  _execCall(node) {
    if (node.cond && !this._test(node.cond)) {
      this._pc++;
      return false;
    }
    if (!this.jobs[node.job]) {
      this._fail(ERR.NO_JOB, `không có job ${node.job}`);
      return true;
    }
    if (this._stack.length >= INFORM.CALL_DEPTH_MAX) {
      this._fail(ERR.STACK_OVERFLOW, `CALL lồng quá ${INFORM.CALL_DEPTH_MAX} tầng`);
      return true;
    }
    this._stack.push({ job: this.currentJob, pc: this._pc + 1 });
    this.currentJob = node.job;
    this._pc = 0;
    return false;
  }

  /** Từ nút IF tại `i`: chỉ số lệnh đầu tiên của nhánh được chọn (hoặc ngay sau ENDIF). */
  _branch(nodes, i) {
    let k = i;
    while (k !== undefined) {
      const n = nodes[k];
      if (n.op === 'ENDIF' || n.op === 'ELSE' || (n.cond && this._test(n.cond))) return k + 1;
      k = n.next;
    }
    return nodes.length;
  }

  /** Kết thúc job hiện tại: quay lại nơi CALL, hoặc DONE. @returns {boolean} true nếu còn chạy tiếp */
  _return() {
    const top = this._stack.pop();
    if (!top) {
      this.status = STATUS.DONE;
      return false;
    }
    this.currentJob = top.job;
    this._pc = top.pc;
    return true;
  }
}
