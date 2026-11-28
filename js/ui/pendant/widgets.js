// Tiện ích dùng chung của các màn hình Pendant.
import { el } from '../dom.js';

export function button(cls, text, parent, tip = '') {
  const b = el('button', cls, text, parent);
  b.type = 'button';
  if (tip) b.title = tip;
  return b;
}

export const pad4 = (n) => String(n).padStart(4, '0');

/** Phần tử đang nhận chữ gõ vào (khi đó Pendant không chiếm bàn phím). */
export function isTextField(node) {
  if (!node) return false;
  return node.tagName === 'TEXTAREA' || (node.tagName === 'INPUT' && (node.type === 'text' || node.type === 'number'));
}

export function textInput(cls, parent, placeholder = '') {
  const i = el('input', cls, '', parent);
  i.type = 'text';
  i.placeholder = placeholder;
  i.autocomplete = 'off';
  i.spellcheck = false;
  return i;
}
