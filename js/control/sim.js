// Mô phỏng headless toàn dây chuyền (Model thuần — chạy được không cần Three.js/DOM, dùng cho test và cho main.js).
// Mỗi bước SIM_DT theo thứ tự (CLAUDE.md §6.1):  AUTO DEMO → PLC scan → YRC ×4 (INFORM + quỹ đạo + tool)
//   → băng tải/mâm → cellModel (khay nắp) → zoneGuard → UDP mock (giám sát HSES).
import { ROBOT_IDS, SIM_DT } from '../config.js';
import { Rng, DEFAULT_SEED } from '../utils/rng.js';
import { CellModel } from './cellModel.js';
import { TableModel } from './tableModel.js';
import { InfeedBelt, OutfeedBelt } from './conveyorModel.js';
import { CellLogic } from './cellLogic.js';
import { IoMap } from './ioMap.js';
import { YRC } from './yrc.js';
import { PLC, PLC_STATE } from './plc.js';
import { UdpMock } from './udpMock.js';
import { ZoneGuard } from './zoneGuard.js';
import { AutoDemo, ManualJobs } from './demo.js';
import { DebugSetup } from './debugSetup.js';

export class Sim {
  /** @param {{seed?:number, ngRate?:number, autoSpawn?:boolean}} [o] */
  constructor({ seed = DEFAULT_SEED, ngRate, autoSpawn = true } = {}) {
    this.time = 0;
    this.model = new CellModel({ rng: new Rng(seed), ...(ngRate === undefined ? {} : { ngRate }) });
    this.table = new TableModel();
    this.io = new IoMap();
    this.io.set('DI_04', 1);                    // công tắc AUTO mặc định ở vị trí AUTO
    this.infeed = new InfeedBelt(this.model, { autoRun: false, autoSpawn, autoVision: false });
    this.outfeed = new OutfeedBelt(this.model, { autoFeed: false });
    this.cell = new CellLogic({ model: this.model, table: this.table });
    this.yrcs = Object.fromEntries(ROBOT_IDS.map((id) => [id, new YRC(id, { cell: this.cell })]));
    for (const id of ROBOT_IDS) this.yrcs[id].start();
    this.plc = new PLC({
      io: this.io, model: this.model, table: this.table, infeed: this.infeed, outfeed: this.outfeed, yrcs: this.yrcs,
    });
    this.zoneGuard = new ZoneGuard(this.yrcs, (msg) => this.plc.latchAlarm(msg));
    this.demo = new AutoDemo({ io: this.io, plc: this.plc });
    this.setup = new DebugSetup({ model: this.model, table: this.table, outfeed: this.outfeed });
    this.manual = new ManualJobs({ plc: this.plc, yrcs: this.yrcs, setup: this.setup });
    this.udp = new UdpMock({
      yrcs: this.yrcs, plc: this.plc, io: this.io, manual: this.manual,
      manualStatus: () => this.manualStatus(), onAlarm: (msg) => this.plc.logAlarm(msg),
    });
  }

  /**
   * Có được phép di chuyển/jog tay không: chỉ khi PLC IDLE, không đóng băng sau E-Stop, không có job chạy tay.
   * @returns {{ok:boolean, reason?:string}}
   */
  manualStatus() {
    const { plc } = this;
    if (plc.state === PLC_STATE.ESTOP) return { ok: false, reason: 'E-STOP đang chốt — nhả E-STOP rồi RESET' };
    if (plc.running) return { ok: false, reason: 'Hệ đang RUN — nhấn STOP và chờ về IDLE' };
    if (plc.frozen) return { ok: false, reason: 'Hệ đang dừng giữa chu kỳ — nhấn START để chạy tiếp' };
    if (this.manual.busy) return { ok: false, reason: 'Đang chạy job tay (R/T/Y/U/G)' };
    return { ok: true };
  }

  /** Một bước mô phỏng cố định. */
  step(dt = SIM_DT) {
    this.time += dt;
    this.demo.update(dt);
    this.manual.update();
    this.plc.update(dt);
    for (const id of ROBOT_IDS) this.yrcs[id].step(dt);
    if (this.plc.running) {                      // băng tải chỉ chạy khi PLC RUN (IDLE/E-Stop: đứng yên, giữ nguyên trạng thái)
      this.infeed.update(dt);
      this.outfeed.update(dt);
    }
    if (!this.plc.frozen) this.table.update(dt);
    this.model.ensureLid();
    this.zoneGuard.check(this.time);
    this.udp.update(dt);
  }

  /** Chạy `seconds` giây mô phỏng. */
  run(seconds) {
    const n = Math.round(seconds / SIM_DT);
    for (let i = 0; i < n; i++) this.step(SIM_DT);
  }
}
