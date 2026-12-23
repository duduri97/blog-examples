import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { toRoom, toShapes } from './rooms.js';

const ORIGIN = [125.0, 36.0];
const HEIGHT = 3;
const COLORS = [0x5b8def, 0x3fb68b, 0xffb454, 0xb07cf0, 0xf0707a];

const { features } = await (await fetch('floor.geojson')).json();
const holder = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
const labels = new CSS2DRenderer();
labels.domElement.style.cssText = 'position:absolute;inset:0;pointer-events:none';
holder.append(renderer.domElement, labels.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xeef3f9);
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(30, 60, 20);
scene.add(new THREE.AmbientLight(0xffffff, 1.6), sun);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(20, 0, -15);

let floor;
function build(withHoles) {
  floor?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); o.element?.remove(); });
  floor?.removeFromParent();
  floor = new THREE.Group();
  features.forEach(({ properties, geometry }, i) => {
    const room = toRoom(toShapes(geometry, ORIGIN, withHoles), HEIGHT);
    const mesh = new THREE.Mesh(room, new THREE.MeshStandardMaterial({ color: COLORS[i % COLORS.length], transparent: true, opacity: 0.8 }));
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(room), new THREE.LineBasicMaterial({ color: 0x16243a })));
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = properties.name;
    const label = new CSS2DObject(name);
    label.position.copy(labelPoint(geometry));
    mesh.add(label);
    floor.add(mesh);
  });
  scene.add(floor);
  render();
}

/** 이름표는 첫 도형 테두리의 첫 두 점 가운데에 둔다. 도형 중심은 구멍 안일 수 있다. */
function labelPoint(geometry) {
  const [shape] = toShapes(geometry, ORIGIN);
  const [a, b] = shape.getPoints();
  return new THREE.Vector3((a.x + b.x) / 2, HEIGHT + 0.5, -(a.y + b.y) / 2);
}

function render() {
  renderer.render(scene, camera);
  labels.render(scene, camera);
}

function resize() {
  const { clientWidth: width, clientHeight: height } = holder;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(width, height);
  labels.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const distance = Math.max(1, 1.2 / camera.aspect); // 세로로 긴 화면에서는 물러난다
  camera.position.set(20, 38 * distance, -15 + 34 * distance);
  controls.update();
  render();
}

controls.addEventListener('change', render);
document.getElementById('holes').addEventListener('change', (e) => build(e.target.checked));
addEventListener('resize', resize);
build(true);
resize();
