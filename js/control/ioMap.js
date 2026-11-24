// Bản đồ I/O của PLC MP3300 (CLAUDE.md §6.2): bảng tín hiệu, bus đọc/ghi, bắt cạnh lên/xuống, lịch sử thay đổi.
// Quy ước: DI_02 (E-STOP) là tiếp điểm NC — 1 = bình thường, 0 = nhấn dừng khẩn.

/** Định nghĩa tín hiệu: [tên, mô tả, mặc định]. */
const DEFS = [
  ['DI_00', 'START (nút nhấn)', 0],
  ['DI_01', 'STOP (dừng cuối chu kỳ)', 0],
  ['DI_02', 'E-STOP (NC: 0 = dừng khẩn)', 1],
  ['DI_03', 'RESET lỗi', 0],
  ['DI_04', 'Chế độ AUTO', 0],
  ['DI_10', 'Camera: kết quả sẵn sàng', 0],
  ['DI_11', 'Cảm biến quang băng tải vào', 0],
  ['DI_12', 'TẤT CẢ trạm xong = AND(OT#(3) R1…R4)', 0],
  ['DI_13', 'Mâm đã vào vị trí (đủ 90°)', 1],
  ['DI_14', 'Có thùng tại C4', 0],
  ['DI_15', 'Thùng ra tới cuối băng tải', 0],
  ['DO_00', 'Chạy băng tải vào', 0],
  ['DO_01', 'Lệnh index mâm xoay', 0],
  ['DO_02', 'Chạy băng tải ra', 0],
  ['DO_03', 'Cấp thùng rỗng', 0],
  ['DO_04', 'Đèn tháp XANH', 0],
  ['DO_05', 'Đèn tháp VÀNG', 0],
  ['DO_06', 'Đèn tháp ĐỎ', 0],
  ['DO_08', 'Trigger camera', 0],
  ['DO_10', 'Cho phép chạy chu trình R1 (→ IN#(1))', 0],
  ['DO_11', 'Cho phép chạy chu trình R2 (→ IN#(1))', 0],
  ['DO_12', 'Cho phép chạy chu trình R3 (→ IN#(1))', 0],
  ['DO_13', 'Cho phép chạy chu trình R4 (→ IN#(1))', 0],
];

export const SIGNALS = Object.freeze(DEFS.map(([name, desc, def]) => Object.freeze({ name, desc, def })));
const HISTORY_MAX = 400;

export class IoMap {
  constructor() {
    this._v = new Map();
    this._prev = new Map();
    this._desc = new Map();
    for (const s of SIGNALS) {
      this._v.set(s.name, s.def);
      this._prev.set(s.name, s.def);
      this._desc.set(s.name, s.desc);
    }
    this.time = 0;                 // s mô phỏng (PLC cập nhật) — gắn dấu thời gian cho lịch sử
    this.history = [];             // { t, name, value } — mới nhất ở cuối, tối đa HISTORY_MAX
    this._pulses = new Set();      // tín hiệu xung: tự về 0 sau vòng quét kế
  }

  get names() {
    return SIGNALS.map((s) => s.name);
  }

  describe(name) {
    return this._desc.get(name);
  }

  /** Giá trị (0/1) của tín hiệu. */
  get(name) {
    const v = this._v.get(name);
    if (v === undefined) throw new Error(`Tín hiệu không tồn tại: ${name}`);
    return v;
  }

  /** Ghi tín hiệu (boolean/số → 0/1); ghi vào lịch sử khi giá trị đổi. */
  set(name, value) {
    const old = this.get(name);
    const v = value ? 1 : 0;
    if (v === old) return;
    this._v.set(name, v);
    this.history.push({ t: this.time, name, value: v });
    if (this.history.length > HISTORY_MAX) this.history.shift();
  }

  /** Xung nút nhấn: lên 1 cho đúng một vòng quét PLC rồi tự về 0 (như thao tác nhấn thật). */
  pulse(name) {
    this.set(name, 1);
    this._pulses.add(name);
  }

  /** Cạnh lên kể từ lần `endScan()` trước. */
  rose(name) {
    return this.get(name) === 1 && this._prev.get(name) === 0;
  }

  /** Cạnh xuống kể từ lần `endScan()` trước. */
  fell(name) {
    return this.get(name) === 0 && this._prev.get(name) === 1;
  }

  /** Chốt trạng thái hiện tại làm "trước" cho vòng quét kế (gọi cuối mỗi vòng quét PLC). */
  endScan() {
    for (const [k, v] of this._v) this._prev.set(k, v);
    for (const n of this._pulses) this.set(n, 0);
    this._pulses.clear();
  }

  /** Ảnh chụp toàn bộ tín hiệu: { name: 0|1 }. */
  snapshot() {
    return Object.fromEntries(this._v);
  }
}
