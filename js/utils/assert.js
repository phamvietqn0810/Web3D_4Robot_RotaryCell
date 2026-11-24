// Kiểm tra bất biến và lỗi có cấu trúc.

export function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

/** Lỗi bố cục: mang theo danh sách mọi vi phạm để overlay hiển thị đầy đủ. */
export class LayoutError extends Error {
  /** @param {string[]} errors */
  constructor(errors) {
    super(`Bố cục không hợp lệ (${errors.length} lỗi):\n- ${errors.join('\n- ')}`);
    this.name = 'LayoutError';
    this.errors = errors;
  }
}
