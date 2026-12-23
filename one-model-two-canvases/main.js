import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const TARGET = '설비-08';

/** 만들어 낸 공장. GLB를 읽었을 때 받는 scene과 같은 Object3D 묶음이다. */
function createFactory() {
  const factory = new THREE.Group();
  for (let i = 0; i < 30; i++) {
    const height = 1 + (i % 4) * 0.6;
    const machine = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, height, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x8fb3e0 }),
    );
    machine.name = `설비-${String(i + 1).padStart(2, '0')}`;
    machine.position.set((i % 6) * 2.4 - 6, height / 2, Math.floor(i / 6) * 2.4 - 4.8);
    factory.add(machine);
  }
  return factory;
}

function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x16243a);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(5, 10, 6);
  scene.add(new THREE.AmbientLight(0xffffff, 1), sun, new THREE.GridHelper(20, 20, 0x3b5378, 0x263a58));
  return scene;
}

function createCamera(x, y, z) {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(x, y, z);
  camera.lookAt(0, 0, 0);
  return camera;
}

const cameras = { main: createCamera(9, 8, 13), mini: createCamera(0, 22, 0.01) };
let view;

function show(way) {
  view?.renderers.forEach((renderer) => renderer.dispose());
  const factory = createFactory();
  const main = createScene();
  const mini = createScene();

  main.add(factory);
  if (way === 'same') mini.add(factory); // 부모가 mini로 바뀌면서 main에서 빠진다
  if (way === 'clone' || way === 'material') {
    const copy = factory.clone(); // Object3D만 새로 만들고 도형과 재질은 함께 쓴다
    if (way === 'material') copy.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
    mini.add(copy);
  }

  const one = way === 'scissor';
  document.body.classList.toggle('one', one);
  const canvases = one ? [$('main')] : [$('main'), $('mini')];
  view = { way, scenes: { main, mini: one ? main : mini }, renderers: canvases.map((canvas) => rendererOf(canvas)) };
  document.querySelectorAll('[data-way]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.way === way));
  render();
}

const cache = new Map();
/** 캔버스마다 렌더러가 따로 있고, 렌더러마다 GPU에 도형을 따로 올린다. */
function rendererOf(canvas) {
  const fresh = canvas.cloneNode(); // WebGL 연결을 새로 받아 숫자를 처음부터 센다
  canvas.replaceWith(fresh);
  cache.get(canvas.id)?.forceContextLoss();
  const renderer = new THREE.WebGLRenderer({ canvas: fresh, antialias: true });
  cache.set(canvas.id, renderer);
  return renderer;
}

function draw(renderer, scene, camera, x, y, width, height) {
  renderer.setViewport(x, y, width, height);
  renderer.setScissor(x, y, width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}

function render() {
  const { scenes, renderers, way } = view;
  for (const renderer of renderers) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(renderer.domElement.clientWidth, renderer.domElement.clientHeight, false);
    renderer.setScissorTest(true);
  }
  const size = (r) => [r.domElement.clientWidth, r.domElement.clientHeight];
  const [width, height] = size(renderers[0]);
  draw(renderers[0], scenes.main, cameras.main, 0, 0, width, height);
  if (way === 'scissor') {
    const side = Math.round(height * 0.4);
    draw(renderers[0], scenes.main, cameras.mini, width - side - 12, 12, side, side);
  } else {
    draw(renderers[1], scenes.mini, cameras.mini, 0, 0, ...size(renderers[1]));
  }
  report();
}

function report() {
  const machines = (scene) => { let n = 0; scene.traverse((o) => { if (o.name.startsWith('설비-')) n++; }); return n; };
  const color = (scene) => { const m = scene.getObjectByName(TARGET); return m ? `#${m.material.color.getHexString()}` : '없음'; };
  const { scenes, renderers } = view;
  $('mainCount').textContent = machines(scenes.main);
  $('miniCount').textContent = machines(scenes.mini);
  $('mainColor').textContent = color(scenes.main);
  $('miniColor').textContent = color(scenes.mini);
  $('mainGeo').textContent = renderers[0].info.memory.geometries;
  $('miniGeo').textContent = renderers[1]?.info.memory.geometries ?? '본 화면 것을 같이 씀';
}

document.querySelectorAll('[data-way]').forEach((b) => b.addEventListener('click', () => show(b.dataset.way)));
$('paint').addEventListener('click', () => {
  view.scenes.mini.getObjectByName(TARGET).material.color.set(0xff5a4d);
  render();
});
addEventListener('resize', render);
show('same');
