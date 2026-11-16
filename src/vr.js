import './style.css';

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {VRButton} from 'three/addons/webxr/VRButton.js';
import {XRControllerModelFactory} from 'three/addons/webxr/XRControllerModelFactory.js';

const base = import.meta.env.BASE_URL;

// landscape and water stay in the world, they are not grabbable
const noGrab = ['Landscape', 'River'];

let camera;
let scene;
let renderer;
let controls;

let controller1, controller2;
let controllerGrip1, controllerGrip2;
let raycaster;
const intersected = [];
const tempMatrix = new THREE.Matrix4();
let group;

init();

function init() {
  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    300
  );
  camera.position.set(8, 4, 10);

  renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  document.body.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1, 0);
  controls.update();

  scene.add(new THREE.AxesHelper(2));

  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(18, 28, 12);
  sun.castShadow = true;
  sun.shadow.camera.left = -30;
  sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30;
  sun.shadow.camera.bottom = -30;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 80;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  scene.add(sun);
  scene.add(sun.target);

  group = new THREE.Group();
  scene.add(group);

  new RGBELoader().load(base + 'models/sky.hdr', function (texture) {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = texture;
    scene.environment = texture;
  });

  const loader = new GLTFLoader();
  loader.load(base + 'models/lowpoly-world.glb', function (gltf) {
    const world = gltf.scene;
    world.traverse(function (node) {
      if (node.material) {
        node.material.side = THREE.DoubleSide;
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    group.add(world);
  });

  initVR();

  window.addEventListener('resize', onWindowResize);
  renderer.setAnimationLoop(animate);
}

function initVR() {
  document.body.appendChild(VRButton.createButton(renderer));
  renderer.xr.enabled = true;

  controller1 = renderer.xr.getController(0);
  controller1.addEventListener('selectstart', onSelectStart);
  controller1.addEventListener('selectend', onSelectEnd);
  scene.add(controller1);

  controller2 = renderer.xr.getController(1);
  controller2.addEventListener('selectstart', onSelectStart);
  controller2.addEventListener('selectend', onSelectEnd);
  scene.add(controller2);

  const factory = new XRControllerModelFactory();

  controllerGrip1 = renderer.xr.getControllerGrip(0);
  controllerGrip1.add(factory.createControllerModel(controllerGrip1));
  scene.add(controllerGrip1);

  // own model on the second hand, instead of the default controller
  controllerGrip2 = renderer.xr.getControllerGrip(1);
  controllerGrip2.add(makeGrabber());
  scene.add(controllerGrip2);

  const lineGeom = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -1),
  ]);
  const line = new THREE.Line(lineGeom);
  line.scale.z = 5;
  controller1.add(line.clone());
  controller2.add(line.clone());

  raycaster = new THREE.Raycaster();
}

// a small tool made from basic shapes, about the size of a hand
function makeGrabber() {
  const tool = new THREE.Group();
  const handleMat = new THREE.MeshStandardMaterial({color: 0x333333});
  const headMat = new THREE.MeshStandardMaterial({color: 0xc4552a});

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.12, 8),
    handleMat
  );
  handle.rotation.x = Math.PI / 2;
  handle.position.z = -0.04;
  tool.add(handle);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.06), headMat);
  head.position.z = -0.11;
  tool.add(head);

  return tool;
}

function canGrab(object) {
  if (noGrab.includes(object.name)) {
    return false;
  }
  return object.material && object.material.emissive;
}

function onSelectStart(event) {
  const controller = event.target;
  const hits = getIntersections(controller);
  if (hits.length === 0) {
    return;
  }

  const object = hits[0].object;
  if (!canGrab(object)) {
    return;
  }

  object.material.emissive.b = 1;
  controller.attach(object);
  controller.userData.selected = object;
}

function onSelectEnd(event) {
  const controller = event.target;
  if (controller.userData.selected === undefined) {
    return;
  }

  const object = controller.userData.selected;
  object.material.emissive.b = 0;
  group.attach(object);
  controller.userData.selected = undefined;
}

function getIntersections(controller) {
  controller.updateMatrixWorld();
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
  return raycaster.intersectObjects(group.children, true);
}

function intersectObjects(controller) {
  if (controller.userData.selected !== undefined) {
    return;
  }

  const hits = getIntersections(controller);
  if (hits.length === 0) {
    return;
  }

  const object = hits[0].object;
  if (!canGrab(object)) {
    return;
  }

  object.material.emissive.r = 1;
  intersected.push(object);
}

function cleanIntersected() {
  while (intersected.length) {
    const object = intersected.pop();
    object.material.emissive.r = 0;
  }
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  cleanIntersected();
  intersectObjects(controller1);
  intersectObjects(controller2);
  controls.update();
  renderer.render(scene, camera);
}
