// Sơ đồ động học SVG sinh từ `spec`: khâu, khớp, trục quay, chiều dương. Chỉ vẽ trong hệ Base Frame của robot
// (u = ngang, v = lên) — không liên quan hệ trục Three. Mỗi khớp là nhóm [data-joint="n"] để tô sáng khi rê chuột.
import { MM } from '../utils/math.js';
import { s, sText } from './svg.js';

const W = 380;
const mm = (m) => `${Math.round(m / MM)}`;

/** Khớp quay quanh trục VUÔNG GÓC trang (⊙) kèm cung mũi tên chiều dương. */
function pitchJoint(g, u, v, cw) {
  s('circle', { cx: u, cy: v, r: 9, class: 'kd-joint' }, g);
  s('circle', { cx: u, cy: v, r: 2.2, class: 'kd-dot' }, g);
  const r = 15;
  const a0 = cw ? -2.3 : -0.8;
  const a1 = cw ? -0.8 : -2.3;
  const p = (a) => `${(u + r * Math.cos(a)).toFixed(1)} ${(v + r * Math.sin(a)).toFixed(1)}`;
  s('path', { d: `M ${p(a0)} A ${r} ${r} 0 0 ${cw ? 1 : 0} ${p(a1)}`, class: 'kd-arc', 'marker-end': 'url(#kd-arrow)' }, g);
}

/** Khớp cuộn quanh trục nằm trong trang (hình trụ + mũi tên vòng quanh trục). `vertical` = trục đứng. */
function rollJoint(g, u, v, vertical) {
  const [w, h] = vertical ? [18, 14] : [14, 18];
  s('rect', { x: u - w / 2, y: v - h / 2, width: w, height: h, rx: 2, class: 'kd-joint' }, g);
  const d = vertical
    ? `M ${u - 14} ${v + 9} A 14 5 0 0 0 ${u + 14} ${v + 9}`
    : `M ${u - 9} ${v - 13} A 5 13 0 0 0 ${u - 9} ${v + 13}`;
  s('path', { d, class: 'kd-arc', 'marker-end': 'url(#kd-arrow)' }, g);
}

function newSvg(h, title) {
  const svg = s('svg', { viewBox: `0 0 ${W} ${h}`, class: 'kd-svg', role: 'img', 'aria-label': title });
  const defs = s('defs', {}, svg);
  const m = s('marker', { id: 'kd-arrow', viewBox: '0 0 8 8', refX: 6, refY: 4, markerWidth: 5, markerHeight: 5, orient: 'auto' }, defs);
  s('path', { d: 'M0 0 L8 4 L0 8 z', class: 'kd-arrowhead' }, m);
  return svg;
}

function joint(svg, n) {
  return s('g', { 'data-joint': n, class: 'kd-hit', tabindex: 0 }, svg);
}

function label(parent, u, v, text, cls = 'kd-label', anchor = 'start') {
  return sText(parent, u, v, text, { class: cls, 'text-anchor': anchor });
}

function link(svg, n, u1, v1, u2, v2) {
  return s('line', { x1: u1, y1: v1, x2: u2, y2: v2, class: 'kd-link', 'data-link': n }, svg);
}

/** 6-DOF: hình chiếu đứng tại pose 0 (cánh tay trên thẳng đứng, cẳng tay nằm ngang +X). */
function diagram6(spec) {
  const totalUp = spec.d1 + spec.a2;
  const totalFwd = spec.d4 + spec.d6 + spec.toolLength;
  const k = Math.min(250 / totalFwd, 190 / totalUp);
  const H = Math.round(totalUp * k) + 90;
  const svg = newSvg(H, 'Sơ đồ động học 6 bậc tự do');
  const u0 = 60;
  const v0 = H - 30;
  const X = (x) => u0 + x * k;
  const Z = (z) => v0 - z * k;
  s('line', { x1: u0 - 35, y1: v0, x2: u0 + 35, y2: v0, class: 'kd-ground' }, svg);
  label(svg, u0 + 40, v0 + 4, 'đế (mặt làm việc)', 'kd-dim');

  const zs = spec.d1 + spec.a2;                // cao độ cẳng tay
  const wrist = spec.d4;
  const flange = wrist + spec.d6;
  const tcp = flange + spec.toolLength;
  link(svg, 1, X(0), Z(0), X(0), Z(spec.d1));
  link(svg, 2, X(0), Z(spec.d1), X(0), Z(zs));
  link(svg, 3, X(0), Z(zs), X(wrist), Z(zs));
  link(svg, 6, X(wrist), Z(zs), X(flange), Z(zs));
  s('line', { x1: X(flange), y1: Z(zs), x2: X(tcp), y2: Z(zs), class: 'kd-tool' }, svg);
  s('circle', { cx: X(tcp), cy: Z(zs), r: 4, class: 'kd-tcp' }, svg);
  label(svg, X(tcp), Z(zs) - 9, 'TCP', 'kd-label', 'middle');

  // J4 và J6 là khớp cuộn: dịch dọc trục để không chồng lên J5 (động học không đổi).
  const specs = [
    [1, X(0), Z(spec.d1 * 0.35), (g) => rollJoint(g, X(0), Z(spec.d1 * 0.35), true), -16, 4, 'end'],
    [2, X(0), Z(spec.d1), (g) => pitchJoint(g, X(0), Z(spec.d1), true), -16, 4, 'end'],
    [3, X(0), Z(zs), (g) => pitchJoint(g, X(0), Z(zs), true), -16, 4, 'end'],
    [4, X(wrist * 0.55), Z(zs), (g) => rollJoint(g, X(wrist * 0.55), Z(zs), false), 0, 28, 'middle'],
    [5, X(wrist), Z(zs), (g) => pitchJoint(g, X(wrist), Z(zs), true), 0, 28, 'middle'],
    [6, X(flange + spec.toolLength * 0.3), Z(zs), (g) => rollJoint(g, X(flange + spec.toolLength * 0.3), Z(zs), false), 0, 28, 'middle'],
  ];
  for (const [n, u, v, draw, du, dv, anchor] of specs) {
    const g = joint(svg, n);
    draw(g);
    label(g, u + du, v + dv, `J${n}`, 'kd-jname', anchor);
  }
  label(svg, X(0) + 12, Z(spec.d1 / 2) + 3, `d1 = ${mm(spec.d1)}`, 'kd-dim');
  label(svg, X(0) + 12, Z(spec.d1 + spec.a2 / 2) + 3, `a2 = ${mm(spec.a2)}`, 'kd-dim');
  label(svg, X(wrist / 2), Z(zs) - 18, `d4 = ${mm(spec.d4)}`, 'kd-dim', 'middle');
  label(svg, X(wrist), Z(zs) + 44, `d6 = ${mm(spec.d6)} · Lt = ${mm(spec.toolLength)} (mm)`, 'kd-dim', 'middle');
  label(svg, 6, 14, 'Pose 0 — nhìn ngang: +X → phải, +Z ↑ · J1 dương = ngược KĐH nhìn từ trên', 'kd-dim');
  return svg;
}

/** SCARA: hình chiếu bằng (J1, J2) minh hoạ + hình chiếu đứng (J3, J4). */
function diagramScara(spec) {
  const H = 330;
  const svg = newSvg(H, 'Sơ đồ động học SCARA');
  label(svg, 6, 14, 'Nhìn từ trên (minh hoạ J1 = +35°, J2 = −60°): +X → phải, +Y ↑', 'kd-dim');
  const k = 250 / (spec.L1 + spec.L2);
  const o = [45, 135];
  const a1 = 35 * Math.PI / 180;
  const a12 = a1 - 60 * Math.PI / 180;
  const e = [o[0] + spec.L1 * k * Math.cos(a1), o[1] - spec.L1 * k * Math.sin(a1)];
  const t = [e[0] + spec.L2 * k * Math.cos(a12), e[1] - spec.L2 * k * Math.sin(a12)];
  s('line', { x1: o[0], y1: o[1], x2: o[0] + 80, y2: o[1], class: 'kd-axis' }, svg);
  link(svg, 1, o[0], o[1], e[0], e[1]);
  link(svg, 2, e[0], e[1], t[0], t[1]);
  s('circle', { cx: t[0], cy: t[1], r: 4, class: 'kd-tcp' }, svg);
  label(svg, t[0] + 8, t[1] + 4, 'TCP');
  label(svg, (o[0] + e[0]) / 2 - 6, (o[1] + e[1]) / 2 - 10, `L1 = ${mm(spec.L1)}`, 'kd-dim', 'end');
  label(svg, (e[0] + t[0]) / 2 + 4, (e[1] + t[1]) / 2 - 10, `L2 = ${mm(spec.L2)}`, 'kd-dim');
  [[1, o], [2, e]].forEach(([n, [u, v]]) => {
    const g = joint(svg, n);
    pitchJoint(g, u, v, false);
    label(g, u - 4, v + 28, `J${n}`, 'kd-jname', 'middle');
  });

  // Hình chiếu đứng của quill.
  const base = H - 22;
  const kz = 100 / spec.armPlaneH;
  const armV = base - spec.armPlaneH * kz;
  const quillU = 230;
  label(svg, 6, 190, 'Nhìn ngang: mặt phẳng tay cao H trên mặt bàn', 'kd-dim');
  s('line', { x1: 30, y1: base, x2: W - 30, y2: base, class: 'kd-ground' }, svg);
  s('line', { x1: 70, y1: base, x2: 70, y2: armV, class: 'kd-link' }, svg);
  s('line', { x1: 70, y1: armV, x2: quillU, y2: armV, class: 'kd-link' }, svg);
  const toolTopV = armV + 28;
  link(svg, 3, quillU, armV, quillU, toolTopV);
  s('line', { x1: quillU, y1: toolTopV, x2: quillU, y2: toolTopV + spec.toolLength * kz, class: 'kd-tool' }, svg);
  s('circle', { cx: quillU, cy: toolTopV + spec.toolLength * kz, r: 4, class: 'kd-tcp' }, svg);
  const g3 = joint(svg, 3);
  s('rect', { x: quillU - 9, y: armV + 2, width: 18, height: 20, class: 'kd-joint' }, g3);
  s('line', { x1: quillU + 18, y1: armV + 2, x2: quillU + 18, y2: armV + 30, class: 'kd-arc', 'marker-end': 'url(#kd-arrow)' }, g3);
  label(g3, quillU + 26, armV + 20, 'J3 (↓ dương)', 'kd-jname');
  const g4 = joint(svg, 4);
  rollJoint(g4, quillU, toolTopV, true);
  label(g4, quillU - 22, toolTopV + 6, 'J4', 'kd-jname', 'end');
  label(svg, 76, (armV + base) / 2, `H = ${mm(spec.armPlaneH)}`, 'kd-dim');
  label(svg, quillU + 14, toolTopV + spec.toolLength * kz, `Lt = ${mm(spec.toolLength)} (mm)`, 'kd-dim');
  return svg;
}

/** @param {{dof:number, spec:object}} cfg @returns {SVGElement} */
export function buildKinDiagram(cfg) {
  return cfg.dof === 4 ? diagramScara(cfg.spec) : diagram6(cfg.spec);
}
