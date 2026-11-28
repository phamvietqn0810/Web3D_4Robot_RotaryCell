// Lớp nền cho mọi robot (View): nhóm `base` (đặt tại đế + yaw) và `zUp` (hệ Z-up, CLAUDE.md §3.2).
// Mọi link/khớp là con của `zUp` nên đại số FK viết thẳng bằng Z-up, không phải nghĩ tới Y-up.
// Mesh chỉ ĐỌC góc khớp (setJoints) — không chứa logic điều khiển.
import * as THREE from 'three';
import { ROBOTS, PALETTE, robotBase as baseOf } from '../config.js';
import { yawRtoT } from '../utils/coords.js';
import { getKin } from '../kinematics/robotKin.js';
import { violation } from '../kinematics/limits.js';

// ───────────── Vật liệu / geometry dùng chung (tạo một lần, CLAUDE.md §8.5) ─────────────
const matCache = new Map();
const geoCache = new Map();

/** Vật liệu PBR dùng chung theo (màu, metalness, roughness). */
export function getMat(color, metalness = 0.45, roughness = 0.45) {
  const key = `${color}|${metalness}|${roughness}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, metalness, roughness });
    matCache.set(key, m);
  }
  return m;
}

let highlightMat = null;

/** Vật liệu tô sáng dùng chung (chỉ tạo khi cần). Không sửa vật liệu gốc vì chúng được chia sẻ giữa các robot. */
export function getHighlightMat() {
  if (!highlightMat) {
    highlightMat = new THREE.MeshStandardMaterial({
      color: PALETTE.highlight, emissive: PALETTE.highlight, emissiveIntensity: 0.55, metalness: 0.2, roughness: 0.5,
    });
  }
  return highlightMat;
}

/** Mọi mesh thuộc `root` (đệ quy), bỏ qua các nhánh trong `stops`. */
export function meshesUnder(root, stops = []) {
  const out = [];
  const walk = (o) => {
    if (stops.includes(o)) return;
    if (o.isMesh && o.material.isMeshStandardMaterial) out.push(o);
    for (const c of o.children) walk(c);
  };
  walk(root);
  return out;
}

function shadowed(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Trụ có TRỤC Z (hệ Z-up của robot): CylinderGeometry của Three có trục Y nên phải xoay X (CLAUDE.md §3.2).
 * Đáy ở z0, đỉnh ở z0 + height; `radius` là bán kính phía +Z, `radiusBottom` phía z0.
 */
export function makeCylinderZ(radius, height, mat, { z0 = 0, radiusBottom = radius, segments = 32 } = {}) {
  const key = `Z|${radius}|${radiusBottom}|${height}|${z0}|${segments}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.CylinderGeometry(radius, radiusBottom, height, segments);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, z0 + height / 2);
    geoCache.set(key, g);
  }
  return shadowed(new THREE.Mesh(g, mat));
}

/** Trụ nằm dọc trục 'x' hoặc 'y' (cho trục khớp ngang), tâm tại `center`. */
export function makeCylinderAxis(axis, radius, length, mat, center = [0, 0, 0], segments = 28) {
  const key = `${axis}|${radius}|${length}|${segments}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.CylinderGeometry(radius, radius, length, segments);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    geoCache.set(key, g);
  }
  const m = shadowed(new THREE.Mesh(g, mat));
  m.position.set(center[0], center[1], center[2]);
  return m;
}

/** Hộp kích thước (sx, sy, sz) theo trục Z-up, tâm tại `center`. */
export function makeBox(sx, sy, sz, mat, center = [0, 0, 0]) {
  const key = `B|${sx}|${sy}|${sz}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(sx, sy, sz);
    geoCache.set(key, g);
  }
  const m = shadowed(new THREE.Mesh(g, mat));
  m.position.set(center[0], center[1], center[2]);
  return m;
}


export class RobotBase {
  /**
   * @param {string} id 'R1'…'R4'
   * @param {{root:THREE.Group, zUp:THREE.Group}|null} [mount] điểm gắn từ FloorDeck; null → tự dựng
   */
  constructor(id, mount = null) {
    this.id = id;
    this.cfg = ROBOTS[id];
    this.kin = getKin(this.cfg);
    this.lim = this.kin.limits;
    this.q = new Array(this.cfg.dof).fill(0);

    if (mount) {
      this.base = mount.root;
      this.zUpRoot = mount.zUp;
    } else {
      const b = baseOf(id);
      this.base = new THREE.Group();
      this.base.position.set(b.x, b.y, b.z);
      this.base.rotation.y = yawRtoT(this.cfg.yawDeg);
      this.zUpRoot = new THREE.Group();
      this.zUpRoot.rotation.x = -Math.PI / 2;
      this.base.add(this.zUpRoot);
    }
    this.rig = new THREE.Group();            // toàn bộ mesh robot nằm dưới nhóm này (dễ gỡ khi dispose)
    this.rig.name = `robot:${id}`;
    this.zUpRoot.add(this.rig);

    this.toolMount = new THREE.Object3D();   // khung tool: +Z hướng RA XA mặt bích; gốc tại mặt bích
    this.tcpObject = new THREE.Object3D();   // tại đầu tool (đúng điểm FK trả về)
    this.tcpObject.name = `${id}:tcp`;
    this.anchor = new THREE.Object3D();      // điểm giữ vật: trục Y (lên) của vật ngược chiều tool
    this.anchor.name = `${id}:anchor`;
    this.tool = null;
    this._links = null;                       // mesh theo từng khớp (tính khi cần tô sáng)
    this._lit = 0;                            // khớp đang tô sáng (0 = không)
    this._litMeshes = [];
    this._fk = this.kin.fk(this.q);

    this._build();                           // lớp con dựng link + gắn toolMount
    this.toolMount.add(this.tcpObject);
    this.tcpObject.position.z = this.cfg.spec.toolLength;
    this.tcpObject.add(this.anchor);
    const [xp, yp, zp] = this._anchorBasis();
    this.anchor.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xp, yp, zp));
    this._buildMarker();
    this.setJoints(this.q);
  }

  /** Lớp con: dựng mesh vào `this.rig`, đặt `this.toolMount` vào đúng khung mặt bích. */
  _build() { throw new Error('_build chưa cài đặt'); }

  /** Lớp con: áp góc khớp lên các nhóm xoay. */
  _apply() { throw new Error('_apply chưa cài đặt'); }

  /** Lớp con: 3 vector (X, Y, Z của khung VẬT) biểu diễn trong khung tool — Y vật = hướng lên. */
  _anchorBasis() { throw new Error('_anchorBasis chưa cài đặt'); }

  _buildMarker() {
    this.tcpMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 12, 8),
      new THREE.MeshBasicMaterial({ color: '#ff3b3b', depthTest: false }),
    );
    this.tcpMarker.renderOrder = 6;
    this.tcpMarker.visible = false;
    this.tcpObject.add(this.tcpMarker);
  }

  /** Lớp con: mảng (theo J1…Jn) các mesh của khâu chuyển động trực tiếp theo khớp đó. */
  _jointLinks() { throw new Error('_jointLinks chưa cài đặt'); }

  /** Tô sáng khâu của khớp `n` (1…dof); 0 = bỏ tô. Chỉ đổi vật liệu mesh, không đụng góc khớp. */
  highlightJoint(n) {
    if (n === this._lit) return;
    for (const [mesh, mat] of this._litMeshes) mesh.material = mat;
    this._litMeshes = [];
    this._lit = n;
    if (!n) return;
    if (!this._links) this._links = this._jointLinks();
    for (const mesh of this._links[n - 1] || []) {
      this._litMeshes.push([mesh, mesh.material]);
      mesh.material = getHighlightMat();
    }
  }

  /** Marker TCP đỏ (debug). */
  setMarkerVisible(v) {
    this.tcpMarker.visible = v;
  }

  /** Lắp tool (đối tượng có `group`, `length`). */
  mountTool(tool) {
    if (Math.abs(tool.length - this.cfg.spec.toolLength) > 1e-9) {
      throw new Error(`Tool dài ${tool.length} m ≠ spec ${this.cfg.spec.toolLength} m (${this.id})`);
    }
    this.toolMount.add(tool.group);
    this.tool = tool;
  }

  /** Đặt góc khớp (rad; J3 SCARA là mét). Không kẹp — kiểm giới hạn do bộ điều khiển/test. */
  setJoints(q) {
    for (let i = 0; i < this.q.length; i++) this.q[i] = q[i];
    this._apply(this.q);
  }

  withinLimits() {
    return violation(this.q, this.lim) === -1;
  }

  /** FK (BF, m, rad) của góc khớp hiện tại. Trả đối tượng nội bộ — đừng giữ tham chiếu lâu. */
  tcpBF() {
    return this.kin.fk(this.q, this._fk);
  }

  /** Vị trí TCP thế giới (Three, m). */
  getTcpWorld(out = new THREE.Vector3()) {
    return this.tcpObject.getWorldPosition(out);
  }

  dispose() {
    this.zUpRoot.remove(this.rig);
  }
}
