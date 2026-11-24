// Tiện ích toán học thuần (không phụ thuộc Three.js / DOM).

export const TWO_PI = Math.PI * 2;
export const DEG = Math.PI / 180;   // độ → rad
export const MM = 0.001;            // 1 mm = 0.001 m

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Easing cosine: s(0)=0, s(1)=1, đạo hàm = 0 ở hai đầu (vận tốc đầu/cuối bằng 0). */
export function easeCosine(t) {
  const u = clamp(t, 0, 1);
  return 0.5 - 0.5 * Math.cos(Math.PI * u);
}

/** Chuẩn hóa góc về (−π, π]. */
export function wrapAngle(a) {
  let r = a % TWO_PI;
  if (r > Math.PI) r -= TWO_PI;
  else if (r <= -Math.PI) r += TWO_PI;
  return r;
}

/** Hiệu góc ngắn nhất giữa hai góc (rad), kết quả trong (−π, π]. */
export function angleDiff(a, b) {
  return wrapAngle(a - b);
}

/**
 * Khoảng cách giữa hai hộp AABB trong mặt phẳng XZ.
 * Âm (hoặc 0) nghĩa là giao/chạm nhau (giá trị = −độ xuyên nhỏ nhất).
 * Dương: khoảng cách Euclid giữa hai hộp (hoặc khe hở theo một trục nếu chỉ tách theo trục đó).
 * @param {{xMin:number,xMax:number,zMin:number,zMax:number}} a
 * @param {{xMin:number,xMax:number,zMin:number,zMax:number}} b
 */
export function aabbGap(a, b) {
  const gx = Math.max(a.xMin - b.xMax, b.xMin - a.xMax);
  const gz = Math.max(a.zMin - b.zMax, b.zMin - a.zMax);
  if (gx <= 0 && gz <= 0) return Math.max(gx, gz);
  return Math.hypot(Math.max(gx, 0), Math.max(gz, 0));
}

/** Khoảng cách từ tâm đường tròn (cx,cz) tới hình chữ nhật AABB (0 nếu tâm nằm trong). */
export function pointRectDistance(cx, cz, rect) {
  const dx = Math.max(rect.xMin - cx, 0, cx - rect.xMax);
  const dz = Math.max(rect.zMin - cz, 0, cz - rect.zMax);
  return Math.hypot(dx, dz);
}

/** Điểm (x,z) có nằm trong AABB XZ (kể cả biên, sai số eps) không. */
export function pointInRect(x, z, rect, eps = 1e-9) {
  return (
    x >= rect.xMin - eps && x <= rect.xMax + eps &&
    z >= rect.zMin - eps && z <= rect.zMax + eps
  );
}
