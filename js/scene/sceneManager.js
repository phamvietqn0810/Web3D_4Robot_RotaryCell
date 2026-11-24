// Quản lý renderer, scene, camera, OrbitControls và resize.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PALETTE, CAMERA_PRESETS } from '../config.js';

export class SceneManager {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {HTMLElement} container phần tử quyết định kích thước canvas
   */
  constructor(canvas, container) {
    this.canvas = canvas;
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.background);
    this.scene.fog = new THREE.Fog(PALETTE.background, 7, 17);

    const first = CAMERA_PRESETS[0];
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 50);
    this.camera.position.fromArray(first.position);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.fromArray(first.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.4;
    this.controls.maxDistance = 9;
    this.controls.maxPolarAngle = Math.PI * 0.495; // không chui xuống dưới sàn
    this.controls.update();

    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this.resize();
  }

  add(obj) {
    this.scene.add(obj);
    return obj;
  }

  /** Cập nhật kích thước canvas theo container; gọi tự động qua ResizeObserver. */
  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false); // CSS đã đặt 100 %
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
