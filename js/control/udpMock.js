// Giả lập 4 máy chủ HSES (cổng 10040, IP 192.168.255.11…14) của YRC1000micro + máy khách thăm dò 10 Hz (CLAUDE.md §6.5).
// Trình duyệt không mở được UDP thật ⇒ gói đi qua hàng đợi nội bộ với độ trễ giả 5–20 ms (PRNG có seed).
// Model thuần (không DOM/Three); thời gian = thời gian MÔ PHỎNG (gọi update(dt) mỗi bước).
// PLC vẫn dùng I/O cứng (DO_1x → IN#, OT#(3) → DI_12); UDP chỉ để GIÁM SÁT và vài lệnh tay khi PLC đang IDLE.
import { ROBOT_IDS, UDP } from '../config.js';
import { Rng } from '../utils/rng.js';
import { DEG, MM } from '../utils/math.js';
import {
  CMD, SERVICE, STATUS_CODE, encodePacket, decodePacket, packI32, readI32, describePacket,
} from './udpProtocol.js';

const NAME_BYTES = 32;
const UM_PER_M = 1e6;
const RZ_UNIT = 1e4;            // 0.0001° / đơn vị
const TOOL_DOWN_RX = 180;       // ° — Rx quy ước của tool hướng xuống

/** Chuỗi lệnh thăm dò lặp lại cho mỗi robot (vị trí được hỏi nhiều nhất). */
const POLL_SEQ = Object.freeze([
  { cmd: CMD.POSITION, instance: 101, service: SERVICE.GET_ALL },
  { cmd: CMD.STATUS, instance: 1, attribute: 0, service: SERVICE.GET_ALL },
  { cmd: CMD.POSITION, instance: 101, service: SERVICE.GET_ALL },
  { cmd: CMD.JOB, instance: 1, service: SERVICE.GET_ALL },
  { cmd: CMD.POSITION, instance: 1, service: SERVICE.GET_ALL },
  { cmd: CMD.IO, instance: 1, service: SERVICE.GET_SINGLE },
  { cmd: CMD.POSITION, instance: 101, service: SERVICE.GET_ALL },
  { cmd: CMD.IO, instance: 2, service: SERVICE.GET_SINGLE },
]);

export class UdpMock {
  /**
   * @param {{yrcs:Object<string,import('./yrc.js').YRC>, plc:import('./plc.js').PLC, io:object,
   *   manual:import('./demo.js').ManualJobs, manualStatus:()=>{ok:boolean,reason?:string},
   *   onAlarm?:(msg:string)=>void}} deps
   */
  constructor({ yrcs, plc, io, manual, manualStatus, onAlarm = null }) {
    this.yrcs = yrcs;
    this.plc = plc;
    this.io = io;
    this.manual = manual;
    this.manualStatus = manualStatus;
    this.onAlarm = onAlarm;
    this.rng = new Rng(UDP.SEED);
    this.time = 0;
    this.log = [];                     // { seq, t, dir:'TX'|'RX', id, bytes, text }
    this.logSeq = 0;
    this._reqId = 0;
    this._queue = [];
    this._pollPeriod = 1 / UDP.POLL_HZ;
    this.links = {};
    ROBOT_IDS.forEach((id, k) => {
      this.links[id] = {
        id, ip: UDP.IPS[id], port: UDP.PORT, state: 'CONNECTED', lossSim: false,
        tx: 0, rx: 0, timeouts: 0, latencyMs: 0, lastRx: 0, seq: 0,
        nextPoll: (k * this._pollPeriod) / ROBOT_IDS.length,    // lệch pha để gói không dồn cục
        pos: { x_mm: 0, y_mm: 0, z_mm: 0, rz_deg: 0 }, pulse: [], status: { d1: 0, d2: 0 }, job: { name: '', line: 0 },
        io: { in: 0, out: 0 }, lastTx: null, lastRxBytes: null,
      };
    });
  }

  /** Bật/tắt giả lập mất liên kết cho một robot (máy chủ ngừng trả lời ⇒ TIMEOUT sau 0.5 s). */
  setLinkLoss(id, on) {
    this.links[id].lossSim = !!on;
  }

  /** Gửi một yêu cầu tới máy chủ của robot `id`; trả về request ID. */
  sendRequest(id, { cmd, instance = 0, attribute = 0, service = SERVICE.GET_ALL, payload = null }) {
    const link = this.links[id];
    const reqId = this._reqId = (this._reqId + 1) & 0xff;
    const bytes = encodePacket({ ack: 0, reqId, cmd, instance, attribute, service, payload });
    link.tx++;
    link.lastTx = bytes;
    this._record('TX', id, bytes);
    const lat = this.rng.range(UDP.LATENCY_MIN, UDP.LATENCY_MAX);
    this._queue.push({ at: this.time + lat / 2, kind: 'serve', id, bytes, lat });
    return reqId;
  }

  /** Tiện ích: SERVO ON/OFF qua giao thức (nút Servo của tab Jog). */
  setServo(id, on) {
    return this.sendRequest(id, { cmd: CMD.SERVO, instance: 2, attribute: 1, service: SERVICE.SET_SINGLE, payload: packI32([on ? 1 : 2]) });
  }

  /** Một bước mô phỏng. */
  update(dt) {
    this.time += dt;
    for (const id of ROBOT_IDS) {
      const link = this.links[id];
      link.nextPoll -= dt;
      if (link.nextPoll <= 0) {
        link.nextPoll += this._pollPeriod;
        this.sendRequest(id, POLL_SEQ[link.seq++ % POLL_SEQ.length]);
      }
      if (link.state === 'CONNECTED' && this.time - link.lastRx > UDP.TIMEOUT) {
        link.state = 'TIMEOUT';
        link.timeouts++;
        if (this.onAlarm) this.onAlarm(`UDP TIMEOUT ${id} ${link.ip}:${link.port}`);
      }
    }
    this._deliver();
  }

  _deliver() {
    const q = this._queue;
    for (let i = 0; i < q.length;) {
      const e = q[i];
      if (e.at > this.time) { i++; continue; }
      q.splice(i, 1);
      if (e.kind === 'serve') {
        if (this.links[e.id].lossSim) continue;                 // mất liên kết: không trả lời
        const ans = this._serve(e.id, e.bytes);
        if (ans) q.push({ at: this.time + e.lat / 2, kind: 'rx', id: e.id, bytes: ans, lat: e.lat });
      } else {
        this._receive(e);
      }
    }
  }

  _record(dir, id, bytes) {
    this.log.push({ seq: ++this.logSeq, t: this.time, dir, id, bytes, text: describePacket(bytes) });
    if (this.log.length > UDP.LOG_MAX) this.log.shift();
  }

  // ───────────── Phía máy khách: nhận trả lời ─────────────

  _receive({ id, bytes, lat }) {
    const link = this.links[id];
    const d = decodePacket(bytes);
    if (!d.valid || !d.ack) return;
    link.rx++;
    link.lastRx = this.time;
    link.latencyMs = lat * 1000;
    link.lastRxBytes = bytes;
    this._record('RX', id, bytes);
    if (link.state === 'TIMEOUT') {
      link.state = 'CONNECTED';
      if (this.onAlarm) this.onAlarm(`UDP khôi phục ${id} ${link.ip}`);
    }
    if (d.status !== STATUS_CODE.OK) return;
    const p = d.payload;
    if (d.cmd === CMD.POSITION && d.instance === 101) {
      link.pos = { x_mm: readI32(p, 5) / 1000, y_mm: readI32(p, 6) / 1000, z_mm: readI32(p, 7) / 1000, rz_deg: readI32(p, 10) / RZ_UNIT };
    } else if (d.cmd === CMD.POSITION && d.instance === 1) {
      link.pulse = Array.from({ length: 8 }, (_, i) => readI32(p, i));
    } else if (d.cmd === CMD.STATUS) {
      link.status = { d1: readI32(p, 0), d2: readI32(p, 1) };
    } else if (d.cmd === CMD.JOB) {
      link.job = { name: String.fromCharCode(...p.subarray(0, NAME_BYTES)).replace(/\0+$/, ''), line: readI32(p, NAME_BYTES / 4) };
    } else if (d.cmd === CMD.IO) {
      if (d.instance === 1) link.io.in = readI32(p, 0);
      else link.io.out = readI32(p, 0);
    }
  }

  // ───────────── Phía máy chủ (robot): xử lý yêu cầu ─────────────

  /** @returns {Uint8Array|null} gói trả lời (null nếu gói không phải YERC hợp lệ — máy chủ bỏ qua) */
  _serve(id, bytes) {
    const d = decodePacket(bytes);
    if (!d.valid || d.ack) return null;
    let r;
    try {
      r = this._execute(id, d);
    } catch {
      r = { status: STATUS_CODE.REJECTED };
    }
    return encodePacket({
      ack: 1, reqId: d.reqId, cmd: d.cmd, instance: d.instance, attribute: d.attribute, service: d.service,
      status: r.status, payload: r.payload || null,
    });
  }

  _execute(id, d) {
    const y = this.yrcs[id];
    const ok = (payload) => ({ status: STATUS_CODE.OK, payload });
    switch (d.cmd) {
      case CMD.STATUS: {
        const d1 = (this.plc.running ? 1 << 3 : 0) | (this.io.get('DI_04') ? 1 << 6 : 1 << 5) | (1 << 7);
        const d2 = (y.held ? 1 << 3 : 0) | (this.plc.alarm ? 1 << 4 : 0) | (y.fault ? 1 << 5 : 0) | (y.servoOn ? 1 << 6 : 0);
        if (d.instance === 1 && d.attribute === 0) return ok(packI32([d1, d2]));
        if (d.instance === 1) return ok(packI32([d1]));
        if (d.instance === 2) return ok(packI32([d2]));
        return { status: STATUS_CODE.BAD_INSTANCE };
      }
      case CMD.JOB: {
        if (d.instance !== 1) return { status: STATUS_CODE.BAD_INSTANCE };
        const p = new Uint8Array(NAME_BYTES + 12);
        const name = y.interp.currentJob || '';
        for (let i = 0; i < Math.min(name.length, NAME_BYTES); i++) p[i] = name.charCodeAt(i);
        p.set(packI32([Math.max(0, y.currentLine), Math.max(0, y.currentLine), 10000]), NAME_BYTES);
        return ok(p);
      }
      case CMD.POSITION: return this._position(y, d, ok);
      case CMD.IO: {
        if (d.instance !== 1 && d.instance !== 2) return { status: STATUS_CODE.BAD_INSTANCE };
        const arr = d.instance === 1 ? y.in : y.out;
        let bits = 0;
        for (let n = 1; n < arr.length; n++) if (arr[n]) bits |= 1 << (n - 1);
        return ok(packI32([bits]));
      }
      case CMD.SERVO: {
        const v = readI32(d.payload, 0);
        if (d.instance !== 2 || (v !== 1 && v !== 2)) return { status: STATUS_CODE.BAD_DATA };
        if ((v === 2 && this.plc.running) || !this.plc.remote) return { status: STATUS_CODE.NOT_ALLOWED };
        y.servoOn = v === 1;
        return ok(null);
      }
      case CMD.START_JOB:
        return y.servoOn && this.manual.run(id) ? ok(null) : { status: STATUS_CODE.NOT_ALLOWED };
      case CMD.MOVE_CART: return this._moveCart(id, y, d.payload, ok);
      case CMD.MOVE_PULSE: return this._movePulse(id, y, d.payload, ok);
      default: return { status: STATUS_CODE.BAD_CMD };
    }
  }

  _position(y, d, ok) {
    if (d.instance === 101) {
      const t = y.getTcp();
      // [kiểu = 16 (toạ độ gốc), dáng, tool, user frame, dáng mở rộng, X,Y,Z (µm), Rx,Ry,Rz (0.0001°), 2 trục phụ]
      return ok(packI32([16, 0, 0, 0, 0,
        Math.round(t.x * UM_PER_M), Math.round(t.y * UM_PER_M), Math.round(t.z * UM_PER_M),
        TOOL_DOWN_RX * RZ_UNIT, 0, Math.round((t.yaw / DEG) * RZ_UNIT), 0, 0]));
    }
    if (d.instance === 1) return ok(packI32(this._pulses(y)));
    return { status: STATUS_CODE.BAD_INSTANCE };
  }

  /** Khớp (rad / m) → 8 trục xung. */
  _pulses(y) {
    const out = new Array(8).fill(0);
    y.q.forEach((v, i) => {
      out[i] = Math.round(y.lim.kinds[i] === 'p' ? (v / MM) * UDP.PULSE_PER_MM : (v / DEG) * UDP.PULSE_PER_DEG);
    });
    return out;
  }

  _manualAllowed(y) {
    const m = this.manualStatus();
    return m.ok && y.servoOn && !y.in[1] ? null : { status: STATUS_CODE.NOT_ALLOWED };
  }

  /** Payload: [robot, station, kiểu (1 MOVJ / 2 MOVL), loại tốc độ (0 = 0.01 %, 1 = 0.1 mm/s), tốc độ, kiểu toạ độ, X,Y,Z µm, Rx,Ry,Rz 0.0001°]. */
  _moveCart(id, y, p, ok) {
    if (p.length < 12 * 4) return { status: STATUS_CODE.BAD_DATA };
    const denied = this._manualAllowed(y);
    if (denied) return denied;
    const linear = readI32(p, 2) === 2;
    const speed = readI32(p, 4);
    const pose = {
      x: readI32(p, 6) / UM_PER_M, y: readI32(p, 7) / UM_PER_M, z: readI32(p, 8) / UM_PER_M,
      yaw: (readI32(p, 11) / RZ_UNIT) * DEG,
    };
    let v = linear ? UDP.JOG_LINEAR_SPEED : UDP.JOG_SPEED_FRAC;
    if (speed > 0) v = linear ? (readI32(p, 3) === 1 ? speed * 0.1 * MM : v) : (readI32(p, 3) === 0 ? speed / 10000 : v);
    const r = y.moveTo(pose, linear ? 'MOVL' : 'MOVJ', v);
    return r.ok ? ok(null) : { status: STATUS_CODE.REJECTED };
  }

  /** Payload: [robot, station, loại tốc độ, tốc độ (0.01 %), 8 trục xung]. */
  _movePulse(id, y, p, ok) {
    if (p.length < 12 * 4) return { status: STATUS_CODE.BAD_DATA };
    const denied = this._manualAllowed(y);
    if (denied) return denied;
    const speed = readI32(p, 3);
    const q = y.q.map((_, i) => (y.lim.kinds[i] === 'p'
      ? (readI32(p, 4 + i) / UDP.PULSE_PER_MM) * MM : (readI32(p, 4 + i) / UDP.PULSE_PER_DEG) * DEG));
    const r = y.jogTo(q, speed > 0 ? speed / 10000 : UDP.JOG_SPEED_FRAC);
    return r.ok ? ok(null) : { status: STATUS_CODE.REJECTED };
  }
}
