// Header (đồng hồ, chip PLC/UDP/chế độ), status bar (FPS, tốc độ, mâm, camera, cảnh báo gần nhất + lịch sử alarm)
// và overlay lỗi. Chỉ ghi DOM khi giá trị đổi; vòng lặp điều tiết ≤ 10 Hz.
import { ROBOT_IDS } from '../config.js';
import { setText, setOn, fmtSim } from './dom.js';

const ALARM_ROWS = 10;

export class Hud {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.$fps = $('st-fps');
    this.$speed = $('st-speed');
    this.$mode = $('st-mode');
    this.$table = $('st-table');
    this.$cam = $('st-cam');
    this.$alarm = $('st-alarm');
    this.$popup = $('alarm-popup');
    this.$clock = $('hd-clock');
    this.$plc = $('hd-plc');
    this.$udp = $('hd-udp');
    this.$auto = $('hd-mode');
    this.popupRows = [];
    for (let i = 0; i < ALARM_ROWS; i++) this.popupRows.push(this.$popup.appendChild(document.createElement('div')));
    this.$alarm.addEventListener('click', () => { this.$popup.hidden = !this.$popup.hidden; this._lastAlarmCount = -1; });
    this._lastAlarmCount = -1;
  }

  /**
   * @param {{fps:number, speed:number, tableText:string, camLabel:string, sim:import('../control/sim.js').Sim}} s
   */
  update({ fps, speed, tableText, camLabel, sim }) {
    const { plc, io, udp } = sim;
    setText(this.$fps, `FPS ${fps.toFixed(0)}`);
    setText(this.$speed, `Tốc độ ${speed.toFixed(1)}×`);
    setText(this.$mode, io.get('DI_04') ? 'AUTO' : 'MANUAL');
    setText(this.$table, tableText);
    setText(this.$cam, `Camera: ${camLabel}`);
    setText(this.$clock, new Date().toLocaleTimeString('vi-VN', { hour12: false }));

    setText(this.$plc, `PLC ${plc.state}`);
    setOn(this.$plc, 'good', plc.state === 'RUN' || plc.state === 'STOPPING');
    setOn(this.$plc, 'bad', plc.state === 'ESTOP');
    setOn(this.$plc, 'warn', plc.state === 'IDLE');
    const up = ROBOT_IDS.filter((id) => udp.links[id].state === 'CONNECTED').length;
    setText(this.$udp, up === ROBOT_IDS.length ? `UDP ${up}/${ROBOT_IDS.length}` : `UDP TIMEOUT ${up}/${ROBOT_IDS.length}`);
    setOn(this.$udp, 'good', up === ROBOT_IDS.length);
    setOn(this.$udp, 'bad', up !== ROBOT_IDS.length);
    const teaching = !plc.remote;
    setText(this.$auto, teaching ? `PENDANT ${sim.pendant.mode}`
      : (sim.demo.enabled ? 'AUTO DEMO' : (io.get('DI_04') ? 'AUTO' : 'MANUAL')));
    setOn(this.$auto, 'good', !teaching && sim.demo.enabled);
    setOn(this.$auto, 'warn', teaching);

    const al = plc.alarms;
    const last = al.length ? al[al.length - 1] : null;
    setText(this.$alarm, last ? `⚠ ${fmtSim(last.t)} ${last.msg}` : 'Không có cảnh báo');
    setOn(this.$alarm, 'has', !!last);
    setOn(this.$alarm, 'bad', !!plc.alarm);
    if (!this.$popup.hidden && this._lastAlarmCount !== al.length) {
      this._lastAlarmCount = al.length;
      for (let i = 0; i < ALARM_ROWS; i++) {
        const a = al[al.length - 1 - i];
        setText(this.popupRows[i], a ? `${fmtSim(a.t)}  ${a.msg}` : '');
      }
    }
  }
}

/** Hiện overlay lỗi đỏ trong trang (không chỉ console). */
export function showErrorOverlay(err) {
  const el = document.getElementById('error-overlay');
  if (!el) return;
  const msg = err && err.stack && !(err.errors) ? `${err.message}\n\n${err.stack}` : String((err && err.message) || err);
  const pre = el.querySelector('pre');
  if (pre) pre.textContent = pre.textContent ? `${pre.textContent}\n\n${msg}` : msg;
  el.hidden = false;
}
