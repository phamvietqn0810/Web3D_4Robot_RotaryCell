// AUTO DEMO (tự nhấn START, tự RESET lỗi nhẹ) và chạy tay từng job robot (R/T/Y/U) — chỉ tác động qua I/O (CLAUDE.md §8.13).
import { ROBOT_IDS } from '../config.js';
import { PLC_STATE } from './plc.js';

const RETRY_PERIOD = 0.5;   // s mô phỏng — chu kỳ thử nhấn nút

export class AutoDemo {
  /** @param {{io:object, plc:object}} sim */
  constructor({ io, plc }) {
    this.io = io;
    this.plc = plc;
    this.enabled = false;
    this._cool = 0;
  }

  setEnabled(on) {
    this.enabled = on;
    this._cool = 0;
    if (on) this.io.set('DI_04', 1);
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  /** Gọi mỗi bước mô phỏng TRƯỚC vòng quét PLC. */
  update(dt) {
    if (!this.enabled || !this.plc.remote) return;   // Pendant đang TEACH/PLAY: không tự nhấn nút
    this._cool -= dt;
    if (this._cool > 0) return;
    this._cool = RETRY_PERIOD;
    const { io, plc } = this;
    if (plc.state === PLC_STATE.ESTOP) {
      if (io.get('DI_02') === 1) io.pulse('DI_03');   // lỗi nhẹ (báo động chốt): tự RESET; E-Stop vật lý thì chờ người nhả
    } else if (plc.state === PLC_STATE.IDLE) {
      io.pulse('DI_00');
    }
  }
}

/** Chạy tay một job robot (không qua PLC): chỉ khi PLC đang IDLE; đặt sẵn vật cần thiết rồi cấp IN#(1)/IN#(2). */
export class ManualJobs {
  /** @param {{plc:object, yrcs:object, setup:import('./debugSetup.js').DebugSetup}} sim */
  constructor({ plc, yrcs, setup }) {
    this.plc = plc;
    this.yrcs = yrcs;
    this.setup = setup;
    this._active = new Set();
    this._ngNext = false;         // R1 luân phiên thân OK / NG
  }

  /** @returns {boolean} false nếu bị từ chối (PLC đang chạy/E-Stop hoặc robot đang bận) */
  run(id) {
    if (this.plc.state !== PLC_STATE.IDLE || this.plc.frozen || !this.plc.remote || this._active.has(id)) return false;
    const y = this.yrcs[id];
    if (!y.isHome()) return false;
    switch (id) {
      case 'R1': {
        const ng = this._ngNext;
        if (!ng) this.setup.prepareS1();
        this.setup.prepareP1(ng);
        y.resetVisionPick();                  // không có kết quả ảnh: gắp tại điểm nhà máy P1
        y.in[3] = ng;
        this._ngNext = !ng;
        break;
      }
      case 'R2': this.setup.prepareS2(); break;
      case 'R3': this.setup.prepareS3(); break;
      case 'R4': {
        this.setup.prepareS4();
        const c = this.setup.outfeed && this.setup.outfeed.carton();
        if (!c || c.isFull) return false;
        y.in[3] = (c.count & 1) === 1;
        y.in[4] = (c.count & 2) === 2;
        break;
      }
      default: throw new Error(`Robot không tồn tại: ${id}`);
    }
    y.in[2] = true;
    y.in[1] = true;
    this._active.add(id);
    return true;
  }

  runAll() {
    return ROBOT_IDS.map((id) => this.run(id));
  }

  get busy() {
    return this._active.size > 0;
  }

  /** Gọi mỗi bước: khi robot báo xong (OT#(3)) thì hạ IN#(1) để nó về trạng thái chờ. */
  update() {
    for (const id of this._active) {
      const y = this.yrcs[id];
      if (y.out[3]) {
        y.in[1] = false;
        y.in[2] = false;
        y.in[3] = false;
        y.in[4] = false;
      } else if (!y.in[1] && y.isHome()) {
        this._active.delete(id);
      }
    }
  }
}
