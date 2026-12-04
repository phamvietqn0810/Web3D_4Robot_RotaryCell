// Tư thế & "ngoại hình" của thân vỏ trên băng tải vào (Model thuần, không THREE/DOM).
//   pose = độ lệch của thân so với điểm P1 danh định do cữ chặn giữ: dx (dọc băng, +X), dz (ngang băng, trục z của Three),
//          theta (quay CCW nhìn từ trên). `p.x` giữ nguyên là vị trí danh định ⇒ cảm biến DI_11 / cữ chặn không đổi.
//   look = thứ camera "nhìn thấy" trên đáy lòng thân: màu đáy, tem (dấu định hướng), vết xước; `defect` là nguyên nhân NG.
// Mọi ngẫu nhiên đi qua PRNG có seed do CellModel truyền vào (CLAUDE.md §8.7).
import { VISION, INFEED, PRODUCT } from '../config.js';
import { DEG, MM } from '../utils/math.js';
import { tToRxyz } from '../utils/coords.js';

export const ZERO_POSE = Object.freeze({ dx_mm: 0, dz_mm: 0, theta_deg: 0 });
export const DEFECT_NONE = null;

const HALF_W_MM = (PRODUCT.body.w / 2) / MM;
const FLOOR_HALF_MM = (PRODUCT.body.w / 2 - PRODUCT.body.wall) / MM;   // nửa cạnh đáy lòng (26 mm)

/** Nửa bề rộng hình bao ngang trục của hình vuông cạnh `body.w` xoay `theta_deg` (mm). */
export function squareHalfExtent_mm(theta_deg) {
  const t = theta_deg * DEG;
  return HALF_W_MM * (Math.abs(Math.cos(t)) + Math.abs(Math.sin(t)));
}

const pick = (rng, list) => list[Math.min(list.length - 1, Math.floor(rng.next() * list.length))];
const lerpRange = (rng, [lo, hi]) => rng.range(lo, hi);

/**
 * Tư thế ngẫu nhiên đều trong ±DX, ±DZ, ±THETA; dx và dz bị co lại khi cần để góc thân không chạm cữ chặn / thanh dẫn.
 * @param {{range:(lo:number,hi:number)=>number}} rng
 * @returns {{dx_mm:number, dz_mm:number, theta_deg:number}}
 */
export function randomPose(rng) {
  const P = VISION.POSE;
  const theta = rng.range(-P.THETA_DEG, P.THETA_DEG);
  const he = squareHalfExtent_mm(theta);
  const stopperGap = (INFEED.stopperX - INFEED.stopperThickness / 2 - INFEED.p1.x) / MM;   // 45 mm: từ tâm danh định tới MẶT tựa của cữ
  const dxMax = Math.min(P.DX_MM, stopperGap - VISION.STOPPER_CLEARANCE_MM - he);
  const dzMax = Math.min(P.DZ_MM, INFEED.width / 2 / MM - VISION.EDGE_CLEARANCE_MM - he);
  return { dx_mm: rng.range(-P.DX_MM, dxMax), dz_mm: rng.range(-dzMax, dzMax), theta_deg: theta };
}

/** Làm sáng/tối màu `#rrggbb` đi `delta` (cộng đều vào ba kênh, kẹp 0–255). */
export function shadeHex(hex, delta) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s) => Math.max(0, Math.min(255, ((n >> s) & 255) + Math.round(delta)));
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

function randomScratches(rng) {
  const S = VISION.DEFECT.SCRATCH;
  const n = Math.max(1, Math.round(lerpRange(rng, S.count)));
  const keep = FLOOR_HALF_MM - 2;
  const out = [];
  for (let i = 0; i < n; i++) {
    const len = lerpRange(rng, S.len_mm);
    const a = rng.range(0, Math.PI);
    const cx = rng.range(-keep + len / 2 * Math.abs(Math.cos(a)), keep - len / 2 * Math.abs(Math.cos(a)));
    const cy = rng.range(-keep + len / 2 * Math.abs(Math.sin(a)), keep - len / 2 * Math.abs(Math.sin(a)));
    out.push({
      x0: cx - Math.cos(a) * len / 2, y0: cy - Math.sin(a) * len / 2,
      x1: cx + Math.cos(a) * len / 2, y1: cy + Math.sin(a) * len / 2,
      w_mm: lerpRange(rng, S.width_mm), bright: rng.chance(0.5),
    });
  }
  return out;
}

/** Tổng chiều dài (mm) của các nét xước nằm NGOÀI chỗ tem dán danh định (nới 1 mm mỗi phía) — lấy mẫu dọc nét. */
export function visibleScratch_mm(scratches) {
  const T = VISION.TEM;
  let total = 0;
  for (const s of scratches) {
    const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
    const n = Math.max(2, Math.ceil(len / 0.5));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = s.x0 + (s.x1 - s.x0) * t;
      const y = s.y0 + (s.y1 - s.y0) * t;
      const under = Math.abs(x) <= T.w_mm / 2 + 1 && Math.abs(y - T.y_mm) <= T.h_mm / 2 + 1;
      if (!under) total += len / n;
    }
  }
  return total;
}

/**
 * "Ngoại hình" mặt trên của một thân. OK: tem trong dung sai, đáy sáng tối nhẹ. NG: đúng một lỗi trong KINDS.
 * Toạ độ trong khung thân (mm): +x = Đông, +y = Bắc khi theta = 0; gốc = tâm thân.
 * @param {{next:()=>number, range:(lo:number,hi:number)=>number}} rng
 * @param {boolean} isNG
 */
export function randomLook(rng, isNG) {
  const T = VISION.TEM;
  const D = VISION.DEFECT;
  const look = {
    defect: DEFECT_NONE,
    floor: shadeHex(VISION.FLOOR_OK, rng.range(-VISION.FLOOR_SHADE, VISION.FLOOR_SHADE)),
    tem: { dx_mm: rng.range(-T.tol_mm, T.tol_mm), dy_mm: rng.range(-T.tol_mm, T.tol_mm), rot_deg: rng.range(-T.tolRot_deg, T.tolRot_deg) },
    scratches: [],
  };
  if (!isNG) return look;

  look.defect = pick(rng, D.KINDS);
  if (look.defect === 'scratch') {
    // Tem dán đè lên vết xước nên một vết nằm gọn dưới tem thì không ai thấy: bốc lại cho tới khi phần nhìn thấy đủ dài.
    for (let tries = 0; tries < 50; tries++) {
      look.scratches = randomScratches(rng);
      if (visibleScratch_mm(look.scratches) >= D.SCRATCH.minVisible_mm) break;
    }
  } else if (look.defect === 'label') {
    // Tem trượt về một trong 5 hướng còn chỗ trong lòng thân, rồi xoay thêm: vượt hẳn dung sai của hàng OK.
    const dirs = [[1, 0], [-1, 0], [0, -1], [0.7071, -0.7071], [-0.7071, -0.7071]];
    const [ux, uy] = pick(rng, dirs);
    const m = lerpRange(rng, D.LABEL.shift_mm);
    const r = lerpRange(rng, D.LABEL.rot_deg) * (rng.chance(0.5) ? 1 : -1);
    look.tem = { dx_mm: ux * m, dy_mm: uy * m, rot_deg: r };
  } else {
    look.floor = pick(rng, D.COLOR_FLOORS);
  }
  return look;
}

/**
 * Vị trí & hướng của thân đang nằm trên băng (có tính tư thế): Three (m) và yaw (rad, CCW nhìn từ trên = `rotation.y`).
 * @param {{x:number, pose?:{dx_mm:number,dz_mm:number,theta_deg:number}}} p
 */
export function beltPose(p, out = {}) {
  const q = p.pose || ZERO_POSE;
  out.x = p.x + q.dx_mm * MM;
  out.z = INFEED.z + q.dz_mm * MM;
  out.yaw = q.theta_deg * DEG;
  return out;
}

/**
 * Sự thật nền (ground truth) của thân trên băng, trong Robot World (mm, độ): tâm thân và tâm/hướng tem.
 * Dùng để kiểm hiệu chuẩn và (Task 20) chấm độ chính xác của bộ xử lý ảnh.
 * @returns {{X_mm:number, Y_mm:number, theta_deg:number, tem:{X_mm:number, Y_mm:number, theta_deg:number}}}
 */
export function groundTruthMm(p) {
  const b = beltPose(p);
  const { x_mm: X, y_mm: Y } = tToRxyz(b.x, 0, b.z);   // chỉ coords.js được đổi hệ trục
  const th = (p.pose ? p.pose.theta_deg : 0);
  const c = Math.cos(th * DEG);
  const s = Math.sin(th * DEG);
  const lk = p.look.tem;
  const lx = lk.dx_mm;
  const ly = VISION.TEM.y_mm + lk.dy_mm;
  return {
    X_mm: X, Y_mm: Y, theta_deg: th,
    tem: { X_mm: X + c * lx - s * ly, Y_mm: Y + s * lx + c * ly, theta_deg: th + lk.rot_deg },
  };
}
