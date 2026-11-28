// Thu gọn / mở rộng bảng SCADA bên phải. Chỉ đổi class trên khung chính (CSS ẩn panel, KHÔNG xoá node DOM);
// phần vẽ lại (resize camera/renderer, kẹp cửa sổ Pendant) do nơi lắp ráp truyền vào qua `onChange`.
import { setText, setOn, setAttr } from './dom.js';

const COLLAPSED_CLASS = 'panel-collapsed';

export class PanelToggle {
  /**
   * @param {{main:HTMLElement, edge:HTMLButtonElement, chip:HTMLButtonElement,
   *   onChange?:(collapsed:boolean)=>void}} o  edge: nút gạt ở mép trái panel · chip: nút trên header
   */
  constructor({ main, edge, chip, onChange = null }) {
    this.main = main;
    this.edge = edge;
    this.chip = chip;
    this.onChange = onChange;
    this.collapsed = false;
    for (const b of [edge, chip]) {
      b.addEventListener('click', () => {
        this.toggle();
        b.blur();                       // trả phím Space về START / STOP
      });
    }
    this._render();
  }

  toggle() {
    this.setCollapsed(!this.collapsed);
    return this.collapsed;
  }

  setCollapsed(collapsed) {
    const next = !!collapsed;
    if (next === this.collapsed) return;
    this.collapsed = next;
    this._render();
    if (this.onChange) this.onChange(next);   // gọi sau khi đổi class ⇒ đo được kích thước mới ngay
  }

  _render() {
    const open = !this.collapsed;
    setOn(this.main, COLLAPSED_CLASS, !open);
    setText(this.edge, open ? '❯' : '❮');
    setAttr(this.edge, 'title', open ? 'Thu gọn bảng SCADA/HMI' : 'Mở rộng bảng SCADA/HMI');
    setAttr(this.edge, 'aria-label', open ? 'Thu gọn bảng SCADA/HMI' : 'Mở rộng bảng SCADA/HMI');
    setOn(this.chip, 'active', open);
    for (const b of [this.edge, this.chip]) setAttr(b, 'aria-expanded', String(open));
    setAttr(this.chip, 'aria-pressed', String(open));
  }
}
