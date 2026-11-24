// Nhãn chữ phẳng (dán trên mặt bàn) tạo bằng canvas texture — không cần font ngoài.
import * as THREE from 'three';

const geomCache = new Map();

/**
 * Nhãn chữ nằm ngang, đọc được khi nhìn từ phía Nam (Bắc ở phía trên chữ).
 * @param {string} text
 * @param {{w?:number,h?:number,color?:string,bg?:string|null,font?:string}} [o] w,h: kích thước nhãn (m)
 */
export function makeFlatLabel(text, { w = 0.14, h = 0.045, color = '#cfd8e3', bg = null, font = 'bold' } = {}) {
  const pxW = 256;
  const pxH = Math.max(32, Math.round((pxW * h) / w));
  const canvas = document.createElement('canvas');
  canvas.width = pxW;
  canvas.height = pxH;
  const ctx = canvas.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, pxW, pxH);
  }
  ctx.fillStyle = color;
  ctx.font = `${font} ${Math.round(pxH * 0.62)}px Consolas, "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, pxW / 2, pxH / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const key = `${w}x${h}`;
  let geo = geomCache.get(key);
  if (!geo) {
    geo = new THREE.PlaneGeometry(w, h);
    geo.rotateX(-Math.PI / 2); // nằm ngang, mặt hướng +Y, đỉnh chữ hướng Bắc (−Z)
    geomCache.set(key, geo);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `label:${text}`;
  mesh.renderOrder = 2;
  return mesh;
}
