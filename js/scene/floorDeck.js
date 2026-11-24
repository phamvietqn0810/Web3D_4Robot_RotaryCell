// Sàn nhà xưởng, bàn máy (deck), khung đỡ, bệ đế 4 robot và nhãn trạm/robot.
import * as THREE from 'three';
import {
  FLOOR_Y, DECK_TOP_Y, WORK_Y, DECK, TABLE, STATIONS, ROBOTS, ROBOT_IDS, PALETTE,
} from '../config.js';
import { yawRtoT } from '../utils/coords.js';
import { makeFlatLabel } from './labels.js';

const FLOOR_SIZE = 16;

function std(color, { roughness = 0.7, metalness = 0.2 } = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function box(w, h, d, mat, x, y, z, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

export class FloorDeck {
  /** @param {{withDeck?:boolean}} [o] withDeck=false chỉ dựng sàn + lưới (Task 1). */
  constructor({ withDeck = true } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'FloorDeck';
    /** Điểm gắn robot: root (Y-up, đặt tại đế, yaw) + zUp (hệ Z-up của robot, CLAUDE.md §3.2). */
    this.mounts = {};
    this._buildFloor();
    if (withDeck) {
      this._buildDeck();
      this._buildMounts();
      this._buildLabels();
    }
  }

  _buildFloor() {
    const geo = new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE);
    geo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(geo, std(PALETTE.floor, { roughness: 0.95, metalness: 0.05 }));
    floor.position.y = FLOOR_Y;
    floor.receiveShadow = true;
    floor.name = 'floor';
    this.group.add(floor);

    const grid = new THREE.GridHelper(FLOOR_SIZE, FLOOR_SIZE * 2, PALETTE.gridMajor, PALETTE.gridMinor);
    grid.position.y = FLOOR_Y + 0.002;
    grid.material.transparent = true;
    grid.material.opacity = 0.7;
    grid.name = 'grid';
    this.group.add(grid);
  }

  _buildDeck() {
    const w = DECK.xMax - DECK.xMin;
    const d = DECK.zMax - DECK.zMin;
    const cx = (DECK.xMin + DECK.xMax) / 2;
    const cz = (DECK.zMin + DECK.zMax) / 2;
    const deckMat = std(PALETTE.deck, { roughness: 0.55, metalness: 0.35 });
    const frameMat = std(PALETTE.frame, { roughness: 0.6, metalness: 0.5 });
    const skirtMat = std(PALETTE.deckSkirt, { roughness: 0.8, metalness: 0.2 });

    // Mặt bàn: đỉnh tại DECK_TOP_Y.
    const deck = box(w, DECK.thickness, d, deckMat, cx, DECK_TOP_Y - DECK.thickness / 2, cz);
    deck.name = 'deck';
    this.group.add(deck);

    // Vỏ tủ (skirt) dưới mặt bàn + 4 chân + chân đế.
    const skirtTop = DECK_TOP_Y - DECK.thickness;
    const skirtBottom = FLOOR_Y + 0.08;
    const skirtH = skirtTop - skirtBottom;
    const skirt = box(w - 0.12, skirtH, d - 0.12, skirtMat, cx, skirtBottom + skirtH / 2, cz);
    skirt.name = 'deckSkirt';
    this.group.add(skirt);

    const legInset = 0.05;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lx = cx + sx * (w / 2 - legInset);
        const lz = cz + sz * (d / 2 - legInset);
        this.group.add(box(0.07, skirtTop - FLOOR_Y, 0.07, frameMat, lx, (skirtTop + FLOOR_Y) / 2, lz));
        this.group.add(box(0.12, 0.02, 0.12, frameMat, lx, FLOOR_Y + 0.01, lz));
      }
    }
  }

  _buildMounts() {
    const pedestalH = WORK_Y - DECK_TOP_Y;
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0.00, -0.012);
    arrowShape.lineTo(0.07, -0.012);
    arrowShape.lineTo(0.07, -0.028);
    arrowShape.lineTo(0.12, 0.0);
    arrowShape.lineTo(0.07, 0.028);
    arrowShape.lineTo(0.07, 0.012);
    arrowShape.lineTo(0.00, 0.012);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI / 2); // nằm ngang; mũi tên chỉ dọc +X cục bộ = +X_BF

    for (const id of ROBOT_IDS) {
      const r = ROBOTS[id];
      const root = new THREE.Group();
      root.name = `mount:${id}`;
      root.position.set(r.base.x, WORK_Y, r.base.z);
      root.rotation.y = yawRtoT(r.yawDeg); // yaw robot (CCW quanh +Z_robot) = rotation.y

      const zUp = new THREE.Group(); // mọi link/khớp robot là con của nhóm này (Z-up)
      zUp.name = `zUp:${id}`;
      zUp.rotation.x = -Math.PI / 2;
      root.add(zUp);

      // Bệ đế: đỉnh trùng mặt làm việc.
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(r.baseRadius + 0.02, r.baseRadius + 0.025, pedestalH, 40),
        std(PALETTE.frame, { roughness: 0.5, metalness: 0.6 }),
      );
      ped.position.y = -pedestalH / 2;
      ped.castShadow = true;
      ped.receiveShadow = true;
      ped.name = `pedestal:${id}`;
      root.add(ped);

      // Dấu đánh dấu đế (ẩn khi robot thật được lắp ở các task sau).
      const marker = new THREE.Group();
      marker.name = `mountMarker:${id}`;
      const ringGeo = new THREE.RingGeometry(r.baseRadius, r.baseRadius + 0.016, 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: r.color === '#e6e8ec' ? r.accent : r.color }));
      ring.position.y = 0.0006;
      marker.add(ring);

      const arrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({
        color: PALETTE.marker, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }));
      arrow.position.set(r.baseRadius + 0.035, -pedestalH + 0.0015, 0); // nằm trên mặt bàn, chỉ về tâm mâm
      marker.add(arrow);
      root.add(marker);
      root.userData.marker = marker;

      this.group.add(root);
      this.mounts[id] = { root, zUp, marker };
    }
  }

  _buildLabels() {
    // Nhãn robot nằm trên mặt bàn, phía ngoài đế (xa tâm mâm).
    for (const id of ROBOT_IDS) {
      const r = ROBOTS[id];
      const len = Math.hypot(r.base.x - TABLE.cx, r.base.z - TABLE.cz);
      const ux = (r.base.x - TABLE.cx) / len;
      const uz = (r.base.z - TABLE.cz) / len;
      const lw = 0.22;
      const lh = 0.05;
      // Đẩy nhãn ra ngoài đế đủ xa để không đè lên bệ (tính theo nửa kích thước nhãn dọc hướng đẩy).
      const off = r.baseRadius + 0.03 + (lw / 2) * Math.abs(ux) + (lh / 2) * Math.abs(uz);
      const label = makeFlatLabel(`${id} ${r.type}`, { w: lw, h: lh, color: '#e6edf5' });
      label.position.set(r.base.x + ux * off, DECK_TOP_Y + 0.0015, r.base.z + uz * off);
      this.group.add(label);
    }
    // Nhãn trạm (tĩnh) ngoài vành mâm.
    for (const s of STATIONS) {
      const label = makeFlatLabel(s.id, { w: 0.10, h: 0.05, color: '#ffcc00' });
      const k = 0.52 / TABLE.pitchRadius;
      label.position.set(TABLE.cx + (s.x - TABLE.cx) * k, DECK_TOP_Y + 0.0015, TABLE.cz + (s.z - TABLE.cz) * k);
      this.group.add(label);
    }
  }

  /** Bật/tắt dấu đánh dấu đế của một robot. */
  setMarkerVisible(id, visible) {
    this.mounts[id].marker.visible = visible;
  }
}
