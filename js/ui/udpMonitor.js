// Khối giám sát UDP (HSES cổng 10040): trạng thái liên kết 4 robot, Tx/Rx, độ trễ, vị trí lấy từ chính phản hồi,
// nút giả lập mất liên kết, log gói và khung hex TX/RX. Chỉ ĐỌC `sim.udp`.
import { ROBOT_IDS, UDP } from '../config.js';
import { hex, describePacket } from '../control/udpProtocol.js';
import { el, setText, setOn, fmtSim } from './dom.js';

const LOG_ROWS = 8;
const HEX_BYTES = 64;

export class UdpMonitor {
  /**
   * @param {HTMLElement} root
   * @param {import('../control/sim.js').Sim} sim
   */
  constructor(root, sim) {
    this.sim = sim;
    this.pinned = 0;            // seq của gói được chọn xem (0 = luôn xem gói mới nhất)
    this.paused = false;
    this._seen = -1;

    const head = el('div', 'udp-row udp-head', '', root);
    ['Robot · IP', 'Liên kết', 'Tx', 'Rx', 'ms', ''].forEach((t) => el('span', '', t, head));
    this.rows = ROBOT_IDS.map((id) => {
      const link = sim.udp.links[id];
      const row = el('div', 'udp-row', '', root);
      row.dataset.robot = id;
      const name = el('span', 'udp-name', `${id} · ${link.ip}`, row);
      name.title = `UDP ${link.ip}:${link.port}`;
      const chip = el('span', 'chip udp-chip', 'CONNECTED', row);
      const tx = el('span', 'mono', '0', row);
      const rx = el('span', 'mono', '0', row);
      const lat = el('span', 'mono', '0', row);
      const loss = el('button', 'mini-btn', 'Ngắt', row);
      loss.type = 'button';
      loss.title = `Giả lập mất liên kết ${id} (TIMEOUT sau ${UDP.TIMEOUT * 1000} ms)`;
      loss.addEventListener('click', () => sim.udp.setLinkLoss(id, !sim.udp.links[id].lossSim));
      const pos = el('span', 'udp-pos mono dim', '', row);
      return { id, chip, tx, rx, lat, loss, pos };
    });

    const bar = el('div', 'udp-logbar', '', root);
    el('span', 'dim', 'Log gói UDP', bar);
    const lab = el('label', 'udp-pause', '', bar);
    this.pauseChk = el('input', '', '', lab);
    this.pauseChk.type = 'checkbox';
    this.pauseChk.addEventListener('change', () => { this.paused = this.pauseChk.checked; });
    el('span', '', 'Dừng cuộn', lab);

    const list = el('div', 'udp-log', '', root);
    this.logRows = [];
    for (let i = 0; i < LOG_ROWS; i++) {
      const r = el('div', 'udp-log-row', '', list);
      r.addEventListener('click', () => this._pin(r._seq));
      this.logRows.push(r);
    }
    this.frame = el('pre', 'udp-frame', 'Chọn một gói trong log để xem khung hex.', root);
  }

  _pin(seq) {
    this.pinned = this.pinned === seq ? 0 : seq;
    this._seen = -1;
  }

  update() {
    const { udp } = this.sim;
    for (const r of this.rows) {
      const l = udp.links[r.id];
      setText(r.chip, l.state);
      setOn(r.chip, 'bad', l.state !== 'CONNECTED');
      setOn(r.chip, 'good', l.state === 'CONNECTED');
      setText(r.tx, String(l.tx));
      setText(r.rx, String(l.rx));
      setText(r.lat, l.rx ? l.latencyMs.toFixed(1) : '—');
      setText(r.loss, l.lossSim ? 'Nối lại' : 'Ngắt');
      setOn(r.loss, 'on', l.lossSim);
      setText(r.pos, l.rx ? `X ${l.pos.x_mm.toFixed(3)}  Y ${l.pos.y_mm.toFixed(3)}  Z ${l.pos.z_mm.toFixed(3)}  Rz ${l.pos.rz_deg.toFixed(2)}°` : '');
    }
    if (this.paused || udp.logSeq === this._seen) return;
    this._seen = udp.logSeq;
    const log = udp.log;
    for (let i = 0; i < LOG_ROWS; i++) {
      const e = log[log.length - 1 - i];
      const row = this.logRows[i];
      row._seq = e ? e.seq : 0;
      if (!e) { setText(row, ''); continue; }
      setText(row, `${fmtSim(e.t)} ${e.dir} ${e.id} ${e.text.replace(/^(REQ|ANS) /, '')}`);
      setOn(row, 'tx', e.dir === 'TX');
      setOn(row, 'sel', e.seq === this.pinned);
    }
    const shown = this.pinned ? log.find((e) => e.seq === this.pinned) : log[log.length - 1];
    if (this.pinned && !shown) this.pinned = 0;      // gói đã trôi khỏi log
    if (shown) {
      setText(this.frame, `${shown.dir} ${shown.id} @ ${fmtSim(shown.t)}  ${shown.dir === 'TX' ? '→' : '←'} ${UDP.IPS[shown.id]}:${UDP.PORT}\n${hex(shown.bytes, HEX_BYTES)}\n${describePacket(shown.bytes)}`);
    }
  }
}
