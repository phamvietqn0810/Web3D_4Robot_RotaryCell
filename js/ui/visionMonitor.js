// Vision Monitor (PIP) trên vùng 3D (Task 21): ảnh camera P1 ở ba chế độ xem, số liệu của lần chụp gần nhất, bộ đếm độ chính xác,
// nút Chụp nền / Chụp thử, công tắc Tư thế ngẫu nhiên. UI thuần: chỉ ĐỌC `sim.vision` / `sim.model.visionStats`; mọi hành động đi qua
// callback do main.js cấp hoặc API của Sim (CLAUDE.md §8.13). DOM cập nhật theo nhịp 10 Hz do main.js gọi `update()`.
import { VISION } from '../config.js';

const VIEWS = [['raw', 'Ảnh gốc'], ['mask', 'Mặt nạ'], ['ai', 'Kết quả AI']];
const MM_PX = (VISION.FOV * 1000) / VISION.RES;

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export class VisionMonitor {
  /**
   * @param {HTMLElement} parent vùng 3D
   * @param {{sim:object, captureBackground:()=>{ok:boolean,msg:string}, bench:()=>{ok:boolean,msg:string}}} o
   */
  constructor(parent, { sim, captureBackground, bench }) {
    this.sim = sim;
    this.pipe = sim.vision;
    this.view = 'ai';
    this.visible = false;
    this.collapsed = false;
    this._drawn = -1;                                    // lastCount đã vẽ
    this.root = el('div');
    this.root.id = 'vision-monitor';
    this.root.hidden = true;

    const head = el('div', 'vm-head');
    this.title = el('span', 'vm-title', `VISION MONITOR · P1 · ${VISION.RES}×${VISION.RES} · ${MM_PX.toFixed(2)} mm/px`);
    this.badge = el('span', 'vm-badge', '—');
    this.fold = el('button', 'vm-btn', '▾');
    this.fold.type = 'button';
    this.fold.title = 'Thu gọn / mở rộng';
    this.fold.addEventListener('click', () => this.setCollapsed(!this.collapsed));
    const close = el('button', 'vm-btn', '✕');
    close.type = 'button';
    close.title = 'Đóng (phím V mở lại và chụp thử)';
    close.addEventListener('click', () => this.setVisible(false));
    head.append(this.title, this.badge, this.fold, close);

    this.body = el('div', 'vm-body');
    const tabs = el('div', 'vm-tabs');
    this.tabBtns = new Map();
    for (const [id, label] of VIEWS) {
      const b = el('button', 'vm-tab', label);
      b.type = 'button';
      b.addEventListener('click', () => this.setView(id));
      tabs.appendChild(b);
      this.tabBtns.set(id, b);
    }
    this.canvas = el('canvas');
    this.canvas.width = VISION.RES;
    this.canvas.height = VISION.RES;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });   // canvas nhỏ; cho phép test đọc lại pixel không bị cảnh báo
    this.image = this.ctx.createImageData(VISION.RES, VISION.RES);

    this.verdict = el('div', 'vm-verdict', 'Chưa có ảnh');
    this.lines = [el('div', 'vm-line'), el('div', 'vm-line'), el('div', 'vm-line'), el('div', 'vm-line')];
    this.acc = el('div', 'vm-line vm-acc');

    const tools = el('div', 'vm-tools');
    this.bgBtn = el('button', 'vm-act', 'Chụp nền');
    this.bgBtn.type = 'button';
    this.bgBtn.title = 'Get Background: lưu ảnh băng tải trống làm nền để trừ nền (chỉ khi ô IDLE, không có thân trong vùng nhìn)';
    this.bgBtn.addEventListener('click', () => this._say(captureBackground()));
    this.benchBtn = el('button', 'vm-act', 'Chụp thử (V)');
    this.benchBtn.type = 'button';
    this.benchBtn.title = 'Đặt một thân tư thế ngẫu nhiên tại P1 và chụp (chỉ khi ô IDLE)';
    this.benchBtn.addEventListener('click', () => this._say(bench()));
    const poseLabel = el('label', 'vm-pose');
    this.poseBox = document.createElement('input');
    this.poseBox.type = 'checkbox';
    this.poseBox.checked = !!sim.model.randomPose;
    this.poseBox.addEventListener('change', () => { sim.setRandomPose(this.poseBox.checked); this.poseBox.blur(); });
    poseLabel.append(this.poseBox, el('span', '', ' Tư thế ngẫu nhiên'));
    poseLabel.title = 'Thân sinh RA SAU lúc bật/tắt mới đổi tư thế (thân đang trên băng giữ nguyên)';
    tools.append(this.bgBtn, this.benchBtn, poseLabel);
    this.msg = el('div', 'vm-msg', '');

    this.body.append(tabs, this.canvas, this.verdict, ...this.lines, this.acc, tools, this.msg);
    this.root.append(head, this.body);
    parent.appendChild(this.root);
    this.setView('ai');
  }

  setVisible(v) {
    this.visible = v;
    this.root.hidden = !v;
    if (v) this._drawn = -1;
  }

  setCollapsed(c) {
    this.collapsed = c;
    this.body.hidden = c;
    this.fold.textContent = c ? '▸' : '▾';
    this.root.classList.toggle('collapsed', c);
  }

  setView(id) {
    this.view = id;
    for (const [k, b] of this.tabBtns) b.classList.toggle('active', k === id);
    this._drawn = -1;
  }

  _say(r) {
    this.msg.textContent = r.msg;
    this.msg.className = `vm-msg ${r.ok ? 'ok' : 'bad'}`;
  }

  /** Gọi theo nhịp UI (10 Hz). */
  update() {
    if (!this.visible) return;
    const idle = this.sim.idleStatus().ok;
    this.bgBtn.disabled = !idle || !this.pipe.imageMode;
    this.benchBtn.disabled = !idle;
    if (document.activeElement !== this.poseBox) this.poseBox.checked = !!this.sim.model.randomPose;
    const mode = this.pipe.mode;
    this.badge.textContent = mode === 'image' ? 'ẢNH' : 'ORACLE';
    this.badge.className = `vm-badge ${mode}`;
    this._stats();
    if (this.collapsed || this._drawn === this.pipe.lastCount) return;
    this._drawn = this.pipe.lastCount;
    this._draw();
  }

  _stats() {
    const r = this.pipe.last;
    const s = this.sim.model.visionStats;
    if (!r) {
      this.verdict.textContent = 'Chưa có ảnh — START hoặc nhấn V';
      this.verdict.className = 'vm-verdict';
      for (const l of this.lines) l.textContent = '';
    } else if (!r.found) {
      this.verdict.textContent = `Không thấy thân (${r.reason})`;
      this.verdict.className = 'vm-verdict bad';
      for (const l of this.lines) l.textContent = '';
    } else {
      this.verdict.textContent = `${r.code} · tin cậy ${(r.confidence * 100).toFixed(0)} %`;
      this.verdict.className = `vm-verdict ${r.ng ? 'bad' : 'ok'}`;
      this.lines[0].textContent = `Base Frame R1: x ${r.bf.x_mm.toFixed(1)} · y ${r.bf.y_mm.toFixed(1)} mm · θ ${r.theta_deg.toFixed(1)}° (rz ${r.bf.rz_deg.toFixed(1)}°)`;
      const p = r.plan;
      this.lines[1].textContent = p && p.ok
        ? `Gắp: yaw ${p.rzPick_deg.toFixed(1)}° (k=${p.k}) · J4 dự đoán ${p.j4Pick_deg.toFixed(0)}° · đặt yaw ${p.rzPlace_deg.toFixed(1)}°`
        : 'Gắp: không có kế hoạch an toàn';
      this.lines[2].textContent = `Xử lý: ${r.ms.toFixed(1)} ms (đồng hồ thật) · ${r.mode === 'image' ? `bộ phân loại ${r.classifier}` : 'oracle (không qua ảnh)'}`;
      this.lines[3].textContent = r.scores ? `Điểm lỗi (≥1 = NG): xước ${r.scores.scratch.toFixed(2)} · tem ${r.scores.misalign.toFixed(2)} · màu ${r.scores.color.toFixed(2)}` : '';
    }
    this.acc.textContent = `Độ chính xác: đã chấm ${s.inspected} · đúng ${s.correct} · bỏ sót ${s.escapes} · loại nhầm ${s.falseRejects}${s.notFound ? ` · không thấy ${s.notFound}` : ''}`;
    this.acc.classList.toggle('bad', s.escapes + s.falseRejects + s.notFound > 0);
  }

  _draw() {
    const { ctx, canvas } = this;
    const r = this.pipe.last;
    if (!this.pipe.imageMode || !r || r.mode !== 'image') {
      ctx.fillStyle = '#05080c';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#7b8a9a';
      ctx.font = '12px Consolas, monospace';
      ctx.fillText(this.pipe.imageMode ? 'Chưa có ảnh' : 'Chế độ oracle: không có ảnh', 12, 20);
      return;
    }
    if (this.view === 'mask') {
      const m = this.pipe.lastMask;
      const d = this.image.data;
      for (let k = 0; k < m.length; k++) {
        const v = m[k] ? 255 : 0;
        d[k * 4] = v; d[k * 4 + 1] = v; d[k * 4 + 2] = v; d[k * 4 + 3] = 255;
      }
    } else {
      this.image.data.set(this.pipe.lastImage);
    }
    ctx.putImageData(this.image, 0, 0);
    if (this.view === 'ai' && r.found) this._overlay(r);
  }

  /** Khung vuông 60 mm xoay theo θ đo được, tâm, hướng +y của thân và nhãn lớp. */
  _overlay(r) {
    const g = this.ctx;
    const color = r.ng ? '#ff4d4f' : '#3ddc84';
    const half = (60 / MM_PX) / 2;
    const a = (r.theta_img_deg * Math.PI) / 180;
    const c = Math.cos(a); const s = Math.sin(a);
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], i) => {
      const x = sx * half; const y = -sy * half;
      const u = r.u + c * x - s * y; const v = r.v - (s * x + c * y);
      if (i === 0) g.moveTo(u, v); else g.lineTo(u, v);
    });
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(r.u - 6, r.v); g.lineTo(r.u + 6, r.v); g.moveTo(r.u, r.v - 6); g.lineTo(r.u, r.v + 6);
    g.stroke();
    g.strokeStyle = '#ffd400';                           // hướng +y của thân (phía tem)
    g.beginPath();
    g.moveTo(r.u, r.v);
    g.lineTo(r.u - Math.sin(a) * half, r.v - Math.cos(a) * half);
    g.stroke();
    g.fillStyle = 'rgba(5,8,12,0.75)';
    g.fillRect(4, 4, 150, 20);
    g.fillStyle = color;
    g.font = 'bold 13px Consolas, monospace';
    g.fillText(`${r.code} ${(r.confidence * 100).toFixed(0)}%`, 10, 19);
  }
}
