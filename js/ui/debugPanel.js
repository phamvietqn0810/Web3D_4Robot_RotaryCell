// Bảng debug (?debug=1): FPS, draw call, trạng thái mâm, camera và danh sách tọa độ đối chiếu.

export class DebugPanel {
  /**
   * @param {HTMLElement} el phần tử <pre>/<div> chứa văn bản
   * @param {string[]} staticLines các dòng cố định (vùng, điểm làm việc)
   */
  constructor(el, staticLines = []) {
    this.el = el;
    this.staticText = staticLines.join('\n');
    this.visible = false;
    this.setVisible(false);
  }

  setVisible(v) {
    this.visible = v;
    this.el.hidden = !v;
  }

  /** @param {{live:string[]}} info các dòng động — gọi tối đa 10 Hz. */
  update(info) {
    if (!this.visible) return;
    this.el.textContent = `${info.live.join('\n')}\n\n${this.staticText}`;
  }
}
