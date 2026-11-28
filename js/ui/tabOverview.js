// Tab 1 — Tổng quan & I/O SCADA: bộ đếm sản phẩm, chu kỳ, trạng thái hệ, đèn tháp, lưới LED I/O và UDP monitor.
// Chỉ ĐỌC model (cellModel, plc, ioMap); không chứa logic điều khiển.
import { SIGNALS } from '../control/ioMap.js';
import { el, setText, setOn, setAttr } from './dom.js';
import { UdpMonitor } from './udpMonitor.js';

const CYCLE_AVG_N = 8;   // số chu kỳ gần nhất để lấy trung bình

/**
 * Số liệu hiển thị từ model. OK = đã vào thùng (kể cả thùng chưa ra), NG = đã vào thùng phế,
 * Đang xử lý = Tổng − OK − NG (còn trên băng / mâm / tool).
 * @param {import('../control/cellModel.js').CellModel} model
 * @param {import('../control/plc.js').PLC} plc
 */
export function computeCounters(model, plc) {
  const st = model.stats;
  let inCartons = 0;
  for (const c of model.cartons.values()) inCartons += c.count;
  const ok = st.okPacked + inCartons;
  const ng = st.ngBinned;
  const times = plc.cycleTimes;
  const n = Math.min(times.length, CYCLE_AVG_N);
  let sum = 0;
  for (let i = times.length - n; i < times.length; i++) sum += times[i];
  const total = st.spawned - st.discarded;     // vật bị dọn khi chạy thử / thả sai chỗ không còn trong dây chuyền
  return {
    total, ok, ng, wip: total - ok - ng, cartons: st.cartonsShipped,
    ngRate: ok + ng > 0 ? (ng / (ok + ng)) * 100 : 0,
    cycles: plc.cycles, cycleLast: n ? times[times.length - 1] : 0, cycleAvg: n ? sum / n : 0,
  };
}

export class TabOverview {
  /**
   * @param {HTMLElement} root nội dung tab
   * @param {import('../control/sim.js').Sim} sim
   */
  constructor(root, sim) {
    this.sim = sim;
    this.root = root;

    // ── Trạng thái hệ + đèn tháp ──
    const sys = el('div', 'card sys-row', '', root);
    this.sysState = el('span', 'sys-state', 'IDLE', sys);
    this.sysPhase = el('span', 'sys-phase dim', '', sys);
    el('span', 'grow', '', sys);
    this.sysMode = el('span', 'chip', 'AUTO', sys);
    const tower = el('span', 'tower', '', sys);
    tower.title = 'Đèn tháp: xanh = chạy · vàng = chờ/dừng · đỏ = E-STOP/báo động';
    this.tower = { green: el('i', 'lamp green', '', tower), yellow: el('i', 'lamp yellow', '', tower), red: el('i', 'lamp red', '', tower) };

    // ── Bộ đếm ──
    el('h3', 'sec-title', 'Sản xuất', root);
    const grid = el('div', 'stat-grid', '', root);
    this.stat = {};
    [
      ['total', 'Tổng phôi', 'Tổng số thân vỏ đã sinh trên băng tải vào'],
      ['ok', 'OK', 'Sản phẩm hoàn chỉnh đã vào thùng carton (kể cả thùng chưa ra)'],
      ['ng', 'NG', 'Thân NG đã bỏ vào thùng phế'],
      ['ngRate', 'Tỷ lệ NG', 'NG / (OK + NG)'],
      ['cartons', 'Thùng xuất', 'Thùng đủ 4 sản phẩm đã ra khỏi băng tải ra'],
      ['wip', 'Đang xử lý', 'Tổng − OK − NG: còn trên băng / mâm / tool'],
      ['cycleLast', 'Chu kỳ cuối', 'Thời gian chu kỳ index-to-index gần nhất (giây mô phỏng)'],
      ['cycleAvg', 'Chu kỳ TB', `Trung bình ${CYCLE_AVG_N} chu kỳ gần nhất`],
      ['cycles', 'Số chu kỳ', 'Số chu kỳ index đã hoàn tất'],
      ['fps', 'FPS', 'Khung hình/giây của trình duyệt'],
    ].forEach(([key, label, tip]) => {
      const c = el('div', 'stat', '', grid);
      c.title = tip;
      el('div', 'stat-label', label, c);
      this.stat[key] = el('div', 'stat-value', '0', c);
    });

    // ── Lưới LED I/O ──
    el('h3', 'sec-title', 'I/O PLC MP3300', root);
    const leds = el('div', 'led-grid', '', root);
    this.leds = SIGNALS.map((s) => {
      const cell = el('div', 'led-cell', '', leds);
      cell.title = `${s.name}: ${s.desc}`;
      cell.dataset.signal = s.name;
      el('i', 'led', '', cell);
      el('span', 'led-name', s.name, cell);
      return { name: s.name, cell };
    });

    // ── UDP ──
    el('h3', 'sec-title', 'Giám sát UDP · HSES cổng 10040', root);
    this.udp = new UdpMonitor(el('div', 'udp-box', '', root), sim);
  }

  /** @param {{fps:number}} ctx */
  update({ fps }) {
    const { sim } = this;
    const { plc, io } = sim;
    const c = computeCounters(sim.model, plc);
    setText(this.sysState, plc.state);
    setOn(this.sysState, 'run', plc.state === 'RUN' || plc.state === 'STOPPING');
    setOn(this.sysState, 'alarm', plc.state === 'ESTOP');
    setText(this.sysPhase, `${plc.phase}${plc.blockReason ? ` · chờ ${plc.blockReason}` : ''}${plc.alarm ? ` · ${plc.alarm}` : ''}`);
    setText(this.sysMode, io.get('DI_04') ? 'AUTO' : 'MANUAL');
    setOn(this.tower.green, 'on', io.get('DO_04'));
    setOn(this.tower.yellow, 'on', io.get('DO_05'));
    setOn(this.tower.red, 'on', io.get('DO_06'));

    setText(this.stat.total, String(c.total));
    setText(this.stat.ok, String(c.ok));
    setText(this.stat.ng, String(c.ng));
    setText(this.stat.ngRate, `${c.ngRate.toFixed(1)} %`);
    setText(this.stat.cartons, String(c.cartons));
    setText(this.stat.wip, String(c.wip));
    setText(this.stat.cycleLast, c.cycleLast ? `${c.cycleLast.toFixed(1)} s` : '—');
    setText(this.stat.cycleAvg, c.cycleAvg ? `${c.cycleAvg.toFixed(1)} s` : '—');
    setText(this.stat.cycles, String(c.cycles));
    setText(this.stat.fps, fps.toFixed(0));

    for (const l of this.leds) {
      const on = io.get(l.name) === 1;
      setOn(l.cell, 'on', on);
      setAttr(l.cell, 'data-on', on ? '1' : '0');
    }
    this.udp.update();
  }
}
