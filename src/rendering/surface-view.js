import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export function createSurfaceView(container, { color = 0x3dc6bd } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#08111f");
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(2.2, 2.0, 2.5);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.replaceChildren(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0, 0, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 1.2));
  const light = new THREE.DirectionalLight(0xffffff, 2.2);
  light.position.set(2, 4, 3);
  scene.add(light);

  const segments = 48;
  const geometry = new THREE.PlaneGeometry(2, 2, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({
    color, roughness: 0.48, metalness: 0.12, side: THREE.DoubleSide,
    wireframe: false, flatShading: false
  });
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);
  const grid = new THREE.GridHelper(2, 10, 0x36516b, 0x1b2b40);
  grid.position.y = -0.22;
  scene.add(grid);

  function resize() {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  return {
    update(values) {
      if (!values) return;
      const position = geometry.attributes.position;
      const rows = values.length, cols = values[0].length;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), z = position.getZ(i);
        const gx = Math.max(0, Math.min(cols - 1, Math.round((x + 1) * 0.5 * (cols - 1))));
        const gy = Math.max(0, Math.min(rows - 1, Math.round((z + 1) * 0.5 * (rows - 1))));
        position.setY(i, values[gy][gx] * 0.12);
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    },
    dispose() {
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      geometry.dispose();
      material.dispose();
    }
  };
}