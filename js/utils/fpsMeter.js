// Đo FPS bằng cửa sổ trượt 0.5 s.

export class FpsMeter {
  constructor(windowSec = 0.5) {
    this.windowSec = windowSec;
    this.fps = 0;
    this._frames = 0;
    this._elapsed = 0;
  }

  /** Gọi mỗi khung với dt thực (s). */
  tick(dtReal) {
    this._frames++;
    this._elapsed += dtReal;
    if (this._elapsed >= this.windowSec) {
      this.fps = this._frames / this._elapsed;
      this._frames = 0;
      this._elapsed = 0;
    }
  }
}
