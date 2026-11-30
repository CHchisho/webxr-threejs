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
const props = [];
const feet = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
let pointerDown = false;
let yaw = 0;
let turnReady = true;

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
  camera.position.set(14, 8, 16);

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
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));

  const sun = new THREE.DirectionalLight(0xfff2dd, 1.3);
  sun.position.set(12, 20, 8);
  scene.add(sun);

  new RGBELoader().load(base + 'models/sky.hdr', function (texture) {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = texture;
    scene.environment = texture;
  });

  marker = new THREE.Mesh(
    new THREE.RingGeometry(0.25, 0.4, 24),
    new THREE.MeshBasicMaterial({color: 0xffcc66, side: THREE.DoubleSide})
  );
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  raycaster = new THREE.Raycaster();
  setupControllers();

  renderer.xr.addEventListener('sessionstart', function () {
    baseReferenceSpace = renderer.xr.getReferenceSpace();
    controls.enabled = false;
    feet.set(0, 0, 0);
    yaw = 0;
  });

  renderer.xr.addEventListener('sessionend', function () {
    controls.enabled = true;
  });

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('resize', onWindowResize);

  loadCamp();
  renderer.setAnimationLoop(animate);
}

function setupControllers() {
  controller1 = renderer.xr.getController(0);
  controller1.addEventListener('selectstart', onSelectStart);
  controller1.addEventListener('selectend', onSelectEnd);
  scene.add(controller1);

  controller2 = renderer.xr.getController(1);
  controller2.addEventListener('selectstart', onSelectStart);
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

function loadCamp() {
  const loader = new GLTFLoader();
  loader.load(base + 'models/campsite.glb', function (gltf) {
    scene.add(gltf.scene);

    // A Blender object with several materials arrives as a Group of meshes,
    // so work with the top-level nodes, not with every mesh.
    gltf.scene.children.slice().forEach(function (node) {
      if (node.name === 'Landscape') {
        floor = node;
        addTrimesh(node, 0.9);
      } else if (node.name === 'Ramp') {
        addTrimesh(node, 0.2);
      } else if (node.name === 'Flame') {
        const light = new THREE.PointLight(0xff7722, 8, 8);
        node.getWorldPosition(light.position);
        scene.add(light);
      } else if (isProp(node.name)) {
        addProp(node);
      }
    });

    loadCar();
  });
}

function isProp(name) {
  return (
    name.startsWith('Barrel') ||
    name.startsWith('Crate') ||
    name === 'Ball' ||
    name === 'Log'
  );
}

function addTrimesh(node, friction) {
  node.updateWorldMatrix(true, true);
  node.traverse(function (mesh) {
    if (mesh.isMesh) {
      addTrimeshPart(mesh, friction);
    }
  });
}

function addTrimeshPart(mesh, friction) {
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
  const desc = RAPIER.ColliderDesc.trimesh(vertices, indices);
  desc.setFriction(friction);
  world.createCollider(desc, body);
}

// Own meshes get a simple collider that matches the shape, not a box for everything.
function addProp(mesh) {
  scene.attach(mesh);
  const box = new THREE.Box3();
  mesh.traverse(function (part) {
    if (part.isMesh) {
      part.geometry.computeBoundingBox();
      const partBox = part.geometry.boundingBox.clone();
      if (part !== mesh) {
        partBox.applyMatrix4(part.matrix);
      }
      box.union(partBox);
    }
  });
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = new THREE.Vector3();
  mesh.getWorldScale(scale);
  size.multiply(scale);

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  mesh.getWorldPosition(pos);
  mesh.getWorldQuaternion(quat);

  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation({
      x: quat.x,
      y: quat.y,
      z: quat.z,
      w: quat.w,
    })
  );

  let desc;
  if (mesh.name.startsWith('Barrel') || mesh.name === 'Log') {
    // cylinder axis is local Y; the body rotation lays the log on its side
    desc = RAPIER.ColliderDesc.cylinder(size.y / 2, Math.max(size.x, size.z) / 2);
  } else if (mesh.name === 'Ball') {
    desc = RAPIER.ColliderDesc.ball(size.x / 2);
    desc.setRestitution(0.45);
  } else {
    desc = RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2);
  }
  desc.setFriction(0.6);
  world.createCollider(desc, body);

  props.push({
    mesh: mesh,
    body: body,
    held: false,
    prev: pos.clone(),
    older: pos.clone(),
  });
}

function loadCar() {
  const loader = new GLTFLoader();
  loader.load(base + 'models/amg-gt.glb', function (gltf) {
    const car = gltf.scene;
    car.scale.setScalar(100);
    car.position.set(7, 0, 1);
    scene.add(car);
    car.updateWorldMatrix(true, true);

    const box = new THREE.Box3().setFromObject(car);
    car.position.y += -box.min.y;
    car.updateWorldMatrix(true, true);

    const fitted = new THREE.Box3().setFromObject(car);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    fitted.getSize(size);
    fitted.getCenter(center);

    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(center.x, center.y, center.z)
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2),
      body
    );
  });
}

function onPointerMove(event) {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
}

function onPointerDown() {
  pointerDown = true;
}

function onSelectStart(event) {
  const controller = event.target;
  const hit = propHit(controller);
  if (!hit) {
    return;
  }
  const item = props.find(function (entry) {
    let node = hit.object;
    while (node && node !== entry.mesh) {
      node = node.parent;
    }
    return node === entry.mesh;
  });
  if (!item || item.held) {
    return;
  }
  item.held = true;
  item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
  controller.attach(item.mesh);
  controller.userData.held = item;
  controller.getWorldPosition(item.prev);
}

function onSelectEnd(event) {
  const controller = event.target;
  const item = controller.userData.held;
  if (!item) {
    const ground = floorHitFromController(controller);
    if (ground) {
      teleportTo(ground.point);
    }
    return;
  }

  scene.attach(item.mesh);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  item.mesh.getWorldPosition(pos);
  item.mesh.getWorldQuaternion(quat);
  item.body.setTranslation({x: pos.x, y: pos.y, z: pos.z}, true);
  item.body.setRotation({x: quat.x, y: quat.y, z: quat.z, w: quat.w}, true);
  item.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);

  const vel = new THREE.Vector3().subVectors(pos, item.older);
  vel.multiplyScalar(4);
  item.body.setLinvel({x: vel.x, y: vel.y, z: vel.z}, true);
  item.held = false;
  controller.userData.held = null;
}

function propHit(controller) {
  if (props.length === 0) {
    return null;
  }
  aimFromController(controller);
  const meshes = props.map(function (item) {
    return item.mesh;
  });
  const hits = raycaster.intersectObjects(meshes, true);
  return hits.length ? hits[0] : null;
}

function aimFromController(controller) {
  const tempMatrix = new THREE.Matrix4();
  controller.updateMatrixWorld();
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
}

function floorHitFromController(controller) {
  if (!floor) {
    return null;
  }
  aimFromController(controller);
  const hits = raycaster.intersectObject(floor, false);
  return hits.length ? hits[0] : null;
}

function floorHitFromCamera() {
  if (!floor) {
    return null;
  }
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObject(floor, false);
  return hits.length ? hits[0] : null;
}

function teleportTo(point) {
  if (renderer.xr.isPresenting && baseReferenceSpace) {
    feet.copy(point);
    applyPlayerSpace();
    return;
  }

  camera.position.set(point.x, point.y + 1.7, point.z + 4);
  controls.target.set(point.x, point.y + 1, point.z);
  controls.update();
}

// Feet stay on the ground, and yaw turns the whole view, not only the head.
function applyPlayerSpace() {
  const turn = new THREE.Quaternion().setFromAxisAngle(up, yaw);
  const shifted = feet.clone().applyQuaternion(turn);
  const transform = new XRRigidTransform(
    {x: -shifted.x, y: -shifted.y, z: -shifted.z, w: 1},
    {x: turn.x, y: turn.y, z: turn.z, w: turn.w}
  );
  renderer.xr.setReferenceSpace(
    baseReferenceSpace.getOffsetReferenceSpace(transform)
  );
}

function pollTurn() {
  const session = renderer.xr.getSession();
  if (!session) {
    return;
  }

  let stick = 0;
  for (const source of session.inputSources) {
    const pad = source.gamepad;
    if (!pad || pad.axes.length === 0) {
      continue;
    }
    let axis = pad.axes[0] || 0;
    if (pad.axes.length > 2 && Math.abs(pad.axes[2]) > Math.abs(axis)) {
      axis = pad.axes[2];
    }
    if (Math.abs(axis) > Math.abs(stick)) {
      stick = axis;
    }
  }

  if (Math.abs(stick) < 0.6) {
    turnReady = true;
    return;
  }
  if (!turnReady) {
    return;
  }

  turnReady = false;
  yaw += stick > 0 ? -Math.PI / 6 : Math.PI / 6;
  applyPlayerSpace();
}

function updateVrMarker() {
  marker.visible = false;
  const hands = [controller1, controller2];
  for (let i = 0; i < hands.length; i++) {
    if (hands[i].userData.held) {
      continue;
    }
    const hit = floorHitFromController(hands[i]);
    if (!hit) {
      continue;
    }
    marker.visible = true;
    marker.position.copy(hit.point);
    marker.position.y += 0.05;
    return;
  }
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  world.step();

  for (let i = 0; i < props.length; i++) {
    const item = props[i];
    if (item.held) {
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      item.mesh.getWorldPosition(pos);
      item.mesh.getWorldQuaternion(quat);
      item.body.setNextKinematicTranslation({x: pos.x, y: pos.y, z: pos.z});
      item.body.setNextKinematicRotation({
        x: quat.x,
        y: quat.y,
        z: quat.z,
        w: quat.w,
      });
      item.older.copy(item.prev);
      item.prev.copy(pos);
      continue;
    }

    const t = item.body.translation();
    const r = item.body.rotation();
    item.mesh.position.set(t.x, t.y, t.z);
    item.mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }

  if (renderer.xr.isPresenting) {
    pollTurn();
    updateVrMarker();
  } else {
    const hit = floorHitFromCamera();
    if (hit) {
      marker.visible = true;
      marker.position.copy(hit.point);
      marker.position.y += 0.05;
    } else {
      marker.visible = false;
    }
    if (pointerDown && hit) {
      teleportTo(hit.point);
    }
  }
  pointerDown = false;

  controls.update();
  renderer.render(scene, camera);
}
