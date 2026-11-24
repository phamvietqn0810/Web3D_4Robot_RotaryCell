// PRNG có seed (mulberry32) — mọi ngẫu nhiên trong mô phỏng phải đi qua đây để tái lập được.

export const DEFAULT_SEED = 42;

export class Rng {
  /** @param {number} seed số nguyên 32-bit */
  constructor(seed = DEFAULT_SEED) {
    this.seed = seed >>> 0;
    this._s = this.seed;
  }

  /** Số thực trong [0, 1). */
  next() {
    this._s = (this._s + 0x6d2b79f5) >>> 0;
    let t = this._s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** true với xác suất p (ví dụ p = 0.15 cho tỷ lệ NG). */
  chance(p) {
    return this.next() < p;
  }

  /** Số thực trong [lo, hi). */
  range(lo, hi) {
    return lo + (hi - lo) * this.next();
  }

  /** Đặt lại về trạng thái đầu của seed hiện tại (hoặc seed mới). */
  reset(seed = this.seed) {
    this.seed = seed >>> 0;
    this._s = this.seed;
  }
}

export function createRng(seed = DEFAULT_SEED) {
  return new Rng(seed);
}
