// Job mẫu Bài 1 chạy trên TRẠM THẬT của dây chuyền: chỉ tham chiếu điểm nhà máy P001–P099 (chỉ đọc) và dùng
// công tắc ảo I4…I7 (IN#5…8) / đèn Q4…Q7 (OT#5…8). Không có số toạ độ nào ở đây. Cấp vật bằng sandbox.js.
//   R1: P010-012 = P1 (băng) · P020-022 = S1 · P030-032 = thùng phế
//   R2: P010-012 = LP (khay nắp) · P020-022 = S2
//   R4: P010-012 = S4 · P030 / P040 / P050 / P060 (+1, +2) = ô thùng k0…k3
import { BIN_CAPACITY, CARTON_SLOTS } from '../cellModel.js';

/** Khung job của pendant: NOP … END. */
const job = (...lines) => Object.freeze(['NOP', ...lines, 'END']);

/** Hạ xuống điểm 0x2, bật/tắt OT#(1), chờ, lùi thẳng đứng về 0x0 (mẫu tiếp cận CLAUDE.md §5.3). */
const approach = (base, on, wait) => [
  `MOVL P0${base}1 V=150.0`,
  `MOVL P0${base}2 V=150.0`,
  `DOUT OT#(1) ${on ? 'ON' : 'OFF'}`,
  `TIMER T=${wait}`,
  `MOVL P0${base}1 V=150.0`,
  `MOVL P0${base}0 V=150.0`,
];

const PICK_P1 = job(
  "'Gap than vo tai diem P1 tren bang tai",
  'MOVJ P001 VJ=25.00',
  'MOVL P010 V=300.0',
  ...approach(1, true, '0.30'),
);

const PLACE_S1 = job(
  "'Dat than len nest S1 roi ve HOME",
  'MOVL P020 V=300.0',
  ...approach(2, false, '0.20'),
  'MOVJ P001 VJ=40.00',
);

const MAIN_21 = job(
  "'Yeu cau 2.1: gap than tai P1, dat len nest S1",
  'CALL JOB:PICK-P1',
  'CALL JOB:PLACE-S1',
);

const MAIN_22A = job(
  "'Yeu cau 2.2a: moi lan bat I4 chuyen mot than tu P1 sang S1",
  'MOVJ P001 VJ=25.00',
  '*LOOP',
  'WAIT IN#(5)=ON',
  'CALL JOB:PICK-P1',
  'CALL JOB:PLACE-S1',
  'PULSE OT#(5) T=1.00',
  'WAIT IN#(5)=OFF',
  'JUMP *LOOP',
);

const MAIN_22B = job(
  "'Yeu cau 2.2b: I7 OFF -> nest S1 + Q4 ; I7 ON -> thung phe + Q5",
  "'I000 = so vat da vao thung phe ; day thung -> Q7 va PAUSE",
  'MOVJ P001 VJ=25.00',
  '*LOOP',
  'WAIT IN#(5)=ON',
  'CALL JOB:PICK-P1',
  'IF (IN#(8)=ON) THEN',
  'MOVL P030 V=300.0',
  ...approach(3, false, '0.20'),
  'MOVJ P001 VJ=40.00',
  'PULSE OT#(6) T=1.00',
  'INC I000',
  // ">" sức chứa − 1 thay cho "=": biến giữ nguyên qua lần chạy lại nên không được bỏ lỡ mốc đầy
  `IF (I000>${BIN_CAPACITY - 1}) THEN`,
  'DOUT OT#(8) ON',
  'PAUSE',
  "'Da don thung phe: tat Q7, dem lai tu 0",
  'DOUT OT#(8) OFF',
  'SET I000 0',
  'ENDIF',
  'ELSE',
  'CALL JOB:PLACE-S1',
  'PULSE OT#(5) T=1.00',
  'ENDIF',
  'WAIT IN#(5)=OFF',
  'JUMP *LOOP',
);

/** Ô thùng k dùng nhóm điểm P0(k+3)0…2. */
const toSlot = (k) => [
  `MOVJ P0${k + 3}0 VJ=40.00`,
  ...approach(k + 3, false, '0.20'),
  'JUMP *DEM',
];
const SLOTS = Array.from({ length: CARTON_SLOTS }, (_, k) => k);

const MAIN_22C = job(
  "'Yeu cau 2.2b (dem tang): xep thanh pham vao o k0..k3 theo I000",
  'MOVJ P001 VJ=25.00',
  '*LOOP',
  'MOVJ P010 VJ=40.00',
  ...approach(1, true, '0.30'),
  ...SLOTS.slice(1).map((k) => `JUMP *O${k} IF I000=${k}`),
  "'o k0",
  ...toSlot(0),
  ...SLOTS.slice(1).flatMap((k) => [`*O${k}`, ...toSlot(k)]),
  '*DEM',
  'INC I000',
  `JUMP *LOOP IF I000<${CARTON_SLOTS}`,
  "'Du mot thung: dem lai tu 0, bao Q6",
  'SET I000 0',
  'PULSE OT#(7) T=1.00',
  'MOVJ P001 VJ=40.00',
);

const MAIN_R2 = job(
  "'Yeu cau 2.2a tren R2: bat I4 -> kep nap o LP, dat len than o S2",
  'MOVJ P001 VJ=25.00',
  '*LOOP',
  'WAIT IN#(5)=ON',
  'MOVJ P010 VJ=40.00',
  ...approach(1, true, '0.30'),
  'MOVJ P020 VJ=40.00',
  ...approach(2, false, '0.30'),
  'MOVJ P001 VJ=40.00',
  'PULSE OT#(5) T=1.00',
  'WAIT IN#(5)=OFF',
  'JUMP *LOOP',
);

/** Job mẫu theo robot: tên → mảng dòng INFORM. Job được CALL nằm cùng robot. */
export const SAMPLE_JOBS = Object.freeze({
  R1: Object.freeze({
    'MAIN-21': MAIN_21, 'PICK-P1': PICK_P1, 'PLACE-S1': PLACE_S1, 'MAIN-22A': MAIN_22A, 'MAIN-22B': MAIN_22B,
  }),
  R2: Object.freeze({ 'MAIN-R2': MAIN_R2 }),
  R3: Object.freeze({}),
  R4: Object.freeze({ 'MAIN-22C': MAIN_22C }),
});
