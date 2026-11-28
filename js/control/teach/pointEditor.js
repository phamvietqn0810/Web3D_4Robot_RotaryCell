// Màn Position Variable (Model thuần): chọn P###, MODIFY + ENTER ghi tư thế hiện tại, CLEAR DATA + ENTER xoá,
// giữ FWD để đi tới điểm (MOVJ tốc độ tay). P001–P099 (nhà máy) chỉ đọc — vẫn FWD tới được.
import { ROBOT_IDS, TEACH } from '../../config.js';
import { positionToPose } from '../inform/positions.js';
import { isUserPointId, pointIdError, pointName } from './pointCheck.js';

export const POINT_KEYS = Object.freeze(['MODIFY', 'CLEAR']);

const ok = (extra) => ({ ok: true, ...extra });

export class PointEditor {
  /** @param {import('./teaching.js').Teaching} host */
  constructor(host) {
    this.host = host;
    this._selected = Object.fromEntries(ROBOT_IDS.map((id) => [id, 'P001']));
  }

  get selected() {
    return this._selected[this.host.robotId];
  }

  /** @param {string|number} value "P105", "p105" hoặc 105 */
  select(value) {
    const m = /^P?([0-9]{1,3})$/i.exec(String(value).trim());
    const n = m ? Number(m[1]) : 0;
    if (n < 1 || n > TEACH.USER_P_RANGE[1]) return this.host.refuse(`"${value}" không phải P001–P${TEACH.USER_P_RANGE[1]}`);
    const id = pointName(n);
    if (id !== this.selected) this.host.disarm();
    this._selected[this.host.robotId] = id;
    this.host.pendant.enable.touch();
    return ok({ id });
  }

  selectNextFree() {
    const id = this.host.nextFreePoint();
    return id ? this.select(id) : this.host.refuse('Hết ô điểm người dùng trống');
  }

  /** Thông tin điểm đang chọn: nhà máy hay người dùng, đã có toạ độ chưa. */
  info() {
    const id = this.selected;
    return { id, user: isUserPointId(id), point: this.host.yrc.positions.get(id) || null };
  }

  press(key) {
    if (!POINT_KEYS.includes(key)) throw new Error(`Phím không tồn tại: ${key}`);
    const why = this._keyError(key);
    if (why) return this.host.refuse(why);
    const id = this.selected;
    this.host.pendant.enable.touch();
    return this.host.arm({
      key,
      prompt: key === 'MODIFY' ? `MODIFY ${id} = vị trí hiện tại — nhấn ENTER` : `CLEAR DATA ${id} — nhấn ENTER để xoá`,
      context: () => `point|${this.selected}`,
      run: () => (key === 'MODIFY' ? this._modify(id) : this._clear(id)),
    });
  }

  _keyError(key) {
    const gate = this.host.editGate();
    if (gate) return gate;
    const bad = pointIdError(this.selected);
    if (bad) return bad.reason;
    return key === 'CLEAR' && !this.host.store.point(this.host.robotId, this.selected)
      ? `${this.selected} đang trống` : '';
  }

  _modify(id) {
    const why = this._keyError('MODIFY');
    if (why) return this.host.refuse(why);
    const r = this.host.teachPoint(id);
    if (!r.ok) return this.host.refuse(r.reason);
    const p = this.host.store.point(this.host.robotId, id);
    this.host.say('info', `✔ ${id} = X ${p.x.toFixed(3)} Y ${p.y.toFixed(3)} Z ${p.z.toFixed(3)} Rz ${p.rz.toFixed(3)}`);
    return ok();
  }

  _clear(id) {
    const why = this._keyError('CLEAR');
    if (why) return this.host.refuse(why);
    const users = this.host.jobsUsing(id);
    const r = this.host.store.clearPoint(this.host.robotId, id);
    if (!r.ok) return this.host.refuse(r.reason);
    if (users.length) this.host.say('warn', `Đã xoá ${id} — job ${users.join(', ')} đang dùng điểm này (dòng sẽ tô đỏ)`);
    else this.host.say('info', `Đã xoá ${id}`);
    return ok();
  }

  /** Nhấn giữ FWD: MOVJ tới điểm đang chọn ở tốc độ tay. */
  startFwd() {
    const { id, point } = this.info();
    if (!point) return this.host.refuse(`${id} đang trống — chưa có vị trí để đi tới`);
    return this.host.pendant.startGoto('POINT', { pose: positionToPose(point), label: id });
  }

  stopFwd() {
    this.host.pendant.stopGoto();
  }
}
