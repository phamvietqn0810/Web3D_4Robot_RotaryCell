// Bộ thông dịch INFORM: chạy tuần tự từng dòng theo THỜI GIAN MÔ PHỎNG (không dùng Date/setTimeout).
// Lệnh không chặn (DOUT, JUMP, NOP, nhãn…) chạy tức thì; lệnh chặn: MOVJ/MOVL (tới khi chuyển động xong),
// TIMER (đếm dt_sim), WAIT (đứng yên tới khi điều kiện IN# thỏa).
import { EventBus } from '../../utils/eventBus.js';

export const STATUS = Object.freeze({
  IDLE: 'IDLE', RUNNING: 'RUNNING', WAITING: 'WAITING', TIMER: 'TIMER', DONE: 'DONE', ERROR: 'ERROR', HOLD: 'HOLD',
});

const MAX_INSTR_PER_UPDATE = 2000;   // chống vòng lặp không chặn (JUMP về chính nó)

export class Interpreter {
  /**
   * @param {Object<string,{nodes:object[],labels:Map<string,number>}>} jobs chương trình đã parse theo tên job
   * @param {{readIn:(n:number)=>boolean, setOut:(n:number,on:boolean)=>void,
   *          startMove:(node:object)=>boolean, moveBusy:()=>boolean}} host cầu nối với YRC
   */
  constructor(jobs, host) {
    this.jobs = jobs;
    this.host = host;
    this.events = new EventBus();       // 'exec' { line, node, job }
    this.status = STATUS.IDLE;
    this.error = null;
    this.currentLine = -1;              // dòng đang chạy / đang chặn (0-based)
    this.currentJob = null;
    this._pc = 0;
    this._stack = [];
    this._timer = 0;
    this._waitNode = null;
    this._moving = false;
    this._held = false;
    this._statusBeforeHold = STATUS.IDLE;
  }

  /** Bắt đầu chạy job từ dòng đầu. */
  start(jobName) {
    if (!this.jobs[jobName]) {
      this._fail(`Không có job ${jobName}`);
      return;
    }
    this.currentJob = jobName;
    this._pc = 0;
    this._stack.length = 0;
    this._moving = false;
    this._waitNode = null;
    this._held = false;
    this.error = null;
    this.currentLine = -1;
    this.status = STATUS.RUNNING;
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

  _fail(msg) {
    this.status = STATUS.ERROR;
    this.error = msg;
  }

  _condOk(n, on) {
    return this.host.readIn(n) === on;
  }

  /** Tiến dt_sim (s). */
  update(dt) {
    if (this._held || this.status === STATUS.IDLE || this.status === STATUS.DONE || this.status === STATUS.ERROR) return;

    // 1) Giải phóng lệnh chặn hiện tại (nếu có).
    if (this.status === STATUS.TIMER) {
      this._timer -= dt;
      if (this._timer > 0) return;
      this.status = STATUS.RUNNING;
    } else if (this.status === STATUS.WAITING) {
      if (!this._condOk(this._waitNode.n, this._waitNode.on)) return;
      this.status = STATUS.RUNNING;
    } else if (this._moving) {
      if (this.host.moveBusy()) return;
      this._moving = false;
    }

    // 2) Chạy các lệnh kế tiếp tới khi gặp lệnh chặn.
    for (let guard = 0; guard < MAX_INSTR_PER_UPDATE; guard++) {
      const job = this.jobs[this.currentJob];
      const node = job.nodes[this._pc];
      if (!node) {                       // hết chương trình = END
        if (!this._return()) return;
        continue;
      }
      this.currentLine = node.line;
      if (this.events.count('exec')) this.events.emit('exec', { line: node.line, node, job: this.currentJob });
      switch (node.op) {
        case 'END':
          if (!this._return()) return;
          continue;
        case 'MOVJ':
        case 'MOVL':
          this._pc++;
          if (!this.host.startMove(node)) { this._fail(`Dòng ${node.line}: chuyển động không thực hiện được`); return; }
          this._moving = true;
          return;
        case 'DOUT':
          this.host.setOut(node.n, node.on);
          this._pc++;
          continue;
        case 'TIMER':
          this._pc++;
          if (node.t <= 0) continue;
          this._timer = node.t;
          this.status = STATUS.TIMER;
          return;
        case 'WAIT':
          this._pc++;
          if (this._condOk(node.n, node.on)) continue;
          this._waitNode = node;
          this.status = STATUS.WAITING;
          return;
        case 'JUMP':
          if (!node.cond || this._condOk(node.cond.n, node.cond.on)) this._pc = job.labels.get(node.label);
          else this._pc++;
          continue;
        case 'CALL':
          if (!this.jobs[node.job]) { this._fail(`Dòng ${node.line}: không có job ${node.job}`); return; }
          this._stack.push({ job: this.currentJob, pc: this._pc + 1 });
          this.currentJob = node.job;
          this._pc = 0;
          continue;
        default:                          // NOP, COMMENT, LABEL
          this._pc++;
      }
    }
    this._fail('Vòng lặp INFORM không có lệnh chặn (WAIT/TIMER/MOVJ/MOVL)');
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
