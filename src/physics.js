import './style.css';

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {VRButton} from 'three/addons/webxr/VRButton.js';
import RAPIER from '@dimforge/rapier3d-compat';

const base = import.meta.env.BASE_URL;

let camera;
let scene;
let renderer;
let controls;
let world;
let floor;
let marker;
let controller1;
let controller2;
let raycaster;
let baseReferenceSpace;

const mouse = new THREE.Vector2();
const bodies = [];
let pointerDown = false;

init();

async function init() {
  await RAPIER.init();
  world = new RAPIER.World({x: 0, y: -9.81, z: 0});

  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    300
  );
  camera.position.set(12, 8, 16);

  renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  document.body.appendChild(renderer.domElement);
  document.body.appendChild(VRButton.createButton(renderer));

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1, 0);
  controls.update();

  scene.add(new THREE.AxesHelper(2));

  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(16, 24, 10);
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));

  new RGBELoader().load(base + 'models/sky.hdr', function (texture) {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = texture;
    scene.environment = texture;
  });

  marker = new THREE.Mesh(
    new THREE.RingGeometry(0.25, 0.4, 24),
    new THREE.MeshBasicMaterial({
      color: 0x33ccff,
      side: THREE.DoubleSide,
    })
  );
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  raycaster = new THREE.Raycaster();
  setupControllers();
  addCrates();
  loadFloor();

  renderer.xr.addEventListener('sessionstart', function () {
    baseReferenceSpace = renderer.xr.getReferenceSpace();
  });

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('resize', onWindowResize);

  renderer.setAnimationLoop(animate);
}

function setupControllers() {
  controller1 = renderer.xr.getController(0);
  controller1.addEventListener('selectend', onSelectEnd);
  scene.add(controller1);

  controller2 = renderer.xr.getController(1);
  controller2.addEventListener('selectend', onSelectEnd);
  scene.add(controller2);

  const lineGeom = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -1),
  ]);
  const line = new THREE.Line(lineGeom);
  line.scale.z = 8;
  controller1.add(line.clone());
  controller2.add(line.clone());
}

function addCrates() {
  const colors = [0xc4552a, 0x3a7bd5, 0xe0c15a, 0x4caf7d];
  const spots = [
    [-4, 8, -2],
    [3, 10, 4],
    [0, 12, -6],
    [6, 9, 1],
  ];

  for (let i = 0; i < spots.length; i++) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.8, 0.8),
      new THREE.MeshStandardMaterial({color: colors[i]})
    );
    mesh.position.set(spots[i][0], spots[i][1], spots[i][2]);
    mesh.castShadow = true;
    scene.add(mesh);

    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(
        spots[i][0],
        spots[i][1],
        spots[i][2]
      )
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.4, 0.4, 0.4), body);
    bodies.push({mesh: mesh, body: body});
  }
}

function loadFloor() {
  const loader = new GLTFLoader();
  loader.load(base + 'models/lowpoly-world.glb', function (gltf) {
    scene.add(gltf.scene);

    gltf.scene.traverse(function (node) {
      if (node.name === 'Landscape' && node.isMesh) {
        floor = node;
        addFloorCollider(node);
      }
    });
  });
}

// the course example uses a box. this uses the landscape mesh instead.
function addFloorCollider(mesh) {
  mesh.updateWorldMatrix(true, false);
  const geom = mesh.geometry.clone();
  geom.applyMatrix4(mesh.matrixWorld);

  const vertices = new Float32Array(geom.attributes.position.array);
  let indices;
  if (geom.index) {
    indices = new Uint32Array(geom.index.array);
  } else {
    indices = new Uint32Array(vertices.length / 3);
    for (let i = 0; i < indices.length; i++) {
      indices[i] = i;
    }
  }

  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices), body);
}

function onPointerMove(event) {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
}

function onPointerDown() {
  pointerDown = true;
}

function onSelectEnd(event) {
  const hit = floorHitFromController(event.target);
  if (hit) {
    teleportTo(hit.point);
  }
}

function floorHitFromCamera() {
  if (!floor) {
    return null;
  }
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObject(floor, false);
  return hits.length ? hits[0] : null;
}

function floorHitFromController(controller) {
  if (!floor) {
    return null;
  }
  const tempMatrix = new THREE.Matrix4();
  controller.updateMatrixWorld();
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
  const hits = raycaster.intersectObject(floor, false);
  return hits.length ? hits[0] : null;
}

function showMarker(hit) {
  if (!hit) {
    marker.visible = false;
    return;
  }
  marker.visible = true;
  marker.position.copy(hit.point);
  marker.position.y += 0.05;
}

function teleportTo(point) {
  if (renderer.xr.isPresenting && baseReferenceSpace) {
    const offset = new XRRigidTransform(
      {x: -point.x, y: -point.y, z: -point.z, w: 1},
      {x: 0, y: 0, z: 0, w: 1}
    );
    renderer.xr.setReferenceSpace(
      baseReferenceSpace.getOffsetReferenceSpace(offset)
    );
    return;
  }

  camera.position.set(point.x, point.y + 1.7, point.z + 4);
  controls.target.set(point.x, point.y + 1, point.z);
  controls.update();
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  world.step();

  for (let i = 0; i < bodies.length; i++) {
    const t = bodies[i].body.translation();
    const r = bodies[i].body.rotation();
    bodies[i].mesh.position.set(t.x, t.y, t.z);
    bodies[i].mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }

  if (!renderer.xr.isPresenting) {
    const hit = floorHitFromCamera();
    showMarker(hit);
    if (pointerDown && hit) {
      teleportTo(hit.point);
    }
  }
  pointerDown = false;

  controls.update();
  renderer.render(scene, camera);
}
