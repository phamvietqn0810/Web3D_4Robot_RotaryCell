// Bus sự kiện tối giản: tách Model (control) khỏi View (scene/ui).

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this._handlers = new Map();
  }

  /** Đăng ký handler; trả về hàm huỷ đăng ký. */
  on(type, fn) {
    let set = this._handlers.get(type);
    if (!set) {
      set = new Set();
      this._handlers.set(type, set);
    }
    set.add(fn);
    return () => this.off(type, fn);
  }

  off(type, fn) {
    const set = this._handlers.get(type);
    if (set) set.delete(fn);
  }

  emit(type, payload) {
    const set = this._handlers.get(type);
    if (!set) return;
    for (const fn of [...set]) fn(payload);
  }

  /** Số handler đang đăng ký (dùng để test rò rỉ listener). */
  count(type) {
    const set = this._handlers.get(type);
    return set ? set.size : 0;
  }
}

/** Bus dùng chung toàn ứng dụng. */
export const bus = new EventBus();
