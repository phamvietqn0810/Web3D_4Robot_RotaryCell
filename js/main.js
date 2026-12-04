// Điểm khởi động: nối các lớp lại với nhau + vòng lặp. KHÔNG chứa logic nghiệp vụ.
//   Model (control/Sim: PLC + 4 YRC + cellModel + mâm + băng tải + UDP mock)  ──đọc──►  View (scene/, robots/)  +  UI (ui/)
import * as THREE from 'three';
import { validateLayout, WORK_Y, SIM, CAMERA_PRESETS, TEACH, DEPLOY, VISION, INFEED, PRODUCT } from './config.js';
import { FixedStepper } from './utils/fixedStepper.js';
import { FpsMeter } from './utils/fpsMeter.js';
import { SceneManager } from './scene/sceneManager.js';
import { addLights } from './scene/lights.js';
import { FloorDeck } from './scene/floorDeck.js';
import { RotaryTable } from './scene/rotaryTable.js';
import { ZoneOverlay } from './scene/zoneOverlay.js';
import { CameraRig } from './scene/cameras.js';
import { InfeedConveyorView } from './scene/infeedConveyor.js';
import { OutfeedConveyorView } from './scene/outfeedConveyor.js';
import { Fixtures } from './scene/fixtures.js';
import { ProductViews } from './scene/products.js';
import { Sim } from './control/sim.js';
import { RobotCell, buildRobotView } from './robots/robotCell.js';
import { GhostRobots } from './scene/ghostRobot.js';
import { PathPreviewView } from './scene/pathPreview.js';
import { DebugPanel } from './ui/debugPanel.js';
import { ControlBar } from './ui/controlBar.js';
import { CameraBar } from './ui/cameraBar.js';
import { Tabs } from './ui/tabs.js';
import { TabOverview } from './ui/tabOverview.js';
import { TabJog } from './ui/tabJog.js';
import { TabInform } from './ui/tabInform.js';
import { TabTheory } from './ui/tabTheory.js';
import { TabSource } from './ui/tabSource.js';
import { Hud, showErrorOverlay } from './ui/hud.js';
import { Pendant } from './ui/pendant/pendant.js';
import { PanelToggle } from './ui/panelToggle.js';
import { VisionCamera } from './scene/visionCamera.js';
import { VisionMonitor } from './ui/visionMonitor.js';

const params = new URLSearchParams(window.location.search);
const DEBUG = params.has('debug') && params.get('debug') !== '0';
const SEED = params.has('seed') ? Number(params.get('seed')) : undefined;
const POSE = params.get('pose') !== '0';   // tư thế ngẫu nhiên của thân trên băng: bật mặc định (CLAUDE.md §4.10)
const C_BODY_HALF = PRODUCT.body.w / 2;    // m — nửa cạnh thân (để biết thân có chạm vùng nhìn của camera không)
const UI_PERIOD = 0.1; // s — DOM cập nhật tối đa 10 Hz

window.addEventListener('error', (e) => showErrorOverlay(e.error || new Error(e.message)));
window.addEventListener('unhandledrejection', (e) => showErrorOverlay(e.reason || new Error('Promise bị từ chối')));

/** Nơi lưu bền dữ liệu dạy trên trang thật (tiêm vào Model; lỗi truy cập do TeachStore bắt và báo). */
const teachStorage = {
  load: () => window.localStorage.getItem(TEACH.STORAGE_KEY),
  save: (text) => window.localStorage.setItem(TEACH.STORAGE_KEY, text),
  backup: (text) => window.localStorage.setItem(`${TEACH.STORAGE_KEY}.bak`, text),
};

function boot() {
  validateLayout(); // ném LayoutError nếu bố cục vi phạm → overlay đỏ, không chạy mô phỏng

  const canvas = document.getElementById('scene-canvas');
  const viewport = document.getElementById('viewport');

  // ── Model ──
  const sim = new Sim({ seed: SEED, storage: teachStorage, randomPose: POSE });

  // ── Cảnh 3D (View) ──
  const sm = new SceneManager(canvas, viewport);
  addLights(sm.scene);
  const floorDeck = new FloorDeck();
  sm.add(floorDeck.group);
  const table = new RotaryTable({ model: sim.table });
  sm.add(table.group);
  const infeedView = new InfeedConveyorView();
  sm.add(infeedView.group);
  const outfeedView = new OutfeedConveyorView();
  sm.add(outfeedView.group);
  const fixtures = new Fixtures();
  sm.add(fixtures.group);
  const zones = new ZoneOverlay();
  sm.add(zones.group);

  // Trục thế giới tại tâm mâm (X đỏ → Đông, Y lục ↑, Z lam → Nam/người xem). Chỉ hiện ở chế độ debug.
  const axes = new THREE.AxesHelper(0.35);
  axes.position.set(0, WORK_Y + 0.02, 0);
  axes.visible = DEBUG;
  axes.name = 'worldAxes';
  sm.add(axes);
  zones.setVisible(DEBUG);

  const anchors = {};
  const products = new ProductViews(sim.model, sm.scene, { bin: fixtures.bin, table, anchors });
  const robotCell = new RobotCell({ floorDeck, yrcs: sim.yrcs, anchors });
  robotCell.setMarkersVisible(DEBUG);
  const ghosts = new GhostRobots({ scene: sm.scene, createRobot: buildRobotView });
  const pathView = new PathPreviewView();
  sm.add(pathView.group);

  const rig = new CameraRig(sm.camera, sm.controls);
  rig.bindHotkeys();

  // Camera thị giác P1: chụp khi Model báo DO_08 (`visionTrigger`), dựng ảnh sau khi view đã đồng bộ (xem vòng lặp).
  zones.group.userData.hideInVision = true;
  axes.userData.hideInVision = true;
  const visionCam = new VisionCamera(sm.renderer, sm.scene);
  sim.model.events.on('visionTrigger', (e) => visionCam.request(e));
  // Thị giác (Task 21): ảnh nền = băng trống, chụp ngay lúc khởi động (chưa có thân nào); từ đó PLC dùng kết quả ẢNH
  // (chế độ 'image') thay cho chế độ 'oracle' của headless.
  const captureBackground = () => {
    const st = sim.idleStatus();
    if (!st.ok) return { ok: false, msg: `Chỉ chụp nền khi ô rảnh — ${st.reason}` };
    const half = VISION.FOV / 2 + C_BODY_HALF;
    if (sim.model.beltBodies().some((b) => Math.abs(b.x - INFEED.camera.lensX) < half)) {
      return { ok: false, msg: 'Còn thân trong vùng nhìn của camera — dọn băng tải trước' };
    }
    visionCam.capture({ background: true });
    sim.vision.cv.setBackground(visionCam.shot);
    return { ok: true, msg: 'Đã chụp ảnh nền mới' };
  };
  visionCam.capture({ background: true });
  sim.vision.cv.setBackground(visionCam.shot);
  visionCam.shot.count = 0;
  sim.vision.imageMode = true;
  const benchShot = () => {
    const st = sim.idleStatus();
    if (!st.ok) return { ok: false, msg: `Chỉ chụp thử khi ô rảnh — ${st.reason}` };
    sim.setup.visionBench();
    return { ok: true, msg: 'Đã đặt thân tư thế ngẫu nhiên tại P1 và chụp' };
  };
  const visionMonitor = new VisionMonitor(viewport, { sim, captureBackground, bench: benchShot });

  // ── Vòng lặp mô phỏng ──
  const stepper = new FixedStepper();
  const fpsMeter = new FpsMeter();
  const simStep = (dt) => sim.step(dt);

  // ── UI ──
  const hud = new Hud();
  const controlBar = new ControlBar(viewport, sim, stepper);
  const cameraBar = new CameraBar(viewport, rig, sim);
  const tabs = new Tabs(document.getElementById('tab-bar'), document.getElementById('tab-views'));
  const highlight = { robot: null, joint: 0 };   // trạng thái tô sáng khâu: UI ghi, View đọc
  tabs.add({ id: 'overview', label: '1 · Tổng quan', tip: 'Bộ đếm, I/O PLC, giám sát UDP', create: (v) => new TabOverview(v, sim) });
  tabs.add({ id: 'jog', label: '2 · Jog & FK', tip: 'Điều khiển tay + động học thuận', create: (v) => new TabJog(v, sim) });
  tabs.add({ id: 'inform', label: '3 · INFORM', tip: 'Giám sát chương trình INFORM', create: (v) => new TabInform(v, sim) });
  tabs.add({ id: 'theory', label: '4 · Nguyên lý', tip: 'Cấu tạo, động học, không gian làm việc từng robot', create: (v) => new TabTheory(v, sim, highlight) });
  tabs.add({ id: 'source', label: '5 · Mã nguồn', tip: 'Mã nguồn điều khiển từng robot + tải tệp .JBI', create: (v) => new TabSource(v, sim) });
  const pendant = new Pendant(viewport, sim.pendant);
  const pendantBtn = document.getElementById('hd-pendant');
  pendantBtn.addEventListener('click', () => { pendant.toggle(); pendantBtn.blur(); });
  const panelToggle = new PanelToggle({
    main: document.getElementById('app-main'),
    edge: document.getElementById('panel-edge'),
    chip: document.getElementById('hd-scada'),
    onChange: () => { sm.resize(); pendant.reclamp(); },   // camera + renderer theo bề rộng mới, ngay trong khung này
  });
  const helpEl = document.getElementById('help-overlay');
  const debugPanel = new DebugPanel(document.getElementById('debug-panel'), [
    '── Vùng & điểm làm việc (T = Three m; BF = mm) ──',
    ...zones.describe(),
  ]);
  debugPanel.setVisible(DEBUG);

  const camLabel = () => CAMERA_PRESETS.find((p) => p.id === rig.currentId).label;
  const tableText = () => {
    const deg = ((((-table.angle * 180) / Math.PI) % 360) + 360) % 360;
    return `Mâm: ${deg.toFixed(1)}° · #${table.count}${table.isMoving ? ' ▶' : ''}`;
  };

  // Phím tắt: Z vùng+trục+marker TCP · D bảng · -/= tốc độ · Space START · X STOP · E E-STOP · C RESET · A AUTO DEMO ·
  // R/T/Y/U chạy tay job R1/R2/R3/R4 (khi PLC IDLE) · G chạy tay cả 4 · Shift+1…4 đặt sẵn vật tại S1…S4.
  const jobKeys = { r: 'R1', t: 'R2', y: 'R3', u: 'R4' };
  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    const typing = tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox');
    if (typing || (tag === 'BUTTON' && e.key === ' ')) return;   // Space trên nút đang focus = bấm nút đó (tránh xung đôi)
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { helpEl.hidden = true; return; }
    if (e.shiftKey && /^Digit[1-4]$/.test(e.code)) {
      if (!sim.pendant.enable.key) sim.setup.prepare(Number(e.code.slice(5)));   // Shift đang là Enable ⇒ không đặt vật
      return;
    }
    const key = e.key.toLowerCase();
    if (jobKeys[key]) { sim.manual.run(jobKeys[key]); return; }
    switch (key) {
      case 'g': sim.manual.runAll(); break;
      case 'v': {   // bàn thử thị giác: thân tư thế ngẫu nhiên tại P1 + chụp ảnh
        visionMonitor.setVisible(true);
        visionMonitor._say(benchShot());
        break;
      }
      case ' ': e.preventDefault(); sim.io.pulse(sim.plc.running ? 'DI_01' : 'DI_00'); break;   // Space = START / STOP
      case 'x': sim.io.pulse('DI_01'); break;
      case 'e': controlBar.toggleEstop(); break;
      case 'h': helpEl.hidden = !helpEl.hidden; break;
      case 'p': pendant.toggle(); break;
      case 'c': sim.io.pulse('DI_03'); break;
      case 'a': sim.demo.toggle(); break;
      case 'z': {
        const on = zones.toggle();
        axes.visible = on;
        robotCell.setMarkersVisible(on);
        break;
      }
      case 'd': debugPanel.setVisible(!debugPanel.visible); break;
      case '-': stepper.speed = stepper.speed - SIM.SPEED_STEP; break;
      case '=': case '+': stepper.speed = stepper.speed + SIM.SPEED_STEP; break;
      default: break;
    }
  });

  let uiAcc = 0;
  const updateUi = () => {
    hud.update({ fps: fpsMeter.fps, speed: stepper.speed, tableText: tableText(), camLabel: camLabel(), sim });
    controlBar.update();
    visionMonitor.update();
    tabs.update({ fps: fpsMeter.fps });
    sim.preview.refresh(pendant.previewFocus());
    pendant.update();
    pendantBtn.classList.toggle('active', pendant.visible);
    const info = sm.renderer.info;
    const p = sm.camera.position;
    const plc = sim.plc;
    const st = sim.model.stats;
    const last = plc.cycleTimes.length ? plc.cycleTimes[plc.cycleTimes.length - 1] : 0;
    debugPanel.update({
      live: [
        `FPS ${fpsMeter.fps.toFixed(1)}   draw ${info.render.calls}   tri ${info.render.triangles}`,
        `geom ${info.memory.geometries}   tex ${info.memory.textures}   children ${sm.scene.children.length}`,
        `sim t=${sim.time.toFixed(2)} s   speed ${stepper.speed.toFixed(1)}×   cam ${rig.currentId} (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`,
        `PLC ${plc.state} · pha ${plc.phase}${plc.blockReason ? ` (chờ ${plc.blockReason})` : ''} · chu kỳ ${plc.cycles} (gần nhất ${last.toFixed(1)} s) · AUTO DEMO ${sim.demo.enabled ? 'BẬT' : 'tắt'}`,
        `${tableText()}   zone vi phạm ${sim.zoneGuard.count}${plc.alarm ? ` · BÁO ĐỘNG ${plc.alarm}` : ''}`,
        `I/O: ${['DI_00', 'DI_02', 'DI_10', 'DI_11', 'DI_12', 'DI_13', 'DI_14'].map((n) => `${n}=${sim.io.get(n)}`).join(' ')} | ${['DO_00', 'DO_01', 'DO_02', 'DO_08', 'DO_10', 'DO_11', 'DO_12', 'DO_13'].map((n) => `${n}=${sim.io.get(n)}`).join(' ')}`,
        `sinh=${st.spawned} NG bỏ=${st.ngBinned} OK đóng thùng=${st.okPacked} thùng ra=${st.cartonsShipped} · thùng trên băng=${sim.model.cartons.size}`,
        ...robotCell.describe(),
        `UDP ${['R1', 'R2', 'R3', 'R4'].map((id) => `${id}:${sim.udp.links[id].state[0]} tx${sim.udp.links[id].tx}/rx${sim.udp.links[id].rx}`).join(' ')}`,
        'Phím: 1-6 camera · Space START · X STOP · E E-STOP · C RESET · A AUTO DEMO · Z vùng · D bảng · -/= tốc độ · H trợ giúp',
        'Chạy tay (khi IDLE): R/T/Y/U = job R1/R2/R3/R4 · G = cả 4 · Shift+1…4 = đặt sẵn vật tại S1…S4 · V = thử thị giác (thân xoay ngẫu nhiên tại P1)',
      ],
    });
  };

  let last = performance.now();
  let crashed = false;
  let firstFrame = true;
  const frame = (now) => {
    if (crashed) return;
    try {
      const dt = (now - last) / 1000;
      last = now;
      fpsMeter.tick(dt);
      stepper.advance(dt, simStep);
      sim.deploy.pump(DEPLOY.STEPS_PER_FRAME);           // ô chạy khô (nếu đang có) tiến thêm một đoạn mỗi khung
      table.sync();
      robotCell.sync(dt);
      robotCell.applyHighlight(highlight);
      ghosts.sync(sim.preview);
      pathView.sync(sim.preview);
      products.sync();
      infeedView.update(sim.infeed);
      const shot = visionCam.update();                   // sau khi mesh đã khớp model
      if (shot) sim.vision.deliver(shot, shot.id);       // ảnh → xử lý → kết quả cho PLC (và cho Vision Monitor)
      outfeedView.update(sim.outfeed);
      fixtures.tower.set({ green: !!sim.io.get('DO_04'), yellow: !!sim.io.get('DO_05'), red: !!sim.io.get('DO_06') });
      rig.update(dt);
      cameraBar.update(dt);
      sm.controls.update();
      sm.render();
      if (firstFrame) {
        firstFrame = false;
        document.getElementById('loading').hidden = true;
      }
      uiAcc += dt;
      if (uiAcc >= UI_PERIOD) {
        uiAcc = 0;
        updateUi();
      }
    } catch (err) {
      crashed = true;
      showErrorOverlay(err);
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  if (DEBUG) {
    window.__cell = {
      sim, sm, floorDeck, table, zones, rig, stepper, simStep, fixtures, products, infeedView, outfeedView, robotCell,
      controlBar, cameraBar, tabs, hud, highlight, pendant, panelToggle, ghosts, pathView, visionCam, visionMonitor,
    };
  }
}

try {
  boot();
} catch (err) {
  showErrorOverlay(err);
}
