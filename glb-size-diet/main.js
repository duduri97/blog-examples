// 단계별로 줄인 모델을 같은 자리에서 보며 파일 크기, 그리기 횟수, 누른 물체의 이름을 비교한다.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#dfe6ef');
scene.add(new THREE.HemisphereLight('#ffffff', '#8894a5', 2.5));
const sun = new THREE.DirectionalLight('#ffffff', 2);
sun.position.set(20, 40, 30);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
camera.position.set(38, 30, 46);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(15, 3, 6);
controls.update();

// 압축한 형상을 풀려면 해제기가 따로 필요하다.
const draco = new DRACOLoader().setDecoderPath('node_modules/three/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader().setDRACOLoader(draco);
const text = (id, value) => { document.getElementById(id).textContent = value; };

function draw() {
  renderer.render(scene, camera);
  if (model) text('calls', `${renderer.info.render.calls}번`);
}

let model;
let ready = 0;
async function show(step) {
  const order = ++ready;
  text('size', '불러오는 중');
  try {
    const response = await fetch(`out/step-${step}.glb`);
    if (!response.ok) throw new Error('모델이 없습니다. npm run make와 npm run shrink를 먼저 실행하세요.');
    const data = await response.arrayBuffer();
    const gltf = await loader.parseAsync(data, '');
    if (order !== ready) return dispose(gltf.scene); // 그사이 다른 단계를 골랐다
    if (model) { scene.remove(model); dispose(model); }
    model = gltf.scene;
    scene.add(model);
    text('size', `${(data.byteLength / 1e6).toFixed(1)}MB`);
    text('picked', '물체를 눌러 보세요');
    draw();
    document.body.dataset.step = step;
  } catch (error) {
    if (order === ready) text('size', error.message);
  }
}

function dispose(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    node.material.map?.dispose();
    node.material.dispose();
    node.dispose?.(); // 묶어 그린 물체는 위치 목록도 따로 비운다
  });
}

const raycaster = new THREE.Raycaster();
let pressed = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointerdown', ({ clientX, clientY }) => { pressed = { x: clientX, y: clientY }; });
renderer.domElement.addEventListener('click', (event) => {
  const dragged = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 5; // 화면을 돌린 것
  if (!model || dragged) return;
  raycaster.setFromCamera(new THREE.Vector2((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2), camera);
  const [hit] = raycaster.intersectObject(model, true);
  const number = hit?.instanceId === undefined ? '' : `, 묶음 안 ${hit.instanceId + 1}번째`;
  text('picked', hit ? `${hit.object.name || '이름 없음'}${number}` : '없음');
});

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  draw();
}
addEventListener('resize', resize);
controls.addEventListener('change', draw);
const select = document.getElementById('step');
select.addEventListener('change', () => show(select.value));
resize();
show(select.value);
window.example = { renderer, get model() { return model; } }; // 콘솔에서 값을 볼 때 쓴다
