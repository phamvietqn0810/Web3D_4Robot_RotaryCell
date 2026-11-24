// Bộ tích lũy thời gian bước cố định (fixed-timestep) cho vòng lặp mô phỏng.
// dt_sim = min(dt_real, MAX_FRAME_DT) · speed, chia thành các bước SIM_DT; tối đa MAX_STEPS bước/khung.
import { SIM_DT, SIM } from '../config.js';
import { clamp } from './math.js';

export class FixedStepper {
  constructor({
    dt = SIM_DT,
    maxSteps = SIM.MAX_STEPS,
    maxFrameDt = SIM.MAX_FRAME_DT,
    speed = SIM.SPEED_DEFAULT,
  } = {}) {
    this.dt = dt;
    this.maxSteps = maxSteps;
    this.maxFrameDt = maxFrameDt;
    this._speed = clamp(speed, SIM.SPEED_MIN, SIM.SPEED_MAX);
    this.acc = 0;        // thời gian mô phỏng chưa tiêu thụ (s)
    this.simTime = 0;    // tổng thời gian mô phỏng đã chạy (s)
    this.stepCount = 0;  // tổng số bước đã chạy
  }

  get speed() {
    return this._speed;
  }

  /** Đặt tốc độ mô phỏng, kẹp trong [SPEED_MIN, SPEED_MAX] và làm tròn theo SPEED_STEP. */
  set speed(v) {
    const snapped = Math.round(v / SIM.SPEED_STEP) * SIM.SPEED_STEP;
    this._speed = clamp(Number(snapped.toFixed(3)), SIM.SPEED_MIN, SIM.SPEED_MAX);
  }

  /**
   * Tiến thời gian một khung hình.
   * @param {number} dtReal thời gian thực của khung (s)
   * @param {(dt:number)=>void} stepFn gọi mỗi bước cố định
   * @returns {number} số bước đã chạy trong khung này
   */
  advance(dtReal, stepFn) {
    const dtFrame = Math.min(Math.max(dtReal, 0), this.maxFrameDt);
    this.acc += dtFrame * this._speed;
    let steps = 0;
    while (this.acc + 1e-12 >= this.dt && steps < this.maxSteps) {
      stepFn(this.dt);
      this.acc -= this.dt;
      this.simTime += this.dt;
      this.stepCount++;
      steps++;
    }
    // Quá tải: bỏ phần dư để không "xoáy chết" (spiral of death).
    if (steps === this.maxSteps && this.acc >= this.dt) this.acc = 0;
    return steps;
  }
}
