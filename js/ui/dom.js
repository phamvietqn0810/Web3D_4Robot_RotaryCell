// Tiện ích DOM nhỏ cho SCADA: tạo phần tử và GHI CÓ ĐIỀU KIỆN (chỉ ghi khi giá trị đổi — CLAUDE.md §7: DOM ≤ 10 Hz).
// Chỉ dựng DOM bằng createElement/textContent (không chèn chuỗi HTML).

/** Tạo phần tử: el('div', 'card', 'nội dung', cha). */
export function el(tag, cls = '', text = '', parent = null) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  if (parent) parent.appendChild(n);
  return n;
}

/** Ghi textContent nếu khác lần trước. */
export function setText(n, text) {
  if (n._t === text) return;
  n._t = text;
  n.textContent = text;
}

/** Bật/tắt class nếu khác lần trước. */
export function setOn(n, cls, on) {
  const k = `_c_${cls}`;
  const v = !!on;
  if (n[k] === v) return;
  n[k] = v;
  n.classList.toggle(cls, v);
}

/** Ghi thuộc tính nếu khác lần trước. */
export function setAttr(n, name, value) {
  const k = `_a_${name}`;
  if (n[k] === value) return;
  n[k] = value;
  if (value === null || value === undefined || value === false) n.removeAttribute(name);
  else n.setAttribute(name, value === true ? '' : String(value));
}

/** Ghi thuộc tính `disabled` + tooltip lý do. */
export function setDisabled(n, disabled, reason = '') {
  n.disabled = !!disabled;
  setAttr(n, 'title', disabled ? reason : n._tip || '');
}

/** Đăng ký listener và trả hàm huỷ (để tab dọn sạch khi ẩn — không rò rỉ listener). */
export function listen(target, type, fn, bag, opts) {
  target.addEventListener(type, fn, opts);
  bag.push(() => target.removeEventListener(type, fn, opts));
}

/** Giờ mô phỏng dạng mm:ss.s */
export function fmtSim(t) {
  const m = Math.floor(t / 60);
  return `${String(m).padStart(2, '0')}:${(t - m * 60).toFixed(1).padStart(4, '0')}`;
}
