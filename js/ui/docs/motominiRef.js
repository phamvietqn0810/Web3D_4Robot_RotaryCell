// Dữ liệu THAM KHẢO của robot thật (không dùng để dựng/điều khiển mô hình): Yaskawa MotoMINI, chép từ
// Bảng 1 – Bài thí nghiệm 1 (All_TN-Robot.pdf). Số liệu bố cục/mô hình của dự án vẫn chỉ lấy từ config.js.
export const MOTOMINI_REF = Object.freeze({
  source: 'Bảng 1, Bài TN 1 (Kỹ thuật Robot, ĐHBK TPHCM)',
  controller: 'YRC1000micro',
  dof: 6,
  payload_kg: 0.5,
  repeatability_mm: 0.02,
  workRadius_mm: 350,        // không gian làm việc hình cầu bán kính 350 mm
  // [trục, nhỏ nhất (°), lớn nhất (°), vận tốc tối đa (°/s)] — thứ tự S, L, U, R, B, T ↔ J1…J6
  axes: Object.freeze([
    Object.freeze({ name: 'S', min: -170, max: 170, speed: 315 }),
    Object.freeze({ name: 'L', min: -85, max: 90, speed: 315 }),
    Object.freeze({ name: 'U', min: -50, max: 90, speed: 420 }),
    Object.freeze({ name: 'R', min: -140, max: 140, speed: 600 }),
    Object.freeze({ name: 'B', min: -30, max: 210, speed: 600 }),
    Object.freeze({ name: 'T', min: -360, max: 360, speed: 600 }),
  ]),
});

/** Khác biệt giữa máy thật và mô hình rút gọn của dự án — kèm lý do. */
export const MODEL_DIFFERENCES = Object.freeze([
  'Mô hình bỏ offset vai (a1 = 0) và coi cổ tay là cầu (3 trục J4–J6 cắt nhau): nhờ vậy IK giải được bằng công thức, không phải lặp số.',
  'Chu trình chỉ dùng tư thế tool hướng xuống, cấu hình khuỷu hướng lên cố định (J4 = 0, J5 = 90° − J2 − J3) — tránh lật khuỷu giữa chu trình.',
  'Kích thước khâu và giới hạn khớp được chọn theo bố cục ô (CLAUDE.md §4.6) nên tầm với và dải khớp khác máy thật; tốc độ khớp cũng thấp hơn.',
  'Chiều dương và vị trí 0° của từng trục máy thật quy ước theo Hình 2 trong tài liệu. Mô hình dùng quy tắc bàn tay phải riêng (cột "Chuyển động") nên không so trực tiếp dấu của các dải góc.',
]);
