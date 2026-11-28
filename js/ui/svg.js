// Tiện ích tạo phần tử SVG (không dùng chuỗi HTML).
const NS = 'http://www.w3.org/2000/svg';

/** s('line', {x1:0, ...}, cha) — tạo phần tử SVG, gán thuộc tính, gắn vào cha. */
export function s(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (parent) parent.appendChild(n);
  return n;
}

/** Chữ SVG. */
export function sText(parent, x, y, text, attrs = {}) {
  const n = s('text', { x, y, ...attrs }, parent);
  n.textContent = text;
  return n;
}
