// Mô phỏng headless toàn dây chuyền (Model thuần — chạy được không cần Three.js/DOM, dùng cho test và cho main.js).
// Mỗi bước SIM_DT theo thứ tự (CLAUDE.md §6.1):  AUTO DEMO → PLC scan → YRC ×4 (INFORM + quỹ đạo + tool)
//   → băng tải/mâm → cellModel (khay nắp) → zoneGuard → UDP mock (giám sát HSES).
//   Teach Pendant chạy giữa PLC scan và YRC (đích jog đạt ngay trong bước; E-Stop cắt servo trước khi robot đi).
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
import { PendantModel } from './teach/pendantModel.js';
import { TeachStore } from './teach/teachStore.js';
import { Teaching } from './teach/teaching.js';
import { Sandbox } from './teach/sandbox.js';
import { JobRunner } from './teach/jobRunner.js';
import { PreviewModel } from './teach/previewModel.js';
import { Deployment } from './teach/deploy.js';
import { positionToPose } from './inform/positions.js';
import { VisionPipeline } from '../vision/visionPipeline.js';
import { VisionCalibration } from '../vision/calibration.js';
import { CvProcessor } from '../vision/cvProcessor.js';
import { AiClassifier } from '../vision/aiClassifier.js';
import { PickPlanner } from '../vision/pickPlanner.js';

export class Sim {
  /**
   * @param {{seed?:number, ngRate?:number, autoSpawn?:boolean, storage?:object, randomPose?:boolean}} [o]
   *   storage: adapter lưu dữ liệu dạy {load, save, backup?}; bỏ trống = bộ nhớ RAM
   *   randomPose: thân sinh ra với tư thế ngẫu nhiên trên băng (bỏ trống = `VISION.RANDOM_POSE`)
   */
  constructor({ seed = DEFAULT_SEED, ngRate, autoSpawn = true, storage, randomPose } = {}) {
    this.time = 0;
    this.model = new CellModel({
      rng: new Rng(seed),
      ...(ngRate === undefined ? {} : { ngRate }),
      ...(randomPose === undefined ? {} : { randomPose }),
    });
    this.table = new TableModel();
    this.io = new IoMap();
    this.io.set('DI_04', 1);                    // công tắc AUTO mặc định ở vị trí AUTO
    this.infeed = new InfeedBelt(this.model, { autoRun: false, autoSpawn, autoVision: false });
    this.outfeed = new OutfeedBelt(this.model, { autoFeed: false });
    this.cell = new CellLogic({ model: this.model, table: this.table });
    this.yrcs = Object.fromEntries(ROBOT_IDS.map((id) => [id, new YRC(id, { cell: this.cell })]));
    for (const id of ROBOT_IDS) this.yrcs[id].start();
    // Thị giác (Task 21): headless = chế độ 'oracle'; main.js chuyển sang 'image' khi có camera ảo và ảnh nền.
    const r1 = this.yrcs.R1;
    const nominal = r1.positions.get('P012');
    this.vision = new VisionPipeline({
      calibration: VisionCalibration.nominal('R1'),
      processor: new CvProcessor(),
      classifier: new AiClassifier(),
      planner: new PickPlanner({
        kin: r1.kin, limits: r1.lim, nominal: positionToPose(nominal), homeQ: r1.homeQ,
        yawCfg_deg: r1.cfg.yawDeg, alignedRz_deg: r1.positions.get('P022').rz,
      }),
    });
    this.infeed.attachVision(this.vision);
    this.plc = new PLC({
      io: this.io, model: this.model, table: this.table, infeed: this.infeed, outfeed: this.outfeed, yrcs: this.yrcs,
    });
    // Job INFORM lỗi (vòng lặp treo, tràn biến…) chỉ dừng robot đó và ghi alarm, KHÔNG chốt E-Stop cả ô.
    // Lỗi chuyển động đặt yrc.fault, PLC tự chốt và ghi alarm nên bỏ qua ở đây.
    for (const id of ROBOT_IDS) {
      const y = this.yrcs[id];
      // (lỗi của lượt TEST / PLAY do jobRunner tự báo)
      y.events.on('error', (e) => { if (!y.fault && !y.run) this.plc.logAlarm(`${id}: ${e.code} — ${e.message}`); });
    }
    this.zoneGuard = new ZoneGuard(this.yrcs, (msg) => this.plc.latchAlarm(msg));
    this.demo = new AutoDemo({ io: this.io, plc: this.plc });
    this.setup = new DebugSetup({ model: this.model, table: this.table, outfeed: this.outfeed });
    this.manual = new ManualJobs({ plc: this.plc, yrcs: this.yrcs, setup: this.setup });
    this.udp = new UdpMock({
      yrcs: this.yrcs, plc: this.plc, io: this.io, manual: this.manual,
      manualStatus: () => this.manualStatus(), onAlarm: (msg) => this.plc.logAlarm(msg),
    });
    this.pendant = new PendantModel({
      yrcs: this.yrcs, plc: this.plc, io: this.io,
      idleStatus: () => this.idleStatus(),
      onKeySwitch: () => this.demo.setEnabled(false),   // gạt khoá chế độ không bao giờ làm ô tự chạy
    });
    this.teachStore = new TeachStore({ storage });
    this.teaching = new Teaching({ store: this.teachStore, pendant: this.pendant, yrcs: this.yrcs });
    this.sandbox = new Sandbox({
      model: this.model, infeed: this.infeed, yrcs: this.yrcs, setup: this.setup, pendant: this.pendant,
      idleStatus: () => this.idleStatus(),
    });
    this.pendant.sandbox = this.sandbox;
    this.runner = new JobRunner({
      pendant: this.pendant, teaching: this.teaching, logAlarm: (msg) => this.plc.logAlarm(msg),
    });
    this.preview = new PreviewModel({
      pendant: this.pendant, teaching: this.teaching, runner: this.runner, yrcs: this.yrcs,
    });
    // Ô chạy khô phải có cùng chế độ tư thế với ô thật, nếu không job R1 người dùng "đạt" trên thân đặt thẳng.
    this.deploy = new Deployment({ sim: this, makeSim: (o) => new Sim({ randomPose: this.model.randomPose, ...o }) });
    this.pendant.preview = this.preview;                // Pendant (View) đọc / gọi qua một đầu mối duy nhất
    this.pendant.deploy = this.deploy;
    if (this.teachStore.loadError) this.plc.logAlarm(this.teachStore.loadError);
    this.teachStore.events.on('storageError', (e) => this.plc.logAlarm(e.message));
  }

  /** Bật / tắt tư thế ngẫu nhiên của thân sinh RA SAU lúc này (thân đang trên băng giữ nguyên tư thế). */
  setRandomPose(on) {
    this.model.randomPose = !!on;
  }

  /**
   * Có được phép di chuyển/jog từ SCADA hay HSES không: ô đang rảnh VÀ Pendant ở REMOTE.
   * @returns {{ok:boolean, reason?:string}}
   */
  manualStatus() {
    const st = this.idleStatus();
    if (!st.ok || this.plc.remote) return st;
    return { ok: false, reason: 'Pendant đang ở TEACH/PLAY — gạt về REMOTE' };
  }

  /**
   * Ô đang rảnh: PLC IDLE, không đóng băng sau E-Stop, không có job chạy tay.
   * @returns {{ok:boolean, reason?:string}}
   */
  idleStatus() {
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
    if (this.setup.benchId && this.plc.running) this.setup.clearBench();   // thân thử thị giác không được lọt vào chu trình
    this.manual.update();
    this.plc.update(dt);
    this.pendant.update(dt);
    for (const id of ROBOT_IDS) this.yrcs[id].step(dt);
    this.sandbox.update();
    this.teachStore.flush();                     // điểm do job ghi (SET P1## …) được lưu gộp một lần mỗi bước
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
