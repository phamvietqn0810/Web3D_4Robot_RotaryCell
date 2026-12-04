// Mesh sản phẩm (thân, nắp, thùng carton) dùng POOL đối tượng + ProductViews đồng bộ từ CellModel.
// Quy ước gốc mesh: tâm đáy vật tại (0,0,0) — đặt vật = đặt đáy lên mặt tựa.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  PRODUCT, PALETTE, WORK_Y, OUTFEED, FIXTURES, CARTON_SLOT_OFFSETS,
} from '../config.js';
import { OWNER, BIN_CAPACITY } from '../control/cellModel.js';
import { holdDrop } from '../control/toolModel.js';
import { beltPose } from '../vision/poseModel.js';
import { createBodyDecal, syncBodyDecal } from './bodyTexture.js';

const T_POSE = { x: 0, z: 0, yaw: 0 };

// ───────────── Pool ─────────────
export class Pool {
  constructor(factory) {
    this.factory = factory;
    this.free = [];
    this.created = 0;
  }

  acquire() {
    let o = this.free.pop();
    if (!o) {
      o = this.factory();
      this.created++;
    }
    o.visible = true;
    return o;
  }

  release(o) {
    o.visible = false;
    if (o.parent) o.parent.remove(o);
    this.free.push(o);
  }
}

// ───────────── Geometry/material dùng chung (tạo một lần) ─────────────
let shared = null;

function boxAt(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y, z);
  return g;
}

function getShared() {
  if (shared) return shared;
  const { body, lid, carton } = PRODUCT;

  // Thân vỏ: đáy 4 mm + thành 4 mm (khung vuông rỗng đùn lên), có lòng.
  const wallH = body.h - carton.floor;
  const outer = new THREE.Shape();
  const ho = body.w / 2;
  outer.moveTo(-ho, -ho); outer.lineTo(ho, -ho); outer.lineTo(ho, ho); outer.lineTo(-ho, ho); outer.closePath();
  const hole = new THREE.Path();
  const hi = ho - body.wall;
  hole.moveTo(-hi, -hi); hole.lineTo(-hi, hi); hole.lineTo(hi, hi); hole.lineTo(hi, -hi); hole.closePath();
  outer.holes.push(hole);
  const walls = new THREE.ExtrudeGeometry(outer, { depth: wallH, bevelEnabled: false });
  walls.rotateX(-Math.PI / 2);
  walls.translate(0, carton.floor, 0);
  walls.clearGroups();
  const bodyGeo = mergeGeometries([walls, boxAt(body.w, carton.floor, body.d, 0, carton.floor / 2, 0)]);

  const lidGeo = new THREE.BoxGeometry(lid.w, lid.h, lid.d);
  lidGeo.translate(0, lid.h / 2, 0);

  // Thùng carton mở nắp: đáy + 4 thành.
  const t = 0.003;
  const wallHc = carton.height - carton.floor;
  const o = carton.outer;
  const cartonGeo = mergeGeometries([
    boxAt(o, carton.floor, o, 0, carton.floor / 2, 0),
    boxAt(o, wallHc, t, 0, carton.floor + wallHc / 2, (o - t) / 2),
    boxAt(o, wallHc, t, 0, carton.floor + wallHc / 2, -(o - t) / 2),
    boxAt(t, wallHc, o - 2 * t, (o - t) / 2, carton.floor + wallHc / 2, 0),
    boxAt(t, wallHc, o - 2 * t, -(o - t) / 2, carton.floor + wallHc / 2, 0),
  ]);

  // Nhãn NG: dấu "X" đỏ trên mặt nắp thân.
  const bar = new THREE.BoxGeometry(0.044, 0.0012, 0.008);
  const tagA = bar.clone(); tagA.rotateY(Math.PI / 4);
  const tagB = bar.clone(); tagB.rotateY(-Math.PI / 4);
  const tagGeo = mergeGeometries([tagA.toNonIndexed(), tagB.toNonIndexed()]);
  tagGeo.translate(0, body.h + 0.0007, 0);

  shared = {
    bodyGeo, lidGeo, cartonGeo, tagGeo,
    bodyMat: new THREE.MeshStandardMaterial({ color: PALETTE.body, roughness: 0.4, metalness: 0.7 }),
    lidMat: new THREE.MeshStandardMaterial({ color: PALETTE.lid, roughness: 0.45, metalness: 0.3 }),
    cartonMat: new THREE.MeshStandardMaterial({ color: PALETTE.carton, roughness: 0.85, metalness: 0.0 }),
    tagMat: new THREE.MeshBasicMaterial({ color: '#ff3b3b' }),
  };
  return shared;
}

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function createBodyView() {
  const s = getShared();
  const g = new THREE.Group();
  g.name = 'body';
  g.add(mesh(s.bodyGeo, s.bodyMat));
  const tag = new THREE.Mesh(s.tagGeo, s.tagMat);
  tag.name = 'ngTag';
  tag.visible = false;
  tag.userData.hideInVision = true;          // nhãn đỏ là kết quả SAU khi chấm, không có mặt khi camera chụp
  g.add(tag);
  g.userData.tag = tag;
  const decal = createBodyDecal();           // tem + lỗi vẽ từ `p.look` (vết xước, tem lệch, sai màu)
  g.add(decal.mesh);
  g.userData.decal = decal;
  return g;
}

export function createLidView() {
  const s = getShared();
  const g = new THREE.Group();
  g.name = 'lid';
  g.add(mesh(s.lidGeo, s.lidMat));
  return g;
}

export function createCartonView() {
  const s = getShared();
  const g = new THREE.Group();
  g.name = 'carton';
  g.add(mesh(s.cartonGeo, s.cartonMat));
  return g;
}

/** Hash số nguyên đơn giản → [0,1) để rải thân trong thùng phế ổn định theo index. */
function hash01(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Đồng bộ mesh từ CellModel. Chỉ ĐỌC model (qua sự kiện + mỗi khung); không sửa model.
 * Vật robot đang giữ (inTool) được gắn vào điểm giữ (anchor) của robot đó.
 */
export class ProductViews {
  /**
   * @param {import('../control/cellModel.js').CellModel} model
   * @param {THREE.Object3D} root nơi chứa vật trên băng tải/thế giới
   * @param {{bin?:{group:THREE.Object3D}, table?:{nests:THREE.Object3D[]}, anchors?:Object<string,THREE.Object3D>}} [parts]
   *   anchors: điểm giữ vật của từng robot (R1…R4) — vật inTool là con của điểm này
   */
  constructor(model, root, parts = {}) {
    this.model = model;
    this.root = root;
    this.parts = parts;
    this.bodyPool = new Pool(createBodyView);
    this.lidPool = new Pool(createLidView);
    this.cartonPool = new Pool(createCartonView);
    this.views = new Map();        // id vật → Object3D
    this.cartonViews = new Map();  // id thùng → Object3D

    for (const p of model.products.values()) this._add(p);
    for (const c of model.cartons.values()) this._addCarton(c);
    this._offs = [
      model.events.on('productAdded', (p) => this._add(p)),
      model.events.on('productRemoved', (p) => this._remove(p)),
      model.events.on('cartonAdded', (c) => this._addCarton(c)),
      model.events.on('cartonRemoved', (c) => this._removeCarton(c)),
    ];
  }

  dispose() {
    this._offs.forEach((off) => off());
  }

  _add(p) {
    const v = (p.kind === 'body' ? this.bodyPool : this.lidPool).acquire();
    v.name = p.id;
    this.views.set(p.id, v);
    this.root.add(v);
    this._place(p, v);
  }

  _remove(p) {
    const v = this.views.get(p.id);
    if (!v) return;
    (p.kind === 'body' ? this.bodyPool : this.lidPool).release(v);
    this.views.delete(p.id);
  }

  _addCarton(c) {
    const v = this.cartonPool.acquire();
    v.name = c.id;
    this.cartonViews.set(c.id, v);
    this.root.add(v);
    v.position.set(c.x, WORK_Y, OUTFEED.z);
  }

  _removeCarton(c) {
    const v = this.cartonViews.get(c.id);
    if (!v) return;
    this.cartonPool.release(v);
    this.cartonViews.delete(c.id);
  }

  _parent(v, parent) {
    if (v.parent !== parent) parent.add(v);
  }

  _place(p, v) {
    const o = p.owner;
    switch (o.kind) {
      case OWNER.ON_BELT:
        this._parent(v, this.root);
        beltPose(p, T_POSE);                                    // vị trí danh định + độ lệch đặt vật + góc xoay
        v.position.set(T_POSE.x, WORK_Y, T_POSE.z);
        v.rotation.set(0, T_POSE.yaw, 0);
        break;
      case OWNER.IN_MAGAZINE:
        this._parent(v, this.root);
        v.position.set(FIXTURES.lidMagazine.x, WORK_Y, FIXTURES.lidMagazine.z);
        v.rotation.set(0, 0, 0);
        break;
      case OWNER.IN_BIN: {
        const bin = this.parts.bin;
        if (!bin) break;
        this._parent(v, bin.group);
        const slot = o.index % BIN_CAPACITY;
        v.position.set(((slot % 3) - 1) * 0.045, 0, (Math.floor(slot / 3) - 0.5) * 0.055);
        v.rotation.set(0, (hash01(o.index) - 0.5) * 1.2, 0);
        break;
      }
      case OWNER.IN_CARTON: {
        const cv = this.cartonViews.get(o.carton);
        if (!cv) break;
        this._parent(v, cv);
        const off = CARTON_SLOT_OFFSETS[o.slot];
        v.position.set(off[0], PRODUCT.carton.floor, off[1]);
        v.rotation.set(0, 0, 0);
        break;
      }
      case OWNER.IN_NEST: {
        const table = this.parts.table;
        if (!table) break;
        this._parent(v, table.nests[o.nest]);
        v.position.set(0, 0, 0);
        v.rotation.set(0, 0, 0);
        break;
      }
      case OWNER.IN_TOOL: {
        const a = this.parts.anchors && this.parts.anchors[o.tool];
        if (!a) break;
        this._parent(v, a);
        v.position.set(0, -holdDrop(p), 0);   // đáy vật cách TCP đúng holdDrop ⇒ vật đi theo tool, không dùng toạ độ trôi
        v.rotation.set(0, p.gripYaw || 0, 0); // thân gắp lệch yaw (thị giác) vẫn giữ nguyên hướng so với đầu hút
        break;
      }
      case OWNER.ON_BODY: {
        const bv = this.views.get(o.body);
        if (!bv) break;
        this._parent(v, bv);
        v.position.set(0, PRODUCT.body.h, 0);
        v.rotation.set(0, 0, 0);
        break;
      }
      default:
        break;
    }
    if (p.kind === 'body') {
      v.userData.tag.visible = p.inspected && p.isNG;
      syncBodyDecal(v.userData.decal, p.look);
    }
  }

  /** Gọi mỗi khung sau khi mô phỏng chạy. */
  sync() {
    for (const p of this.model.products.values()) {
      const v = this.views.get(p.id);
      if (v) this._place(p, v);
    }
    for (const c of this.model.cartons.values()) {
      const v = this.cartonViews.get(c.id);
      if (v) v.position.set(c.x, WORK_Y, OUTFEED.z);
    }
  }
}
