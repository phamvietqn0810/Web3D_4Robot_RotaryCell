// Mâm xoay 4 vị trí: tấm mâm có 4 nest lõm, quay CW (nhìn từ trên) đúng 90° mỗi lần index.
// Tấm mâm: mặt cao hơn sàn nest 3 mm; sàn nest = WORK_Y (nơi sản phẩm tựa vào).
import * as THREE from 'three';
import { TABLE, STATIONS, WORK_Y, DECK_TOP_Y, PALETTE } from '../config.js';
import { TableModel } from '../control/tableModel.js';

const PLATE_TOP_Y = WORK_Y + TABLE.nestDepth;

export class RotaryTable {
  /**
   * @param {{model?:TableModel}} [o] model ngoài (do Sim sở hữu và tiến thời gian); thiếu thì tự tạo và tự tiến
   *   (dùng trong test hình học). View chỉ đọc `model.angle`.
   */
  constructor({ model = null } = {}) {
    this.group = new THREE.Group();   // phần tĩnh (vành bao)
    this.group.name = 'RotaryTable';
    this.rotor = new THREE.Group();   // phần quay quanh trục đứng qua tâm mâm
    this.rotor.name = 'rotor';
    this.rotor.position.set(TABLE.cx, 0, TABLE.cz);
    this.group.add(this.rotor);

    /** @type {THREE.Group[]} nest j (0…3), gốc tại tâm nest, y = mặt làm việc */
    this.nests = [];
    this.model = model || new TableModel();
    this._owns = !model;
    this.events = this.model.events;  // 'indexStart', 'indexed'

    this._build();
  }

  // ───────────── Dựng mesh ─────────────
  _build() {
    const plateMat = new THREE.MeshStandardMaterial({ color: PALETTE.plate, roughness: 0.45, metalness: 0.7 });
    const nestMat = new THREE.MeshStandardMaterial({ color: PALETTE.nestFloor, roughness: 0.6, metalness: 0.6 });
    const half = TABLE.nestSize / 2;

    // Tấm mâm tròn có 4 lỗ vuông (nest). Shape ở mặt phẳng XY; sau rotateX(−π/2): y_shape → −z_Three.
    const shape = new THREE.Shape();
    shape.absarc(0, 0, TABLE.radius, 0, Math.PI * 2, false);
    for (const s of STATIONS) {
      const hx = s.x - TABLE.cx;
      const hy = -(s.z - TABLE.cz);
      const hole = new THREE.Path();
      hole.moveTo(hx - half, hy - half);
      hole.lineTo(hx + half, hy - half);
      hole.lineTo(hx + half, hy + half);
      hole.lineTo(hx - half, hy + half);
      hole.closePath();
      shape.holes.push(hole);
    }
    const plateGeo = new THREE.ExtrudeGeometry(shape, {
      depth: PLATE_TOP_Y - DECK_TOP_Y, bevelEnabled: false, curveSegments: 96,
    });
    plateGeo.rotateX(-Math.PI / 2);
    plateGeo.translate(0, DECK_TOP_Y, 0);
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.castShadow = true;
    plate.receiveShadow = true;
    plate.name = 'plate';
    this.rotor.add(plate);

    // Moay-ơ tâm.
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.01, 40), new THREE.MeshStandardMaterial({
      color: PALETTE.frame, roughness: 0.4, metalness: 0.8,
    }));
    hub.position.set(0, PLATE_TOP_Y + 0.005, 0);
    hub.castShadow = true;
    this.rotor.add(hub);

    // 4 nest: sàn nest (đỉnh = WORK_Y) + vạch màu ngoài rìa để nhìn ra nest nào đang ở đâu.
    const floorGeo = new THREE.BoxGeometry(TABLE.nestSize, WORK_Y - DECK_TOP_Y, TABLE.nestSize);
    STATIONS.forEach((s, j) => {
      const nest = new THREE.Group();
      nest.name = `nest${j}`;
      nest.position.set(s.x - TABLE.cx, WORK_Y, s.z - TABLE.cz);

      const floor = new THREE.Mesh(floorGeo, nestMat);
      floor.position.y = -(WORK_Y - DECK_TOP_Y) / 2;
      floor.receiveShadow = true;
      nest.add(floor);

      const ux = (s.x - TABLE.cx) / TABLE.pitchRadius; // hướng ra ngoài (−1,0,1)
      const uz = (s.z - TABLE.cz) / TABLE.pitchRadius;
      const radial = 0.008;
      const stripGeo = Math.abs(ux) > 0.5
        ? new THREE.BoxGeometry(radial, 0.0008, TABLE.nestSize)
        : new THREE.BoxGeometry(TABLE.nestSize, 0.0008, radial);
      const strip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: PALETTE.nestTicks[j] }));
      strip.position.set(ux * (half + 0.016), TABLE.nestDepth + 0.0004, uz * (half + 0.016));
      nest.add(strip);

      this.rotor.add(nest);
      this.nests.push(nest);
    });

    // Vành bao tĩnh quanh mâm.
    const ring = new THREE.Shape();
    ring.absarc(0, 0, TABLE.bezelOuter, 0, Math.PI * 2, false);
    const inner = new THREE.Path();
    inner.absarc(0, 0, TABLE.bezelInner, 0, Math.PI * 2, true);
    ring.holes.push(inner);
    const ringGeo = new THREE.ExtrudeGeometry(ring, { depth: 0.025, bevelEnabled: false, curveSegments: 96 });
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.translate(TABLE.cx, DECK_TOP_Y, TABLE.cz);
    const bezel = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color: PALETTE.bezel, roughness: 0.6, metalness: 0.5 }));
    bezel.castShadow = true;
    bezel.receiveShadow = true;
    bezel.name = 'bezel';
    this.group.add(bezel);
  }


  // ───────────── Điều khiển (ủy quyền cho TableModel) ─────────────

  /** Góc quay hiện tại của mâm quanh +Y (rad). */
  get angle() {
    return this.rotor.rotation.y;
  }

  get count() {
    return this.model.count;
  }

  get isMoving() {
    return this.model.moving;
  }

  /** Bắt đầu index 90° (CW nhìn từ trên: Tây→Bắc→Đông→Nam). @returns {boolean} false nếu đang quay */
  index() {
    return this.model.index();
  }

  /** Tiến mô phỏng dt_sim (s) — chỉ khi view tự sở hữu model — rồi đồng bộ góc mesh. */
  update(dtSim) {
    if (this._owns) this.model.update(dtSim);
    this.sync();
  }

  /** Đặt góc mesh theo model (gọi mỗi khung khi model do Sim sở hữu). */
  sync() {
    this.rotor.rotation.y = this.model.angle;
  }

  // ───────────── Truy vấn nest ↔ trạm (chỉ có nghĩa khi !moving) ─────────────

  /** Chỉ số trạm (0…3) mà nest j đang đứng: ((j + n) mod 4). */
  stationOfNest(j) {
    return this.model.stationOfNest(j);
  }

  /** Chỉ số nest (0…3) đang đứng ở trạm s. */
  nestAtStation(s) {
    return this.model.nestAtStation(s);
  }

  /** Toạ độ thế giới (Three) của tâm nest j qua ma trận cảnh. Truyền `out` để không cấp phát. */
  nestWorldPos(j, out = new THREE.Vector3()) {
    this.group.updateWorldMatrix(true, true);
    return this.nests[j].getWorldPosition(out);
  }
}
