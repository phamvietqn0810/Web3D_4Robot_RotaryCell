// ★ NGUỒN SỰ THẬT của toàn bộ bố cục / kích thước / thông số (CLAUDE.md §4).
// Quy ước: toạ độ Three.js (Y-up), đơn vị MÉT, trừ khi tên có hậu tố _mm / Deg.
// Cấm hard-code các số này ở tệp khác — hãy dùng các hàm dẫn xuất ở cuối tệp.
import { DEG, MM, bfToRobotWorld, robotWorldToBf, rToTxyz, tToRxyz } from './utils/coords.js';
import { aabbGap, pointInRect, pointRectDistance, wrapAngle } from './utils/math.js';
import { LayoutError } from './utils/assert.js';
import { getKin } from './kinematics/robotKin.js';

/** Đóng băng đệ quy để tránh sửa nhầm cấu hình lúc chạy. */
function deepFreeze(o) {
  Object.values(o).forEach((v) => {
    if (v && typeof v === 'object') deepFreeze(v);
  });
  return Object.freeze(o);
}

// ───────────────────────── 4.1 Hằng số mặt phẳng & mô phỏng ─────────────────────────
export const FLOOR_Y = 0.0;
export const DECK_TOP_Y = 0.78;   // mặt bàn máy
export const WORK_Y = 0.80;       // mặt làm việc: băng tải, sàn nest, mặt đế robot, khay nắp
export const SIM_DT = 1 / 120;    // bước mô phỏng cố định (s) ≈ chu kỳ scan MP3300

export const SIM = deepFreeze({
  MAX_FRAME_DT: 0.05,   // kẹp dt thực (s)
  MAX_STEPS: 8,         // tối đa bước mô phỏng / khung
  SPEED_MIN: 0.2,
  SPEED_MAX: 3.0,
  SPEED_STEP: 0.1,
  SPEED_DEFAULT: 1.0,
});

export const TIMING = deepFreeze({
  T_INDEX: 1.0,         // s — mâm xoay 90°
  T_VISION: 0.8,        // s — camera chấm OK/NG
  T_VACUUM: 0.3,        // s — chờ chân không
  T_GRIP: 0.3,          // s — chờ kẹp
  T_SCREW: 0.4,         // s — mỗi góc vít/laser
  INFEED_SPEED: 0.20,   // m/s
  OUTFEED_SPEED: 0.25,  // m/s
  CAMERA_MOVE: 0.8,     // s (thời gian thực) — chuyển camera preset
});

/** Máy chủ HSES giả (YRC1000micro, CLAUDE.md §6.5). Thời gian tính theo thời gian MÔ PHỎNG. */
export const UDP = deepFreeze({
  PORT: 10040,                    // cổng UDP của High-Speed Ethernet Server
  HEADER_SIZE: 32,                // byte — header 24 + sub-header lệnh 8
  IDENT: 'YERC',                  // 4 byte đầu gói (đọc LE = 0x43524559)
  CLIENT_IP: '192.168.255.1',     // IP giả của SCADA/PLC
  IPS: { R1: '192.168.255.11', R2: '192.168.255.12', R3: '192.168.255.13', R4: '192.168.255.14' },
  POLL_HZ: 10,                    // thăm dò mỗi robot
  LATENCY_MIN: 0.005,             // s — độ trễ khứ hồi giả
  LATENCY_MAX: 0.020,
  TIMEOUT: 0.5,                   // s — không có phản hồi hợp lệ ⇒ TIMEOUT
  LOG_MAX: 48,                    // số gói giữ lại trong log
  SEED: 10040,                    // seed PRNG cho độ trễ (tái lập được)
  PULSE_PER_DEG: 1000,            // xung / độ (khớp quay)
  PULSE_PER_MM: 1000,             // xung / mm (J3 tịnh tiến của SCARA)
  JOG_SPEED_FRAC: 0.4,            // tốc độ khớp khi jog / lệnh di chuyển tay (tỉ lệ tốc độ tối đa)
  JOG_LINEAR_SPEED: 0.10,         // m/s — tốc độ MOVL mặc định của lệnh di chuyển tay
});

/** Bộ thông dịch INFORM (CLAUDE.md §6.4.1). */
export const INFORM = deepFreeze({
  MAX_INSTR_PER_STEP: 2000,   // số lệnh không tốn thời gian tối đa trong một bước SIM_DT (chống treo)
  CALL_DEPTH_MAX: 16,         // số tầng CALL lồng nhau tối đa
  VAR_COUNT: 100,             // số biến mỗi loại B / I / D của mỗi robot (000…099)
  DEFAULT_VJ: 25,             // % — tốc độ MOVJ không ghi VJ= khi job chưa chạy SPEED VJ=
  ARC_MIN_GAP: 0.0005,        // m — 3 điểm MOVC gần trùng / gần thẳng hàng hơn mức này thì không dựng được cung
  ARC_START_TOL: 0.0001,      // m — TCP phải đang ở điểm đầu của đoạn cung MOVC
});

/** Dạy điểm & Teach Pendant (Giai đoạn 2). */
export const TEACH = deepFreeze({
  USER_P_RANGE: [100, 199],   // P### người dùng được ghi; P001–P099 là điểm nhà máy chỉ đọc
  FRAME_MIN_MM: 5,            // User Frame: ORG–XX' ngắn hơn, hoặc XY' cách đường ORG–XX' ít hơn ⇒ lỗi
  MAX_TCP_SPEED_MM_S: 250,    // giới hạn tốc độ TCP ở TEACH (như chế độ T1)
  ENABLE_LATCH_TIMEOUT_S: 60, // s mô phỏng không thao tác ⇒ 🔒 Giữ Enable tự nhả
  DOUBLE_SHIFT_MS: 300,       // ms THỰC giữa hai lần nhấn Shift ⇒ "bóp mạnh"
  INCH: { linear_mm: 0.1, angle_deg: 0.1 },     // mỗi lần bấm ở cấp INCH (J3 SCARA dùng linear_mm)
  // Tốc độ tay theo cấp: Descartes (mm/s) · quay Rz (°/s) · khớp quay (°/s) · khớp tịnh tiến J3 SCARA (mm/s).
  // FAST = giữ phím HIGH SPEED. Mọi chuyển động còn bị kẹp theo MAX_TCP_SPEED_MM_S.
  SPEED: {
    LOW: { linear_mm_s: 20, yaw_deg_s: 10, joint_deg_s: 5, slide_mm_s: 10 },
    MED: { linear_mm_s: 80, yaw_deg_s: 30, joint_deg_s: 20, slide_mm_s: 40 },
    HIGH: { linear_mm_s: 200, yaw_deg_s: 60, joint_deg_s: 45, slide_mm_s: 100 },
    FAST: { linear_mm_s: 250, yaw_deg_s: 90, joint_deg_s: 90, slide_mm_s: 200 },
  },
  CART_JOINT_FRAC: 0.5,       // jog Descartes: không khớp nào vượt tỉ lệ này của tốc độ tối đa (gần kỳ dị ⇒ TCP chậm lại)
  CONFIG_TOL: 1e-6,           // rad / m — khớp phải trùng nghiệm IK (khuỷu & tool-down) mới được jog Descartes
  STORAGE_KEY: 'rotary-cell.teach.v1',  // khoá lưu dữ liệu dạy trong trình duyệt (adapter tạo ở main.js)
  VERTICAL_TOL: 1e-6,         // — thành phần ngang của trục tool; lớn hơn ⇒ tool nghiêng, không dạy điểm được
  JBI_SAME_TOL: 0.001,        // mm / ° — nạp .JBI: vị trí lệch ≤ mức này coi là trùng điểm đã có (tệp ghi 3 chữ số lẻ)
});

/** Bảng công tắc / đèn ảo cho bài tập (Control Panel Hình 14 Bài 1): tên trên bảng ↔ chỉ số IN# / OT#. */
export const PANEL_IO = deepFreeze({
  IN: { I4: 5, I5: 6, I6: 7, I7: 8 },
  OUT: { Q4: 5, Q5: 6, Q6: 7, Q7: 8 },
});

/** Cấp / dọn vật khi chạy thử job người dùng. */
export const SANDBOX = deepFreeze({
  NG_SWITCH: 'I7',            // công tắc quyết định thân cấp tại P1 là NG (MAIN-22B)
  CLEAR_DIST: 0.12,           // m — tự cấp vật chỉ sau khi TCP đã rời điểm cấp xa hơn mức này (không đè vật đang giữ)
  LESSON_MAX: 3,              // số "bài học" thả sai chỗ gần nhất còn hiển thị
});

/** Xem trước quỹ đạo dự kiến của job (đi theo mọi nhánh, lấy mẫu từng đoạn MOV). */
export const PREVIEW = deepFreeze({
  SPACING: 0.002,             // m — khoảng cách mong muốn giữa hai mẫu trên một đoạn (cung R3 ~31 mm vẫn lệch < 0.1 mm)
  MIN_SAMPLES: 8,
  MAX_SAMPLES: 400,
  MAX_STATES: 4000,           // trần số trạng thái chương trình được duyệt (vượt ⇒ coi như chưa kiểm hết, chặn PLAY)
  MAX_SEGMENTS: 300,
  COLOR_OK: '#3ddc84',
  COLOR_BAD: '#ff4d4f',
  GHOST_COLOR: '#00c2d1',
  GHOST_OPACITY: 0.28,
});

/** Chạy khô trước khi thay job gốc trong chu trình bằng job người dùng. */
export const DEPLOY = deepFreeze({
  MIN_CYCLES: 20,             // số chu kỳ PLC tối thiểu phải đạt
  MAX_CYCLES: 80,             // chạy thêm tới mức này nếu chưa gặp đủ tình huống (R1: có NG; R4: đủ 4 ô)
  MIN_WORK: 5,                // R2 / R3: số lần làm việc tối thiểu
  STALL_S: 60,                // s mô phỏng không xong nổi một chu kỳ ⇒ coi là kẹt
  STEPS_PER_FRAME: 300,       // bước mô phỏng của ô chạy khô trong mỗi khung hình
});

export const NG_RATE = 0.15;

// ───────────────────────── 4.2 Mâm xoay & 4 trạm ─────────────────────────
export const TABLE = deepFreeze({
  cx: 0, cz: 0,             // tâm mâm = gốc XZ
  radius: 0.42,             // bán kính tấm mâm
  pitchRadius: 0.30,        // vòng tròn nest
  nestSize: 0.075,          // nest vuông
  nestDepth: 0.003,         // ô lõm: sàn nest = WORK_Y, mặt tấm mâm cao hơn 3 mm
  bezelOuter: 0.455,        // vành tĩnh bao quanh
  bezelInner: 0.425,
  stationsCount: 4,
  indexAngle: Math.PI / 2,  // mỗi lần index quay −90° (CW nhìn từ trên xuống)
});

const R = TABLE.pitchRadius;
/** Thứ tự trạm: Ô1 Tây → Ô2 Bắc → Ô3 Đông → Ô4 Nam (CW nhìn từ trên). */
export const STATIONS = deepFreeze([
  { id: 'S1', index: 0, robot: 'R1', name: 'Tây', x: -R, z: 0 },
  { id: 'S2', index: 1, robot: 'R2', name: 'Bắc', x: 0, z: -R },
  { id: 'S3', index: 2, robot: 'R3', name: 'Đông', x: R, z: 0 },
  { id: 'S4', index: 3, robot: 'R4', name: 'Nam', x: 0, z: R },
]);

// ───────────────────────── Bàn máy ─────────────────────────
export const DECK = deepFreeze({
  xMin: -1.30, xMax: 1.05, zMin: -0.95, zMax: 0.97,
  thickness: 0.05,
});

// ───────────────────────── 4.3 Băng tải & thiết bị phụ trợ ─────────────────────────
export const INFEED = deepFreeze({
  xMin: -1.95, xMax: -0.92, z: 0, width: 0.14,
  spawnX: -1.85,
  p1: { x: -1.00, z: 0 },            // điểm gắp R1 (tâm thân khi dừng)
  stopperX: -0.95,                   // tâm cữ chặn
  stopperThickness: 0.01,            // bề dày cữ chặn (dọc băng) ⇒ mặt tựa của cữ ở stopperX − thickness/2
  sensorX: -0.97,                   // tia quang DI_11 — bắt mép trước thân
  sensorZOffset: 0.09,
  camera: { lensX: -1.00, lensY: 1.25, lensZ: 0, postZ: 0.30 },
});

export const OUTFEED = deepFreeze({
  xMin: -0.05, xMax: 1.65, z: 1.10, width: 0.22,
  spawnX: 0.05,
  c4: { x: 0.40, z: 1.10 },          // vị trí xếp: tâm thùng
  exitX: 1.55,
});

export const FIXTURES = deepFreeze({
  bin: { x: -1.05, z: -0.40, size: 0.16, height: 0.10 },      // thùng phế phẩm
  lidMagazine: { x: 0.36, z: -0.70, size: 0.12 },             // vị trí gắp nắp LP
});

/** 4 ô trong thùng: offset so với C4 (m), thứ tự xếp k0→k3. */
export const CARTON_SLOT_OFFSETS = deepFreeze([
  [-0.035, -0.035],
  [+0.035, -0.035],
  [-0.035, +0.035],
  [+0.035, +0.035],
]);

// ───────────────────────── 4.7 Sản phẩm & cao độ gắp/đặt ─────────────────────────
export const PRODUCT = deepFreeze({
  body: { w: 0.060, d: 0.060, h: 0.030, wall: 0.004 },
  lid: { w: 0.060, d: 0.060, h: 0.006 },
  assembledH: 0.036,
  carton: { outer: 0.170, height: 0.050, inner: 0.150, floor: 0.004 },
});

/**
 * Thị giác máy tại P1 (Task 19–21). Camera trực giao nhìn thẳng xuống từ ống kính `INFEED.camera`;
 * ảnh: Bắc ở trên, Đông ở phải (u → +X_robot, v → −Y_robot). Mọi độ dài `_mm`, góc `_deg` (CCW nhìn từ trên).
 */
export const VISION = deepFreeze({
  RES: 256,                 // px — ảnh vuông RES × RES (WebGLRenderTarget)
  FOV: 0.20,                // m — cạnh vùng nhìn ⇒ 0.78125 mm/px; bao trọn băng rộng 0.14 và thân xoay 45°
  CAM_DROP: 0.02,           // m — đặt camera trực giao thấp hơn ống kính để không chụp phải thân camera
  NEAR: 0.01,               // m — mặt phẳng cắt gần
  FAR: 0.60,                // m — mặt phẳng cắt xa (qua mặt băng 0.43 m)
  RANDOM_POSE: false,       // true: thân sinh ra với tư thế ngẫu nhiên (Task 21 bật cùng bù góc cho R1)
  POSE: { DX_MM: 12, DZ_MM: 25, THETA_DEG: 45 },   // độ lệch tối đa so với tư thế danh định (±)
  STOPPER_CLEARANCE_MM: 1,  // góc thân đã xoay phải cách cữ chặn ≥ mức này
  EDGE_CLEARANCE_MM: 2,     // … và cách thanh dẫn bên của băng ≥ mức này
  CAL_TOL_MM: 0.5,          // sai số cho phép của hiệu chuẩn pixel → Base Frame
  TEXTURE_PX: 128,          // px — cạnh texture mặt trên (đáy lòng) của thân
  FLOOR_OK: '#8a94a0',      // màu đáy lòng thân OK
  FLOOR_SHADE: 8,           // ± mức sáng/tối tự nhiên của thân OK (0–255) — chênh nhẹ giữa các thân
  // Tem (nhãn) dán trên đáy lòng: hình chữ nhật KHÔNG đối xứng quay — dấu hiệu định hướng 360° (thân vuông có mô-men đối xứng).
  TEM: {
    w_mm: 30, h_mm: 12,     // kích thước tem
    y_mm: 12,               // tâm tem lệch về phía +y thân (hướng "trước" của thân)
    color: '#ffffff', ink: '#1a1f26',
    // Mực in: [x0, y0, rộng, cao] (mm) trong khung tem (gốc = tâm tem, +x dọc cạnh dài, +y lên). Khối đặc ở đầu −x
    // (mã vạch) phá đối xứng 180° của tem; cũng là mẫu cho bộ phân loại (Task 20).
    inkRects_mm: [[-13, -4, 5, 8], [-6, 1.5, 15, 1.6], [-6, -2, 11, 1.6]],
    tol_mm: 1.0, tolRot_deg: 1.5,   // dán lệch trong dung sai vẫn là OK
  },
  // Kế hoạch gắp / đặt của R1 theo kết quả ảnh (Task 21, CLAUDE.md §6.4.1).
  PICK: {
    J4_MARGIN_DEG: 15,      // giữ J4 dự đoán cách giới hạn ±200° ít nhất mức này khi chọn yaw gắp
    FOLD_DEG: 90,           // thân vuông đối xứng 90°: gắp ở θ − k·90° (k ∈ {0, ±1}) nếu θ làm J4 quá sát giới hạn
    MAX_TRIES: 3,           // không thấy thân trong ảnh: chụp lại tối đa số lần này rồi dọn thân + báo động nhẹ
    J4_TRACK_TOL_DEG: 30,   // J4 theo IK phải bám dự đoán liên tục (không nhảy sang nghiệm tương đương cách 360°) trong mức này
  },
  // Xử lý ảnh 2D (Task 20): trừ nền → blob → Image Moments → cắt ROI thẳng.
  CV: {
    FG_DELTA: 60,           // tiền cảnh = sáng hơn ảnh nền ≥ mức này (tổng 3 kênh, 0–765); bóng đổ (tối hơn nền) tự bị loại
    // … và đủ sáng tuyệt đối (tổng 3 kênh): vạch cuộn của băng tải khi băng đã chạy lệch pha so với ảnh nền có thể vượt
    // FG_DELTA nhưng đo được tối đa 206; thân yếu sáng nhất (đáy lục) ≈ 331. Đặt sát trên 206 để không bào mòn mép thân.
    FG_MIN_SUM: 230,
    MIN_BLOB_PX: 1500,     // blob thân nhỏ hơn thì coi là không có thân (thân thật ≈ 5900 px)
    WHITE_S_MAX: 0.12,      // tem trắng trong HSV: độ bão hoà ≤ …
    WHITE_V_MIN: 0.92,      // … và độ sáng ≥ … (vết xước sáng 0.89 bị loại)
    TEM_MIN_PX: 120,        // khối trắng nhỏ hơn thì coi là không thấy tem
    ROI_PX: 96,             // cạnh ảnh ROI cắt thẳng quanh thân (96 px ≈ 75 mm, thân 60 mm ≈ 77 px)
  },
  // Bộ phân loại lỗi (Task 20), làm việc trên ROI đã xoay thẳng (khung thân; tem danh định ở +y).
  CLASSIFY: {
    FLOOR_MARGIN_MM: 2.5,                          // bỏ dải sát thành lòng khi xét màu / vết xước
    TEM_PAD_MM: 2.5,                               // nới vùng tem khi loại khỏi vùng xét xước
    TEM_SHIFT_MM: 2.6, TEM_ROT_DEG: 4.0,           // tem lệch hơn mức này ⇒ NG_MISALIGN (OK tối đa 1.4 mm / 1.5°, NG tối thiểu 4.5 mm / 6°)
    COLOR_S_MIN: 0.28, COLOR_HUE_DEG: 25,          // màu đáy: bão hoà ≥ … và lệch tông ≥ … so với màu OK ⇒ NG_COLOR (OK có S ≈ 0.14)
    SCRATCH_DELTA_L: 45, SCRATCH_MIN_PX: 14,       // pixel lệch độ sáng ≥ … so với trung vị đáy; ≥ … pixel ⇒ NG_SCRATCH
    CLASSES: ['OK', 'NG_SCRATCH', 'NG_MISALIGN', 'NG_COLOR'],   // thứ tự đầu ra của mô hình ONNX
    ONNX_INPUT_PX: 64,                             // ONNX nhận ảnh cắt giữa ROI cạnh này, NCHW float32 [0, 1]
  },
  // Ba loại lỗi nhìn thấy được trên thân NG (chọn đều nhau):
  DEFECT: {
    KINDS: ['scratch', 'label', 'color'],
    // vết xước; `minVisible_mm`: tổng chiều dài nhìn thấy được (ngoài chỗ tem che) tối thiểu của thân NG kiểu xước
    SCRATCH: { count: [1, 3], width_mm: [1.4, 2.2], len_mm: [14, 36], minVisible_mm: 12, ink: '#1b1f25', glint: '#d6dce4' },
    LABEL: { shift_mm: [4.5, 8], rot_deg: [6, 15] },                                                          // tem dán lệch
    COLOR_FLOORS: ['#b9742c', '#4f9a62', '#8e4f9a'],                                                           // đáy sai màu
  },
});

/** Z_BF (mm) của TCP tại từng thao tác, đo từ mặt phẳng làm việc. */
export const TCP_Z_MM = deepFreeze({
  R1_PICK: 30, R1_PLACE: 30, BIN_DROP: 120,
  LID_PICK: 3, LID_PLACE: 33,
  LASER: 46,
  R4_PICK: 36, R4_PLACE: 40,
});

export const R3_CONTOUR_HALF = 0.022; // m — nửa cạnh hình vuông contour quanh tâm Ô3

/** Dung sai & thông số đầu công tác (CLAUDE.md §5.8, TASK Task 5–6). */
export const TOOLING = deepFreeze({
  pickTol: 0.002,        // m — TCP cách điểm hút/kẹp ≤ 2 mm mới giữ được vật
  snapRadius: 0.010,     // m — thả vật: snap vào Receptacle gần nhất trong bán kính 10 mm
  binDropMargin: 0.04,   // m — thả vào thùng phế từ trên: cho phép cao hơn đáy thùng tới (cao thùng + margin)
  settleTime: 0.10,      // s (mô phỏng) — vật vừa gắp trượt êm về đúng vị trí giữ, tránh nhảy hình
  fingerOpen: 0.070,     // m — khe hở 2 ngón kẹp khi mở
  fingerClosed: 0.060,   // m — khe hở khi kẹp nắp (= bề ngang nắp)
  fingerSpeed: 0.06,     // m/s — tốc độ đóng/mở ngón kẹp
  screwSpinRate: 40,     // rad/s — mũi vít quay khi OT#(2) bật
});

// ───────────────────────── 4.4 / 4.6 Robot ─────────────────────────
const R1_YAW_DEG = -Math.atan2(0.34, 0.66) / DEG; // = −27.258°: trục +X_BF hướng về tâm mâm

export const ROBOTS = deepFreeze({
  R1: {
    id: 'R1', name: 'Robot 1', type: 'SCARA', dof: 4, station: 'S1',
    base: { x: -0.66, z: -0.34 }, yawDeg: R1_YAW_DEG, baseRadius: 0.06,
    spec: { L1: 0.30, L2: 0.30, quillStroke: 0.15, armPlaneH: 0.22, toolLength: 0.07, reach: 0.60 },
    // J1,J2,J4 (độ) · J3 (m)
    limits: { min: [-150, -150, 0, -200], max: [150, 150, 0.15, 200] },
    maxSpeed: [360, 360, 0.5, 720],           // °/s, °/s, m/s, °/s
    zTravel_mm: 100, hApp_mm: 50,
    home_mm: { x: 200, y: 0, z: 100 },
    tool: 'Vacuum head',
    color: '#e6e8ec', accent: '#ff7a1a',
  },
  R2: {
    id: 'R2', name: 'Robot 2', type: 'MotoMINI', dof: 6, station: 'S2',
    base: { x: 0, z: -0.70 }, yawDeg: -90, baseRadius: 0.07,
    spec: { d1: 0.15, a2: 0.26, d4: 0.24, d6: 0.04, toolLength: 0.12, reach: 0.50 },
    limits: { min: [-170, -90, -120, -170, -120, -270], max: [170, 120, 120, 170, 120, 270] },
    maxSpeed: [300, 300, 300, 300, 300, 300],
    zTravel_mm: 150, hApp_mm: 50,
    home_mm: { x: 150, y: 0, z: 150 },
    tool: 'Gripper 2 ngón',
    color: '#1e6fd9', accent: '#ffffff',
  },
  R3: {
    id: 'R3', name: 'Robot 3', type: 'MotoMINI', dof: 6, station: 'S3',
    base: { x: 0.70, z: 0 }, yawDeg: 180, baseRadius: 0.07,
    spec: { d1: 0.15, a2: 0.26, d4: 0.24, d6: 0.04, toolLength: 0.12, reach: 0.50 },
    limits: { min: [-170, -90, -120, -170, -120, -270], max: [170, 120, 120, 170, 120, 270] },
    maxSpeed: [300, 300, 300, 300, 300, 300],
    zTravel_mm: 150, hApp_mm: 50,
    home_mm: { x: 150, y: 0, z: 150 },
    tool: 'Đầu vít / laser',
    color: '#1e6fd9', accent: '#ffffff',
  },
  R4: {
    id: 'R4', name: 'Robot 4', type: '6-DOF lớn', dof: 6, station: 'S4',
    base: { x: 0, z: 0.80 }, yawDeg: 90, baseRadius: 0.09,
    spec: { d1: 0.30, a2: 0.45, d4: 0.40, d6: 0.08, toolLength: 0.18, reach: 0.85 },
    limits: { min: [-170, -90, -130, -180, -125, -360], max: [170, 130, 130, 180, 125, 360] },
    maxSpeed: [200, 200, 200, 200, 200, 200],
    zTravel_mm: 200, hApp_mm: 50,
    home_mm: { x: 250, y: 0, z: 200 },
    tool: 'Giác hút',
    color: '#144a9c', accent: '#ffffff',
  },
});

export const ROBOT_IDS = Object.freeze(['R1', 'R2', 'R3', 'R4']);

/**
 * Yaw BF (rad) làm cho hướng tool trùng trục thế giới (yaw thế giới = 0) — khớp hướng thân/nắp/nest,
 * nên vật gắp lên không bị xoay. R1 (yaw −27.26°) → +27.26°; R2 (−90°) → +90°; R4 (+90°) → −90°.
 * R3 (180°) không gắp vật: lật 180° về 0 để J6 không bị IK quấn góc (±π) giữa các góc contour.
 */
export function alignedYaw(cfg) {
  const a = wrapAngle(-cfg.yawDeg * DEG);
  return Math.abs(a) > 0.75 * Math.PI ? a - Math.sign(a) * Math.PI : a;
}

/**
 * Thùng phế: vật bỏ đi nên xoay đầu hút tuỳ ý. Giữ yaw thế giới = 0 thì J4 SCARA tại thùng phế = 237° > giới hạn 200°
 * (không đi liên tục được); xoay thêm −170° đưa J4 về 67.7° và đi liên tục từ P1 (171°).
 */
export const BIN_YAW_OFFSET_DEG = -170;

// ───────────────────────── 4.9 Vùng làm việc an toàn của TCP ─────────────────────────
export const MIN_ZONE_GAP = 0.05;          // m — khe hở tối thiểu giữa 2 vùng
export const MIN_BASE_CLEARANCE = 0.05;    // m — đế robot cách mép mâm
export const HOME_MIN_RADIUS = 0.50;       // m — HOME phải nằm ngoài đĩa mâm
export const MAX_REACH_RATIO = 0.85;       // điểm làm việc ≤ 85 % tầm với

export const ZONES = deepFreeze([
  { id: 'Z1', robot: 'R1', xMin: -1.15, xMax: -0.18, zMin: -0.52, zMax: 0.12, yMin: WORK_Y, yMax: 1.30 },
  { id: 'Z2', robot: 'R2', xMin: -0.12, xMax: 0.50, zMin: -0.90, zMax: -0.20, yMin: WORK_Y, yMax: 1.30 },
  { id: 'Z3', robot: 'R3', xMin: 0.14, xMax: 0.60, zMin: -0.12, zMax: 0.12, yMin: WORK_Y, yMax: 1.30 },
  { id: 'Z4', robot: 'R4', xMin: -0.12, xMax: 0.60, zMin: 0.20, zMax: 1.30, yMin: WORK_Y, yMax: 1.30 },
]);

// ───────────────────────── Camera presets (CLAUDE.md §7) ─────────────────────────
export const CAMERA_PRESETS = deepFreeze([
  { id: 'overview', label: 'Overview', position: [0.9, 2.4, 3.2], target: [-0.1, 0.85, 0.15] },
  { id: 'robot1', label: 'Robot 1', position: [-1.4, 1.5, 0.9], target: [-0.7, 0.9, -0.1] },
  { id: 'robot2', label: 'Robot 2', position: [-0.8, 1.4, -1.3], target: [0.1, 0.9, -0.5] },
  { id: 'robot3', label: 'Robot 3', position: [1.7, 1.4, -0.7], target: [0.5, 0.9, 0.0] },
  { id: 'robot4', label: 'Robot 4', position: [1.4, 1.5, 1.9], target: [0.3, 0.9, 0.9] },
  // Lệch z +0.05 để tránh suy biến cực của OrbitControls; Bắc ở phía trên màn hình.
  { id: 'topdown', label: 'Top-Down', position: [-0.15, 3.4, 0.22], target: [-0.15, 0.0, 0.17] },
]);

// ───────────────────────── Bảng màu cảnh 3D ─────────────────────────
export const PALETTE = deepFreeze({
  background: '#0b0f14',
  floor: '#151b22',
  gridMajor: '#2a3744',
  gridMinor: '#1c2530',
  deck: '#3b4757',
  deckSkirt: '#1b222a',
  frame: '#3a4654',
  plate: '#566170',
  nestFloor: '#2a323d',
  bezel: '#232b35',
  nestTicks: ['#ffcc00', '#00c2d1', '#ff4fa3', '#ff7a1a'],
  zones: { Z1: '#ff7a1a', Z2: '#00c2d1', Z3: '#ff4fa3', Z4: '#3ddc84' },
  marker: '#3ddc84',
  markerHome: '#ffcc00',
  highlight: '#ffd400',     // khâu được tô sáng ở tab Nguyên lý
  body: '#c8ced6',
  lid: '#2a7fff',
  carton: '#b98b5e',
});

// ───────────────────────── Hàm dẫn xuất (dùng thay cho hard-code) ─────────────────────────

/** Điểm trạm (Three, m) — tâm nest tại mặt làm việc. */
export function stationPoint(id) {
  const s = STATIONS.find((st) => st.id === id);
  if (!s) throw new Error(`Trạm không tồn tại: ${id}`);
  return { x: s.x, y: WORK_Y, z: s.z };
}

/** Thông tin đế robot (Three): vị trí trên mặt làm việc + yaw. */
export function robotBase(id) {
  const r = ROBOTS[id];
  if (!r) throw new Error(`Robot không tồn tại: ${id}`);
  return { x: r.base.x, y: WORK_Y, z: r.base.z, yawDeg: r.yawDeg, yawRad: r.yawDeg * DEG, radius: r.baseRadius };
}

/** Vị trí tâm ô thùng k (0…3), y = sàn thùng (Three, m). */
export function cartonSlot(k) {
  const o = CARTON_SLOT_OFFSETS[k];
  if (!o) throw new Error(`Ô thùng không tồn tại: ${k}`);
  return { x: OUTFEED.c4.x + o[0], y: WORK_Y + PRODUCT.carton.floor, z: OUTFEED.c4.z + o[1] };
}

/** Vùng AABB của robot. */
export function zoneOf(robotId) {
  return ZONES.find((z) => z.robot === robotId);
}

function resolveRobot(robotOrId) {
  return typeof robotOrId === 'string' ? ROBOTS[robotOrId] : robotOrId;
}

/**
 * Điểm trong Base Frame (mm) → Three (m).
 * Z_BF = chiều cao so với mặt làm việc.
 */
export function bfToWorld(robotOrId, x_mm, y_mm, z_mm = 0) {
  const r = resolveRobot(robotOrId);
  const baseR = tToRxyz(r.base.x, WORK_Y, r.base.z); // đế trong Robot World (mm)
  const w = bfToRobotWorld(baseR.x_mm, baseR.y_mm, r.yawDeg, x_mm, y_mm);
  return rToTxyz(w.X_mm, w.Y_mm, baseR.z_mm + z_mm);
}

/** Điểm Three (m) → Base Frame (mm): {x_mm,y_mm,z_mm}. */
export function worldToBf(robotOrId, x, y, z) {
  const r = resolveRobot(robotOrId);
  const baseR = tToRxyz(r.base.x, WORK_Y, r.base.z);
  const p = tToRxyz(x, y, z);
  const bf = robotWorldToBf(baseR.x_mm, baseR.y_mm, r.yawDeg, p.x_mm, p.y_mm);
  return { x_mm: bf.x_mm, y_mm: bf.y_mm, z_mm: p.z_mm - baseR.z_mm };
}

/** Điểm HOME của robot (Three, m): TCP ở mặt phẳng làm việc + Z_BF. */
export function homePoint(robotOrId) {
  const r = resolveRobot(robotOrId);
  return bfToWorld(r, r.home_mm.x, r.home_mm.y, r.home_mm.z);
}

/**
 * Các điểm làm việc của robot (Three xz, m) kèm Z_BF (mm) của TCP.
 * Thứ tự và tên theo CLAUDE.md §4.5.
 * @returns {{id:string,x:number,z:number,zBF_mm:number}[]}
 */
export function workPoints(robotId) {
  const st = (id) => stationPoint(id);
  switch (robotId) {
    case 'R1':
      return [
        { id: 'P1', x: INFEED.p1.x, z: INFEED.p1.z, zBF_mm: TCP_Z_MM.R1_PICK },
        { id: 'S1', x: st('S1').x, z: st('S1').z, zBF_mm: TCP_Z_MM.R1_PLACE },
        { id: 'BIN', x: FIXTURES.bin.x, z: FIXTURES.bin.z, zBF_mm: TCP_Z_MM.BIN_DROP },
      ];
    case 'R2':
      return [
        { id: 'LP', x: FIXTURES.lidMagazine.x, z: FIXTURES.lidMagazine.z, zBF_mm: TCP_Z_MM.LID_PICK },
        { id: 'S2', x: st('S2').x, z: st('S2').z, zBF_mm: TCP_Z_MM.LID_PLACE },
      ];
    case 'R3': {
      const c = st('S3');
      const h = R3_CONTOUR_HALF;
      return [
        { id: 'S3', x: c.x, z: c.z, zBF_mm: TCP_Z_MM.LASER },
        // Thứ tự góc (BF): (422,−22) → (378,−22) → (378,+22) → (422,+22)
        { id: 'C1', x: c.x - h, z: c.z - h, zBF_mm: TCP_Z_MM.LASER },
        { id: 'C2', x: c.x + h, z: c.z - h, zBF_mm: TCP_Z_MM.LASER },
        { id: 'C3', x: c.x + h, z: c.z + h, zBF_mm: TCP_Z_MM.LASER },
        { id: 'C4c', x: c.x - h, z: c.z + h, zBF_mm: TCP_Z_MM.LASER },
      ];
    }
    case 'R4':
      return [
        { id: 'S4', x: st('S4').x, z: st('S4').z, zBF_mm: TCP_Z_MM.R4_PICK },
        { id: 'C4', x: OUTFEED.c4.x, z: OUTFEED.c4.z, zBF_mm: TCP_Z_MM.R4_PLACE },
        ...[0, 1, 2, 3].map((k) => ({
          id: `K${k}`, x: cartonSlot(k).x, z: cartonSlot(k).z, zBF_mm: TCP_Z_MM.R4_PLACE,
        })),
      ];
    default:
      throw new Error(`Robot không tồn tại: ${robotId}`);
  }
}

/** Z_BF (mm) lớn nhất mà TCP của SCARA với tới (J3 = 0). */
function scaraMaxTcpZ_mm(robot) {
  return (robot.spec.armPlaneH - robot.spec.toolLength) / MM;
}

/** Cao độ tiếp cận (Z_BF, mm) phía trên điểm gắp/đặt; SCARA bị chặn bởi hành trình quill. */
export function approachZ_mm(robot, zBF_mm) {
  const raw = zBF_mm + robot.hApp_mm;
  return robot.dof === 4 ? Math.min(raw, scaraMaxTcpZ_mm(robot)) : raw;
}

/** Cao độ lướt (Z_BF, mm) khi di chuyển ngang qua điểm này. */
export function travelZ_mm(robot, zBF_mm) {
  if (robot.dof === 4) return Math.min(Math.max(robot.zTravel_mm, zBF_mm), scaraMaxTcpZ_mm(robot));
  return Math.max(robot.zTravel_mm, zBF_mm + robot.hApp_mm);
}

/**
 * Báo cáo tầm với & IK cho mọi điểm làm việc (3 cao độ: pick / approach / travel) và HOME.
 * ratio = r / tầm với ngang tối đa (r = khoảng cách ngang từ trục J1 tới TCP).
 * @param {object} [robots]
 * @returns {{robot:string,point:string,variant:string,x_mm:number,y_mm:number,z_mm:number,
 *   r_mm:number,reach_mm:number,ratio:number,ok:boolean,error:string|null}[]}
 */
export function reachReport(robots = ROBOTS) {
  const rows = [];
  for (const id of Object.keys(robots)) {
    const robot = robots[id];
    const kin = getKin(robot);
    const ik = { ok: false, error: null, q: new Array(robot.dof).fill(0) };
    const push = (point, variant, x_mm, y_mm, z_mm) => {
      const t = { x: x_mm * MM, y: y_mm * MM, z: z_mm * MM, yaw: 0 };
      const res = kin.ik(t, ik);
      const r = Math.hypot(x_mm, y_mm);
      rows.push({
        robot: id, point, variant, x_mm, y_mm, z_mm,
        r_mm: r, reach_mm: kin.reach / MM, ratio: r / (kin.reach / MM),
        ok: res.ok, error: res.error,
      });
    };
    for (const p of workPoints(id)) {
      const y = WORK_Y + p.zBF_mm * MM;
      const bf = worldToBf(robot, p.x, y, p.z);
      push(p.id, 'pick', bf.x_mm, bf.y_mm, p.zBF_mm);
      push(p.id, 'approach', bf.x_mm, bf.y_mm, approachZ_mm(robot, p.zBF_mm));
      push(p.id, 'travel', bf.x_mm, bf.y_mm, travelZ_mm(robot, p.zBF_mm));
    }
    push('HOME', 'home', robot.home_mm.x, robot.home_mm.y, robot.home_mm.z);
  }
  return rows;
}

// ───────────────────────── Kiểm tra bố cục ─────────────────────────

const INFEED_RECT = Object.freeze({
  xMin: INFEED.xMin, xMax: INFEED.xMax,
  zMin: INFEED.z - INFEED.width / 2, zMax: INFEED.z + INFEED.width / 2,
});
const OUTFEED_RECT = Object.freeze({
  xMin: OUTFEED.xMin, xMax: OUTFEED.xMax,
  zMin: OUTFEED.z - OUTFEED.width / 2, zMax: OUTFEED.z + OUTFEED.width / 2,
});

/** Chuẩn hóa hiệu hai góc (độ) về [−180, 180]. */
function yawDiffDeg(a, b) {
  let d = (a - b) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return Math.abs(d);
}

/**
 * Kiểm tra hình học bố cục (Task 2). Không ném lỗi — trả về danh sách vi phạm (rỗng = hợp lệ).
 * Phần tầm với / IK được bổ sung ở Task 4.
 * @param {{zones?:object[], robots?:object}} [over] ghi đè cấu hình (dùng cho test phủ định)
 * @returns {string[]}
 */
export function checkLayout({ zones = ZONES, robots = ROBOTS } = {}) {
  const errors = [];
  const err = (m) => errors.push(m);
  const ids = Object.keys(robots);

  // 1) Các vùng AABB đôi một rời nhau với khe hở ≥ MIN_ZONE_GAP.
  for (let i = 0; i < zones.length; i++) {
    for (let j = i + 1; j < zones.length; j++) {
      const gap = aabbGap(zones[i], zones[j]);
      if (gap < MIN_ZONE_GAP) {
        err(`Vùng ${zones[i].id} và ${zones[j].id} khe hở ${gap.toFixed(3)} m < ${MIN_ZONE_GAP} m`);
      }
    }
  }

  // 2) Mỗi robot có đúng một vùng.
  for (const id of ids) {
    const n = zones.filter((z) => z.robot === id).length;
    if (n !== 1) err(`Robot ${id} có ${n} vùng (cần đúng 1)`);
  }

  // 3) Trạm nằm đúng vòng R và trong tấm mâm; nest không tràn mép.
  for (const s of STATIONS) {
    const d = Math.hypot(s.x - TABLE.cx, s.z - TABLE.cz);
    if (Math.abs(d - TABLE.pitchRadius) > 1e-9) err(`Trạm ${s.id} lệch vòng nest: r=${d}`);
    if (d + TABLE.nestSize * Math.SQRT1_2 > TABLE.radius) err(`Nest ${s.id} tràn mép mâm`);
  }

  for (const id of ids) {
    const r = robots[id];
    const b = r.base;

    // 4) Đế không chạm mâm: khoảng cách tâm ≥ R_mâm + R_đế + khe hở.
    const dTable = Math.hypot(b.x - TABLE.cx, b.z - TABLE.cz);
    const need = TABLE.radius + r.baseRadius + MIN_BASE_CLEARANCE;
    if (dTable < need) err(`Đế ${id} cách tâm mâm ${dTable.toFixed(3)} m < ${need.toFixed(3)} m`);

    // 5) Trục +X_BF hướng về tâm mâm.
    // Hướng từ đế tới tâm trong hệ Robot World: (−X, −Y) với X = b.x, Y = −b.z ⇒ atan2(b.z, −b.x).
    const faceDeg = Math.atan2(b.z - TABLE.cz, TABLE.cx - b.x) / DEG;
    if (yawDiffDeg(r.yawDeg, faceDeg) > 1e-6) {
      err(`Yaw ${id} = ${r.yawDeg.toFixed(3)}° không hướng về tâm mâm (${faceDeg.toFixed(3)}°)`);
    }

    // 6) Đế không chạm băng tải.
    for (const [name, rect] of [['băng tải vào', INFEED_RECT], ['băng tải ra', OUTFEED_RECT]]) {
      const dd = pointRectDistance(b.x, b.z, rect);
      if (dd < r.baseRadius + MIN_BASE_CLEARANCE) err(`Đế ${id} quá gần ${name} (${dd.toFixed(3)} m)`);
    }

    // 7) Đế không chạm nhau.
    for (const id2 of ids) {
      if (id2 <= id) continue;
      const o = robots[id2];
      const dd = Math.hypot(b.x - o.base.x, b.z - o.base.z);
      if (dd < r.baseRadius + o.baseRadius + MIN_BASE_CLEARANCE) err(`Đế ${id} và ${id2} quá gần (${dd.toFixed(3)} m)`);
    }

    const zone = zones.find((z) => z.robot === id);
    if (!zone) continue;

    // 8) HOME nằm trong vùng của robot và ngoài đĩa mâm (≥ 0.50 m từ tâm).
    const h = bfToWorld(r, r.home_mm.x, r.home_mm.y, r.home_mm.z);
    if (!pointInRect(h.x, h.z, zone)) err(`HOME ${id} (${h.x.toFixed(3)}, ${h.z.toFixed(3)}) nằm ngoài vùng ${zone.id}`);
    const hr = Math.hypot(h.x - TABLE.cx, h.z - TABLE.cz);
    if (hr < HOME_MIN_RADIUS) err(`HOME ${id} cách tâm mâm ${hr.toFixed(3)} m < ${HOME_MIN_RADIUS} m`);
    if (h.y < WORK_Y + r.zTravel_mm * MM - 1e-9) err(`HOME ${id} thấp hơn Z_travel`);

    // 9) Mọi điểm làm việc nằm trong vùng của robot.
    for (const p of workPoints(id)) {
      if (!pointInRect(p.x, p.z, zone)) err(`Điểm ${id}:${p.id} (${p.x.toFixed(3)}, ${p.z.toFixed(3)}) nằm ngoài vùng ${zone.id}`);
    }
  }

  // 10) Băng tải/thiết bị cách đĩa mâm.
  for (const [name, rect] of [['băng tải vào', INFEED_RECT], ['băng tải ra', OUTFEED_RECT]]) {
    const dd = pointRectDistance(TABLE.cx, TABLE.cz, rect);
    if (dd < TABLE.radius + MIN_BASE_CLEARANCE) err(`${name} quá gần mâm xoay (${dd.toFixed(3)} m)`);
  }

  // 11) Tầm với & IK (Task 4): spec nhất quán; mọi điểm giải được IK trong giới hạn khớp; r ≤ 85 % tầm.
  for (const id of ids) {
    const kin = getKin(robots[id]);
    if (Math.abs(kin.reach - robots[id].spec.reach) > 1e-9) {
      err(`Robot ${id}: spec.reach=${robots[id].spec.reach} ≠ tầm tính từ link=${kin.reach}`);
    }
  }
  for (const row of reachReport(robots)) {
    const tag = `${row.robot}:${row.point}/${row.variant}`;
    const at = `BF(${row.x_mm.toFixed(1)}, ${row.y_mm.toFixed(1)}, ${row.z_mm.toFixed(0)}) mm`;
    if (!row.ok) err(`IK ${tag} thất bại (${row.error}) tại ${at}`);
    if (row.ratio > MAX_REACH_RATIO + 1e-9) {
      err(`Vượt tầm với ${tag}: ${(row.ratio * 100).toFixed(1)} % > ${MAX_REACH_RATIO * 100} % tại ${at}`);
    }
  }

  return errors;
}

/** Ném LayoutError nếu bố cục vi phạm (gọi trong main.js trước khi dựng cảnh). */
export function validateLayout() {
  const errors = checkLayout();
  if (errors.length) throw new LayoutError(errors);
}
