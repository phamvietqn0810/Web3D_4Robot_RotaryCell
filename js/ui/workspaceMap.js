// Hình chiếu bằng không gian làm việc của một robot (SVG). Vẽ theo toạ độ thế giới x–z (Bắc = −z ở phía trên);
// mọi điểm lấy từ config.js (reachReport, zoneOf, bfToWorld) — không có số toạ độ viết tay.
import {
  ROBOTS, TABLE, STATIONS, MAX_REACH_RATIO, zoneOf, bfToWorld, reachReport,
} from '../config.js';
import { reachRadii } from '../kinematics/dh.js';
import { DEG, MM } from '../utils/math.js';
import { s, sText } from './svg.js';

const SIZE = 380;
const MARGIN = 0.06;       // m — lề quanh vòng tầm với
const LABEL_MIN_DIST = 0.06; // m — bỏ nhãn trùng chỗ (các góc contour R3)
const ARC_STEPS = 72;

/** Điểm làm việc (cao độ pick) + HOME của robot: {point, x_mm, y_mm, r_mm, ratio}. */
export function workspacePoints(robotId) {
  return reachReport({ [robotId]: ROBOTS[robotId] })
    .filter((r) => r.variant === 'pick' || r.variant === 'home');
}

/** Cung (hoặc vòng) bán kính r quanh đế, theo dải J1 (robot 6-DOF) hoặc cả vòng (SCARA). */
function arcPath(cfg, r_m, proj) {
  const full = cfg.dof === 4;
  const lo = full ? -180 : cfg.limits.min[0];
  const hi = full ? 180 : cfg.limits.max[0];
  const pts = [];
  for (let i = 0; i <= ARC_STEPS; i++) {
    const a = (lo + ((hi - lo) * i) / ARC_STEPS) * DEG;
    const w = bfToWorld(cfg, (r_m / MM) * Math.cos(a), (r_m / MM) * Math.sin(a), 0);
    const [u, v] = proj(w.x, w.z);
    pts.push(`${u.toFixed(1)} ${v.toFixed(1)}`);
  }
  return `M ${pts.join(' L ')}`;
}

/** @param {string} robotId @returns {SVGElement} */
export function buildWorkspaceMap(robotId) {
  const cfg = ROBOTS[robotId];
  const radii = reachRadii(cfg);
  const span = 2 * (radii.max + MARGIN);
  const k = SIZE / span;
  const proj = (x, z) => [SIZE / 2 + (x - cfg.base.x) * k, SIZE / 2 + (z - cfg.base.z) * k];
  const svg = s('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'ws-svg', role: 'img', 'aria-label': `Không gian làm việc ${robotId}` });

  const zone = zoneOf(robotId);
  const [zu, zv] = proj(zone.xMin, zone.zMin);
  s('rect', { x: zu, y: zv, width: (zone.xMax - zone.xMin) * k, height: (zone.zMax - zone.zMin) * k, class: 'ws-zone', 'data-ws': 'zone' }, svg);

  const [tu, tv] = proj(TABLE.cx, TABLE.cz);
  s('circle', { cx: tu, cy: tv, r: TABLE.radius * k, class: 'ws-table' }, svg);
  sText(svg, tu, tv + 4, 'mâm xoay', { class: 'ws-text dim', 'text-anchor': 'middle' });
  for (const st of STATIONS) {
    const [u, v] = proj(st.x, st.z);
    s('rect', { x: u - TABLE.nestSize * k / 2, y: v - TABLE.nestSize * k / 2, width: TABLE.nestSize * k, height: TABLE.nestSize * k, class: 'ws-nest' }, svg);
  }

  s('path', { d: arcPath(cfg, radii.max, proj), class: 'ws-ring max', 'data-ws': 'max' }, svg);
  s('path', { d: arcPath(cfg, radii.max * MAX_REACH_RATIO, proj), class: 'ws-ring safe', 'data-ws': 'safe' }, svg);
  const [bu, bv] = proj(cfg.base.x, cfg.base.z);
  s('circle', { cx: bu, cy: bv, r: cfg.baseRadius * k, class: 'ws-base' }, svg);
  // Vòng trong vẽ SAU đĩa đế: với robot 6 trục nó nhỏ hơn bán kính đế nên nếu vẽ trước sẽ bị che.
  s('path', { d: arcPath(cfg, radii.min, proj), class: 'ws-ring min', 'data-ws': 'min' }, svg);
  const fwd = bfToWorld(cfg, (cfg.baseRadius * 2) / MM, 0, 0);
  const [fu, fv] = proj(fwd.x, fwd.z);
  s('line', { x1: bu, y1: bv, x2: fu, y2: fv, class: 'ws-xaxis' }, svg);
  sText(svg, bu, bv + cfg.baseRadius * k + 12, `${robotId} (đế)`, { class: 'ws-text dim', 'text-anchor': 'middle' });

  const labelled = [];
  const labels = [];
  for (const row of workspacePoints(robotId)) {
    const w = bfToWorld(cfg, row.x_mm, row.y_mm, row.z_mm);
    const [u, v] = proj(w.x, w.z);
    const home = row.variant === 'home';
    const g = s('g', { 'data-point': row.point }, svg);
    s('circle', { cx: u, cy: v, r: 3.5, class: home ? 'ws-pt home' : 'ws-pt' }, g);
    if (!labelled.some(([x, z]) => Math.hypot(x - w.x, z - w.z) < LABEL_MIN_DIST)) {
      labelled.push([w.x, w.z]);
      labels.push([u, v, `${row.point} ${(row.ratio * 100).toFixed(1)}%`]);
    }
  }
  // Nhãn vẽ sau mọi chấm và nằm phía trên để không bị các điểm sát nhau (góc contour, 4 ô thùng) che.
  for (const [u, v, t] of labels) sText(svg, u + 6, v - 14, t, { class: 'ws-text' });
  sText(svg, 8, 14, 'Bắc ↑ · vòng ngoài = tầm tối đa · đứt = 85 % · trong = gập hết khuỷu', { class: 'ws-text dim' });
  return svg;
}
