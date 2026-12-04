// Texture mặt trên (đáy lòng) của thân vỏ: màu đáy + tem định hướng + lỗi (vết xước / tem lệch / sai màu).
// View thuần: vẽ từ `look` do Model sinh (vision/poseModel.js); mỗi view thân giữ một canvas riêng (pool nhỏ, tái dùng).
// Khung vẽ (mm, trục y hướng LÊN = Bắc khi theta = 0, gốc ở tâm thân) trùng khung của poseModel.groundTruthMm.
import * as THREE from 'three';
import { PRODUCT, VISION } from '../config.js';
import { DEG, MM } from '../utils/math.js';

const FLOOR_MM = (PRODUCT.body.w - 2 * PRODUCT.body.wall) / MM;   // cạnh đáy lòng (52 mm)

/**
 * Vẽ mặt trên thân lên canvas vuông.
 * @param {CanvasRenderingContext2D} g
 * @param {number} px cạnh canvas (px)
 * @param {object} look `p.look` của thân (poseModel.randomLook)
 */
export function drawBodyTop(g, px, look) {
  const T = VISION.TEM;
  const k = px / FLOOR_MM;
  g.setTransform(k, 0, 0, -k, px / 2, px / 2);          // mm → px, y lên trên
  g.fillStyle = look.floor;
  g.fillRect(-FLOOR_MM / 2, -FLOOR_MM / 2, FLOOR_MM, FLOOR_MM);

  // Vết xước nằm dưới tem (tem dán đè lên, che xước) — tem luôn nguyên vẹn để làm dấu định hướng.
  g.lineCap = 'round';
  for (const s of look.scratches) {
    g.strokeStyle = s.bright ? VISION.DEFECT.SCRATCH.glint : VISION.DEFECT.SCRATCH.ink;
    g.lineWidth = s.w_mm;
    g.beginPath();
    g.moveTo(s.x0, s.y0);
    g.lineTo(s.x1, s.y1);
    g.stroke();
  }

  // Tem trắng + mực: khối đặc ở đầu −x (mã vạch) làm hướng duy nhất trên cả 360°.
  g.save();
  g.translate(look.tem.dx_mm, T.y_mm + look.tem.dy_mm);
  g.rotate(look.tem.rot_deg * DEG);
  g.fillStyle = T.color;
  g.fillRect(-T.w_mm / 2, -T.h_mm / 2, T.w_mm, T.h_mm);
  g.fillStyle = T.ink;
  for (const [x0, y0, w, h] of T.inkRects_mm) g.fillRect(x0, y0, w, h);
  g.restore();
}

let sharedGeo = null;   // một hình học chung cho mọi decal (chỉ canvas/texture/material là của riêng từng view)

/** Tạo mặt phẳng "decal" (con của thân) và canvas/texture đi kèm. Gọi một lần cho mỗi view thân. */
export function createBodyDecal() {
  const px = VISION.TEXTURE_PX;
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (!sharedGeo) {
    sharedGeo = new THREE.PlaneGeometry(FLOOR_MM * MM, FLOOR_MM * MM);
    sharedGeo.rotateX(-Math.PI / 2);                      // mặt hướng +Y; mép trên canvas = Bắc (−z Three)
  }
  const mat = new THREE.MeshBasicMaterial({ map: tex });  // không phụ thuộc đèn ⇒ màu ảnh ổn định
  const mesh = new THREE.Mesh(sharedGeo, mat);
  mesh.name = 'bodyDecal';
  mesh.position.y = PRODUCT.carton.floor + 0.0004;        // ngay trên đáy lòng 0.4 mm (không z-fight)
  mesh.receiveShadow = true;
  return { mesh, ctx, tex, px, look: null };
}

/** Vẽ lại decal khi `look` đổi (so sánh theo tham chiếu: model chỉ thay `look` khi sinh mới / `setNG`). */
export function syncBodyDecal(decal, look) {
  if (decal.look === look) return;
  decal.look = look;
  drawBodyTop(decal.ctx, decal.px, look);
  decal.tex.needsUpdate = true;
}
