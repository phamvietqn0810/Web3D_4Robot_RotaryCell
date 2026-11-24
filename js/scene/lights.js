// Ánh sáng: hemisphere + 1 directional có bóng (shadow map 2048) + 1 đèn bù không bóng.
import * as THREE from 'three';

export function addLights(scene) {
  const hemi = new THREE.HemisphereLight(0xb8cae0, 0x2a3340, 1.0);
  hemi.name = 'hemi';
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.name = 'sun';
  sun.position.set(2.6, 4.6, 2.2);
  sun.target.position.set(-0.15, 0.8, 0.15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.left = -3.2; cam.right = 3.2; cam.top = 3.2; cam.bottom = -3.2;
  cam.near = 0.5; cam.far = 14;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight(0x8fb4ff, 0.6);
  fill.name = 'fill';
  fill.position.set(-3.0, 2.5, -2.5);
  scene.add(fill);

  return { hemi, sun, fill };
}
