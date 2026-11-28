// Enable Switch 3 nấc của Teach Pendant (Model thuần). Chỉ nấc giữa (LIGHT) mới cấp servo.
// Nguồn giữ nấc giữa: phím Shift ('key'), nút Enable trên màn hình ('mouse') hoặc khoá 🔒 Giữ Enable.
// "Bóp mạnh" (SQUEEZED) chốt cho tới khi THẢ HẾT mọi nguồn rồi giữ lại.
export const ENABLE = Object.freeze({ RELEASED: 'RELEASED', LIGHT: 'LIGHT', SQUEEZED: 'SQUEEZED' });

const TIME_EPS = 1e-9;

export class EnableSwitch {
  /** @param {{doubleMs:number, latchTimeout:number}} o ms thực cho bấm đúp · s mô phỏng tự nhả khoá */
  constructor({ doubleMs, latchTimeout }) {
    this.doubleMs = doubleMs;
    this.latchTimeout = latchTimeout;
    this.key = false;
    this.mouse = false;
    this.latched = false;
    this.idle = 0;                    // s mô phỏng không thao tác khi đang khoá
    this._squeezed = false;
    this._lastKeyDown = -Infinity;
  }

  get held() {
    return this.key || this.mouse || this.latched;
  }

  get position() {
    if (this._squeezed) return ENABLE.SQUEEZED;
    return this.held ? ENABLE.LIGHT : ENABLE.RELEASED;
  }

  /**
   * Nhấn Shift. Hai lần nhấn cách nhau ≤ doubleMs = bóp mạnh. Bỏ qua phím tự lặp.
   * @param {number} tMs mốc thời gian THỰC của sự kiện (UI truyền vào — thao tác tay, không phải logic mô phỏng)
   */
  keyDown(tMs) {
    if (this.key) return;
    const double = tMs - this._lastKeyDown <= this.doubleMs;
    this._lastKeyDown = tMs;
    this.key = true;
    if (double) this.squeeze();
  }

  keyUp() {
    this.key = false;
    this._checkReleased();
  }

  mouseDown() {
    this.mouse = true;
  }

  mouseUp() {
    this.mouse = false;
    this._checkReleased();
  }

  /** Bóp mạnh: nhả khoá và chốt cho tới khi thả hết. */
  squeeze() {
    this.latched = false;
    this._squeezed = true;
    this._checkReleased();
  }

  /** Bật/tắt khoá nấc giữa. @returns {boolean} false nếu đang chốt bóp mạnh */
  toggleLatch() {
    if (this.latched) {
      this.unlatch();
      return true;
    }
    if (this._squeezed) return false;
    this.latched = true;
    this.idle = 0;
    return true;
  }

  unlatch() {
    this.latched = false;
    this._checkReleased();
  }

  /** Thả toàn bộ (mất focus, đổi chế độ / robot, đóng cửa sổ). */
  releaseAll() {
    this.key = false;
    this.mouse = false;
    this.latched = false;
    this._squeezed = false;
    this._lastKeyDown = -Infinity;
  }

  /** Có thao tác: đặt lại đồng hồ tự nhả. */
  touch() {
    this.idle = 0;
  }

  /**
   * Tiến thời gian mô phỏng. @param {boolean} busy đang có thao tác giữ (phím trục…)
   * @returns {boolean} true nếu khoá vừa tự nhả vì quá hạn
   */
  tick(dt, busy) {
    if (!this.latched) return false;
    this.idle = busy ? 0 : this.idle + dt;
    if (this.idle < this.latchTimeout - TIME_EPS) return false;
    this.unlatch();
    return true;
  }

  _checkReleased() {
    if (!this.held) this._squeezed = false;
  }
}
