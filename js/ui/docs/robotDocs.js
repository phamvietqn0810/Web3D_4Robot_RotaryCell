// Nội dung "Nguyên lý" của từng robot (chữ). Số liệu kỹ thuật KHÔNG chép tay ở đây: nếu cần thì nội suy từ config.js.
// Thứ tự `joints` trùng J1…Jn của kinematics/mesh.
import { TOOLING, TIMING, R3_CONTOUR_HALF } from '../../config.js';
import { MM } from '../../utils/math.js';

const mm = (m) => `${+(m / MM).toFixed(1)} mm`;

const JOINTS_6DOF = Object.freeze([
  { yaskawa: 'S', motion: 'Xoay thân quanh trục đứng +Z (nhìn từ trên: ngược chiều kim đồng hồ là dương).' },
  { yaskawa: 'L', motion: 'Vai: J2 > 0 nghiêng cánh tay trên về phía trước (+X_BF).' },
  { yaskawa: 'U', motion: 'Khuỷu: J3 > 0 cúi cẳng tay xuống. Góc cúi so với phương ngang ψ = J2 + J3.' },
  { yaskawa: 'R', motion: 'Cuộn cẳng tay quanh trục dọc. Tool hướng xuống ⇒ giữ bằng 0.' },
  { yaskawa: 'B', motion: 'Gập cổ tay: J5 > 0 cúi mặt bích xuống. Tool hướng xuống ⇒ J5 = 90° − J2 − J3.' },
  { yaskawa: 'T', motion: 'Xoay mặt bích quanh trục tool: đổi hướng vật (yaw = J1 − J6).' },
]);

const io = (sig, desc) => ({ sig, desc });
const COMMON_IO = (n) => [
  io('IN#(1)', `Cho phép chạy chu trình (PLC DO_1${n})`),
  io('IN#(2)', 'Có việc: trạm của robot đang có vật (cờ WORK)'),
];
const DONE = io('OT#(3)', 'DONE — báo xong trạm về PLC (DI_12 = AND của cả 4)');

export const ROBOT_DOCS = Object.freeze({
  R1: {
    role: 'Trạm Ô1 — gắp thân vỏ từ băng tải vào: sản phẩm OK đặt lên nest Ô1, sản phẩm NG thả vào thùng phế phẩm.',
    principle: [
      'SCARA (Selective Compliance Assembly Robot Arm): J1 và J2 xoay quanh trục đứng nên tay di chuyển trong mặt phẳng ngang, cứng theo phương đứng và mềm theo phương ngang — hợp cho gắp/đặt và lắp ráp nhanh.',
      'J3 là trục tịnh tiến (quill) hạ đầu hút xuống; J4 xoay đầu hút để vật đúng hướng. Mặt phẳng tay luôn song song mặt bàn.',
    ],
    tool: 'Đầu hút chân không',
    toolPrinciple: [
      'Bơm chân không tạo áp suất thấp trong cốc hút; chênh lệch áp suất với khí quyển ép vật vào đệm cao su.',
      `Trong mô phỏng: DOUT OT#(1) ON chỉ giữ được vật khi TCP cách điểm hút ≤ ${mm(TOOLING.pickTol)}; thả ra thì vật được chốt vào vị trí nhận gần nhất trong bán kính ${mm(TOOLING.snapRadius)}.`,
      `Sau khi bật hút, job chờ bằng TIMER (thời gian tạo chân không mẫu ${TIMING.T_VACUUM} s).`,
    ],
    io: [...COMMON_IO(0), io('IN#(3)', 'Kết quả camera: ON = sản phẩm NG'), io('OT#(1)', 'Bật/tắt hút chân không'), DONE],
    steps: [
      'Chờ IN#(1) = ON; nếu IN#(2) = OFF (trạm trống) thì bỏ qua việc, báo DONE ngay.',
      'Tới điểm P1 trên băng: trên cao → tiếp cận thẳng đứng → điểm hút → OT#(1) ON → nâng thẳng lên.',
      'Rẽ nhánh theo IN#(3): OK → đặt lên nest Ô1; NG → thả vào thùng phế phẩm (không bao giờ lên mâm).',
      'Về HOME (P001) → OT#(3) ON → chờ PLC hạ IN#(1) → OT#(3) OFF → lặp.',
    ],
    joints: [
      { yaskawa: null, motion: 'Xoay khâu 1 quanh trục đứng +Z.' },
      { yaskawa: null, motion: 'Xoay khâu 2 quanh trục đứng +Z tại khuỷu (cấu hình cố định J1 = θ + α).' },
      { yaskawa: null, motion: 'Quill tịnh tiến xuống (hành trình, đơn vị mm); z TCP = H − Lt − J3.' },
      { yaskawa: null, motion: 'Xoay đầu hút quanh +Z: yaw tool = J1 + J2 + J4.' },
    ],
  },
  R2: {
    role: 'Trạm Ô2 — kẹp nắp từ khay cấp nắp LP và đặt lên thân vỏ đang nằm trong nest Ô2.',
    principle: [
      'Robot 6 bậc tự do kiểu cánh tay người: 3 trục đầu (J1–J3) định vị cổ tay trong không gian, 3 trục cuối (J4–J6) định hướng tool.',
      'Trong ô này tool luôn hướng xuống nên chỉ còn 4 bậc tự do dùng đến: vị trí X, Y, Z và góc xoay Rz.',
    ],
    tool: 'Kẹp song song 2 ngón',
    toolPrinciple: [
      'Hai ngón tịnh tiến đối xứng (khí nén hoặc motor) ép vào hai mép đối diện của nắp.',
      `Trong mô phỏng: ngón mở ${mm(TOOLING.fingerOpen)}, kẹp còn ${mm(TOOLING.fingerClosed)} ở giữa độ dày nắp; vật chỉ được giữ chắc khi ngón đã khép xong, và TCP cách điểm kẹp ≤ ${mm(TOOLING.pickTol)}.`,
    ],
    io: [...COMMON_IO(1), io('OT#(1)', 'Đóng (ON) / mở (OFF) kẹp'), DONE],
    steps: [
      'Chờ IN#(1) = ON; nếu không có thân ở Ô2 thì báo DONE ngay.',
      'MOVJ tới trên khay LP → MOVL xuống thẳng đứng → OT#(1) ON (kẹp nắp) → nâng lên.',
      'MOVJ tới trên Ô2 → MOVL hạ nắp đúng mặt trên thân → OT#(1) OFF → nâng lên.',
      'Về HOME → bắt tay DONE với PLC → lặp.',
    ],
    joints: JOINTS_6DOF,
  },
  R3: {
    role: 'Trạm Ô3 — vặn vít/khắc laser: chạy đường thẳng MOVL qua 4 góc quanh tâm thân đã đậy nắp.',
    principle: [
      'Cùng kết cấu 6 trục với R2, nhưng tool là dụng cụ công nghệ nên quỹ đạo quan trọng hơn điểm gắp.',
      `Contour là hình vuông cạnh ${mm(2 * R3_CONTOUR_HALF)} quanh tâm sản phẩm: bắt buộc MOVL (nội suy thẳng TCP, giải IK từng bước). MOVJ chỉ nội suy khớp nên đầu tool sẽ đi theo đường cong.`,
    ],
    tool: 'Đầu vít / laser',
    toolPrinciple: [
      'Mũi vít quay (hoặc nguồn laser) chỉ hoạt động khi OT#(2) bật, tắt trước khi rời mặt nắp.',
      `TCP đi cách mặt nắp một khoảng cố định; thời gian giữ mẫu ở mỗi góc khoảng ${TIMING.T_SCREW} s.`,
    ],
    io: [...COMMON_IO(2), io('OT#(2)', 'Bật vít/laser'), DONE],
    steps: [
      'Chờ IN#(1) = ON; chỉ làm khi Ô3 có đủ thân + nắp.',
      'Tới góc 1 → OT#(2) ON → MOVL lần lượt qua góc 2, 3, 4 (dừng ngắn bằng TIMER ở mỗi góc).',
      'OT#(2) OFF → nâng thẳng đứng → về HOME → bắt tay DONE → lặp.',
    ],
    joints: JOINTS_6DOF,
  },
  R4: {
    role: 'Trạm Ô4 — hút thành phẩm trên mâm và xếp 2×2 vào thùng carton tại vị trí C4.',
    principle: [
      'Robot 6 trục cỡ lớn: khâu dài hơn nên với tới cả Ô4 và thùng ở xa, tốc độ khớp thấp hơn robot nhỏ.',
      'Xoay J1 để chuyển vật từ mâm sang thùng; di chuyển ngang luôn ở cao độ lướt an toàn để vật không chạm thành thùng.',
    ],
    tool: 'Giác hút',
    toolPrinciple: [
      'Giác cao su xếp nếp + nguồn chân không: nếp gấp bù sai lệch độ cao và độ nghiêng nhỏ khi chạm mặt nắp.',
      `Hút bật tại điểm gắp (TCP cách ≤ ${mm(TOOLING.pickTol)}); khi nhả, vật được chốt vào đúng ô thùng.`,
    ],
    io: [...COMMON_IO(3), io('IN#(3)', 'Bit 0 chọn ô thùng'), io('IN#(4)', 'Bit 1 chọn ô thùng (k = bit0 + 2·bit1)'), io('OT#(1)', 'Bật/tắt giác hút'), DONE],
    steps: [
      'Chờ IN#(1) = ON; nếu Ô4 chưa có thành phẩm thì báo DONE ngay.',
      'Hút thành phẩm ở Ô4 → nâng lên cao độ lướt.',
      'Dùng JUMP theo IN#(3), IN#(4) để chọn ô k0…k3 → hạ thẳng đứng → OT#(1) OFF.',
      'Về HOME → bắt tay DONE → lặp. Đủ 4 sản phẩm thì PLC cho băng tải ra chạy và cấp thùng rỗng.',
    ],
    joints: JOINTS_6DOF,
  },
});
