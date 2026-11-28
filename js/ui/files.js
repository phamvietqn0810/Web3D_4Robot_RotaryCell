// Tải chuỗi thành tệp và đọc tệp người dùng chọn. Chỉ lớp UI dùng; chỉ gọi từ thao tác bấm nút.
import { el } from './dom.js';

export function downloadText(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = el('a', '', '', document.body);
  a.href = url;
  a.download = filename;
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Ô chọn tệp ẩn gắn trong `parent`.
 * @param {HTMLElement} parent
 * @param {string} accept VD ".json"
 * @param {(text:string, name:string)=>void} onText
 * @param {(message:string)=>void} onError
 * @returns {HTMLInputElement} gọi .click() từ nút bấm để mở hộp chọn tệp
 */
export function filePicker(parent, accept, onText, onError) {
  const input = el('input', 'file-pick', '', parent);
  input.type = 'file';
  input.accept = accept;
  input.hidden = true;
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    input.value = '';                           // chọn lại đúng tệp đó vẫn phát sự kiện
    if (!file) return;
    try {
      onText(await file.text(), file.name);
    } catch (e) {
      onError(`Không đọc được tệp ${file.name}: ${e.message}`);
    }
  });
  return input;
}
