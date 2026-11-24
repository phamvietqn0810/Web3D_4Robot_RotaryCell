// Khung tab của panel SCADA: mỗi tab là một đối tượng có (tuỳ chọn) onShow() / onHide() / update(ctx).
// Chỉ tab đang hiện mới được cập nhật DOM (tiết kiệm; DOM ≤ 10 Hz do vòng lặp điều tiết).
import { el } from './dom.js';

export class Tabs {
  /**
   * @param {HTMLElement} bar thanh nút tab
   * @param {HTMLElement} views vùng chứa nội dung
   */
  constructor(bar, views) {
    this.bar = bar;
    this.views = views;
    this.tabs = new Map();
    this.activeId = null;
  }

  /**
   * @param {{id:string,label:string,tip?:string,create:(view:HTMLElement)=>object}} def `create` dựng nội dung vào `view`
   * @returns {object} đối tượng tab do `create` trả về
   */
  add({ id, label, tip, create }) {
    const view = el('section', 'tab-view', '', this.views);
    view.id = `tab-${id}`;
    view.hidden = true;
    const btn = el('button', 'tab-btn', label, this.bar);
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', 'false');
    btn.dataset.tab = id;
    if (tip) btn.title = tip;
    btn.addEventListener('click', () => this.activate(id));
    const inst = create(view);
    this.tabs.set(id, { id, view, btn, inst });
    if (this.activeId === null) this.activate(id);
    return inst;
  }

  activate(id) {
    if (id === this.activeId || !this.tabs.has(id)) return;
    const prev = this.tabs.get(this.activeId);
    if (prev) {
      prev.view.hidden = true;
      prev.btn.classList.remove('active');
      prev.btn.setAttribute('aria-selected', 'false');
      if (prev.inst.onHide) prev.inst.onHide();
    }
    const next = this.tabs.get(id);
    next.view.hidden = false;
    next.btn.classList.add('active');
    next.btn.setAttribute('aria-selected', 'true');
    this.activeId = id;
    if (next.inst.onShow) next.inst.onShow();
  }

  /** Cập nhật tab đang hiện (gọi ≤ 10 Hz). */
  update(ctx) {
    const t = this.tabs.get(this.activeId);
    if (t && t.inst.update) t.inst.update(ctx);
  }
}
