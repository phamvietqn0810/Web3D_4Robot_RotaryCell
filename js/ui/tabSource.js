// Tab 5 — Trình xem mã nguồn theo robot: chọn tệp, nhảy tới hàm/lớp, tìm kiếm, liên kết chéo INFORM → hàm hiện thực,
// tải tệp .JBI. Mã được đọc bằng fetch() CÙNG ORIGIN (chỉ đọc, chỉ ở lớp UI); DOM dựng một lần mỗi khi đổi tệp.
import { ROBOT_IDS } from '../config.js';
import { exportJbi } from '../control/inform/jbi.js';
import { sourceManifest, sourceEntries, sourceUrl, XREF } from './sourceManifest.js';
import { CodeView } from './codeView.js';
import { el, setText, setOn } from './dom.js';
import { downloadText } from './files.js';

const NOT_METHODS = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return']);
const RE_CLASS = /^(?:export\s+)?(?:default\s+)?class\s+([A-Za-z_$][\w$]*)/;
const RE_FUNCTION = /^(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/;
const RE_ARROW = /^(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/;
const RE_METHOD = /^ {2}(?:static\s+)?(?:async\s+)?(?:(?:get|set)\s+)?([A-Za-z_$][\w$]*)\s*\(.*\)\s*\{/;

/** Danh sách lớp / hàm / phương thức (JS) hoặc nhãn *LABEL (INFORM). line = chỉ số từ 0. */
export function extractSymbols(text, lang = 'js') {
  const out = [];
  let owner = null;                            // lớp đang đứng trong (phương thức chỉ tính bên trong lớp)
  text.split('\n').forEach((s, line) => {
    let m;
    if (lang === 'inform') {
      if ((m = /^\s*(\*[A-Za-z0-9_]+)\s*$/.exec(s))) out.push({ name: m[1], label: m[1], line });
      return;
    }
    if ((m = RE_CLASS.exec(s))) {
      owner = m[1];
      out.push({ name: m[1], label: `class ${m[1]}`, line });
    } else if ((m = RE_FUNCTION.exec(s) || RE_ARROW.exec(s))) {
      out.push({ name: m[1], label: `${m[1]}()`, line });
    } else if (owner && (m = RE_METHOD.exec(s)) && !NOT_METHODS.has(m[1])) {
      out.push({ name: m[1], label: `  ${owner}.${m[1]}()`, line });
    }
    if (/^\}/.test(s)) owner = null;
  });
  return out;
}

/** Chỉ số các dòng chứa `query` (không phân biệt hoa thường). */
export function findMatches(text, query) {
  const q = query.toLowerCase();
  if (!q) return [];
  const out = [];
  text.split('\n').forEach((s, i) => { if (s.toLowerCase().includes(q)) out.push(i); });
  return out;
}

/**
 * Đọc một tệp trong js/. Không bao giờ ném: lỗi trả về dạng thông báo đọc được.
 * @returns {Promise<{ok:boolean, text?:string, error?:string}>}
 */
export async function loadSource(path, { fetchFn = (u) => fetch(u), protocol = window.location.protocol } = {}) {
  const HOW = 'Hãy mở trang bằng "python -m http.server 8080" hoặc VS Code Live Server.';
  if (protocol === 'file:') return { ok: false, error: `Không đọc được mã nguồn khi mở bằng file://. ${HOW}` };
  try {
    const res = await fetchFn(sourceUrl(path));
    if (!res.ok) return { ok: false, error: `Không đọc được tệp js/${path} (HTTP ${res.status}).` };
    return { ok: true, text: await res.text() };
  } catch (e) {
    return { ok: false, error: `Không đọc được tệp js/${path}: ${e.message}. ${HOW}` };
  }
}

const pad2 = (n) => String(n).padStart(2, '0');
const jbiDate = (d) => `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

/** Tệp .JBI của job đang nạp trong bộ điều khiển. @param {Date|null} now null ⇒ không ghi ///DATE */
export function buildJbiFile(yrc, now = null) {
  const text = exportJbi({ name: yrc.id, lines: yrc.programLines, positions: yrc.positions, date: now ? jbiDate(now) : null });
  return { filename: `${yrc.id}.JBI`, text };
}

export { downloadText };

export class TabSource {
  /**
   * @param {HTMLElement} root nội dung tab
   * @param {import('../control/sim.js').Sim} sim
   * @param {{loader?:typeof loadSource}} [deps] thay bộ đọc tệp (test)
   */
  constructor(root, sim, { loader = loadSource } = {}) {
    this.sim = sim;
    this.loader = loader;
    this.id = 'R1';
    this.key = 'job';
    this.cache = new Map();
    this.symbols = [];
    this.matches = [];
    this.matchAt = -1;
    this.history = [];
    this.loaded = false;
    this._seq = 0;
    this._text = '';

    const sel = el('div', 'seg', '', root);
    this.robotBtns = ROBOT_IDS.map((id) => this._button(sel, 'seg-btn', id, () => this.select(id)));
    this.fileSel = el('select', 'pos-sel src-sel', '', root);
    this.fileSel.setAttribute('aria-label', 'Tệp mã nguồn');
    this.fileSel.addEventListener('change', () => { this.history.length = 0; this.open(this.fileSel.value); });
    this.symSel = el('select', 'pos-sel src-sel', '', root);
    this.symSel.setAttribute('aria-label', 'Hàm, lớp hoặc nhãn');
    this.symSel.addEventListener('change', () => { if (this.symSel.value !== '') this.view.goTo(Number(this.symSel.value)); });

    const find = el('div', 'src-find', '', root);
    this.search = el('input', 'jog-num', '', find);
    this.search.type = 'search';
    this.search.placeholder = 'Tìm trong tệp…';
    this.search.setAttribute('aria-label', 'Tìm trong tệp');
    this.search.addEventListener('input', () => this.find(this.search.value));
    this.search.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.step(e.shiftKey ? -1 : 1); });
    this._button(find, 'mini-btn', '↑', () => this.step(-1)).title = 'Kết quả trước (Shift+Enter)';
    this._button(find, 'mini-btn', '↓', () => this.step(1)).title = 'Kết quả sau (Enter)';
    this.countText = el('span', 'mono dim src-count', '', find);

    const bar = el('div', 'src-bar', '', root);
    this.backBtn = this._button(bar, 'mini-btn', '← Quay lại', () => this.back());
    this.infoText = el('span', 'dim src-info', '', bar);
    this.errorBox = el('div', 'note warn', '', root);
    this.view = new CodeView(root);
    this.view.root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-xref]');
      if (b) this.follow(b.dataset.xref);
    });
    const acts = el('div', 'jog-actions', '', root);
    this.jbiBtn = this._button(acts, 'act-btn', 'Tải .JBI', () => this.download());

    this._renderChrome();
  }

  _button(parent, cls, label, onClick) {
    const b = el('button', cls, label, parent);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  get yrc() {
    return this.sim.yrcs[this.id];
  }

  /** Nút robot, danh sách tệp, nút tải — theo robot đang chọn. */
  _renderChrome() {
    this.robotBtns.forEach((b, i) => setOn(b, 'active', ROBOT_IDS[i] === this.id));
    this.fileSel.replaceChildren();
    for (const group of sourceManifest(this.id)) {
      const g = el('optgroup', '', '', this.fileSel);
      g.label = group.title;
      for (const f of group.files) el('option', '', f.path, g).value = f.key;
    }
    this.fileSel.value = this.key;
    setText(this.jbiBtn, `Tải ${this.id}.JBI`);
    this.backBtn.disabled = this.history.length === 0;
  }

  /** Đổi robot: giữ tệp đang xem nếu robot mới cũng dùng tệp đó, không thì mở job INFORM. */
  select(id) {
    this.id = id;
    this.history.length = 0;
    if (!sourceEntries(id).some((f) => f.key === this.key)) this.key = 'job';
    this._renderChrome();
    return this.open(this.key);
  }

  /** Nội dung của một mục trong danh mục: {ok, text, error}. */
  async _read(entry) {
    if (entry.key === 'job') return { ok: true, text: this.yrc.activeNodes().map((n) => n.raw).join('\n') };
    if (entry.key === 'jbi') return { ok: true, text: buildJbiFile(this.yrc).text };
    if (this.cache.has(entry.path)) return { ok: true, text: this.cache.get(entry.path) };
    const res = await this.loader(entry.path);
    if (res.ok) this.cache.set(entry.path, res.text);
    return res;
  }

  /** Mở một mục. @returns {Promise<boolean>} false nếu lỗi hoặc đã có yêu cầu mới hơn */
  async open(key) {
    const entry = sourceEntries(this.id).find((f) => f.key === key);
    const seq = ++this._seq;
    this.loaded = true;
    if (!entry) return this._fail(`Không có tệp ${key} trong danh mục ${this.id}.`);
    this.key = key;
    this.fileSel.value = key;
    setText(this.infoText, `Đang đọc ${entry.path}…`);
    const res = await this._read(entry);
    if (seq !== this._seq) return false;       // người dùng đã chọn tệp khác trong lúc chờ
    if (!res.ok) return this._fail(res.error);
    this._text = res.text.replace(/\r\n/g, '\n').replace(/\n$/, '');
    this.view.show(this._text, {
      lang: entry.lang,
      firstLine: key === 'job' ? 0 : 1,        // job đánh số 0000 như tab INFORM / pendant
      actionFor: key === 'job' ? (line) => this._xrefAction(line) : null,
    });
    this._fillSymbols(extractSymbols(this._text, entry.lang));
    setText(this.infoText, `${this.view.rows.length} dòng · ${entry.note}`);
    this.infoText.title = entry.virtual ? entry.path : `js/${entry.path}`;
    setOn(this.errorBox, 'show', false);
    this.backBtn.disabled = this.history.length === 0;
    this.find(this.search.value, false);
    return true;
  }

  _fail(message) {
    this._text = '';
    this.view.show(null);
    this._fillSymbols([]);
    this.find('', false);
    setText(this.infoText, '');
    setText(this.errorBox, `⚠ ${message}`);
    setOn(this.errorBox, 'show', true);
    return false;
  }

  _fillSymbols(symbols) {
    this.symbols = symbols;
    this.symSel.replaceChildren();
    el('option', '', symbols.length ? `— Nhảy tới (${symbols.length} mục) —` : '— Không có hàm / nhãn —', this.symSel).value = '';
    for (const s of symbols) el('option', '', s.label, this.symSel).value = String(s.line);
    this.symSel.disabled = symbols.length === 0;
  }

  _xrefAction(line) {
    const op = line.trim().split(/\s+/)[0];
    const t = XREF[op];
    return t ? { id: op, tip: `Xem hiện thực ${op} → ${t.symbol} (${t.path})` } : null;
  }

  /** Từ lệnh INFORM mở đúng hàm hiện thực. */
  follow(op) {
    const t = XREF[op];
    if (!t) return Promise.resolve(false);
    this.history.push({ key: this.key, line: this.view.rows.findIndex((r) => {
      const b = r.querySelector('[data-xref]');
      return b !== null && b.dataset.xref === op;
    }) });
    return this.showSymbol(t.path, t.symbol);
  }

  /** Mở tệp và nhảy tới lớp / hàm theo tên. */
  async showSymbol(path, name) {
    if (!(await this.open(path))) return false;
    const s = this.symbols.find((x) => x.name === name);
    if (!s) {
      setText(this.errorBox, `⚠ Không tìm thấy "${name}" trong js/${path}.`);
      setOn(this.errorBox, 'show', true);
      return false;
    }
    this.view.goTo(s.line);
    this.symSel.value = String(s.line);
    return true;
  }

  /** Quay lại nơi đã bấm liên kết chéo. */
  async back() {
    const prev = this.history.pop();
    if (!prev) return false;
    const ok = await this.open(prev.key);
    if (ok && prev.line >= 0) this.view.goTo(prev.line);
    return ok;
  }

  /** Tìm: tô mọi dòng khớp; `jump` = nhảy tới kết quả đầu. */
  find(query, jump = true) {
    for (const i of this.matches) if (this.view.rows[i]) this.view.rows[i].classList.remove('hit');
    this.matches = findMatches(this._text, query);
    for (const i of this.matches) this.view.rows[i].classList.add('hit');
    this.matchAt = -1;
    if (jump && this.matches.length) this.step(1);
    else this._showCount(query);
  }

  /** Sang kết quả kế (dir = +1) hoặc trước (−1), vòng tròn. */
  step(dir) {
    const n = this.matches.length;
    if (!n) return;
    this.matchAt = this.matchAt < 0 ? (dir > 0 ? 0 : n - 1) : (this.matchAt + dir + n) % n;
    this.view.goTo(this.matches[this.matchAt]);
    this._showCount(this.search.value);
  }

  _showCount(query) {
    const n = this.matches.length;
    let t = '';
    if (query) t = n ? `${this.matchAt >= 0 ? `${this.matchAt + 1}/` : ''}${n} dòng` : 'không thấy';
    setText(this.countText, t);
  }

  download() {
    const f = buildJbiFile(this.yrc, new Date());
    downloadText(f.filename, f.text);
  }

  onShow() {
    if (!this.loaded) this.open(this.key);
  }
}
