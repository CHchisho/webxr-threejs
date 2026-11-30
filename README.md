# Three.js course scenes

## Snowman

Open `snowman.html` (`npm run dev`, then `/snowman.html`). The site root is `final.html`.

- Spheres, a cone and cylinders
- Phong, Lambert and Standard materials
- Ambient, directional and point lights
- Axis helper and OrbitControls

## Low poly world

Open `world.html` (for example `http://localhost:5173/world.html`).

- Grid deformed into hills and a river, then a Decimate modifier
- Painted ground texture (green, sand, rock) and a blue water plane
- Low poly trees (cylinder + cone) and a few rock meshes, in metres
- GLTFLoader for the model
- An HDR environment map (`public/models/sky.hdr`, Poly Haven, CC0) used as background and lighting
- Axis helper and OrbitControls

## VR grab

Open `vr.html` (for example `http://localhost:5173/vr.html`).

- Two controllers and a pointer line. The second hand uses a small tool made from a cylinder and a box
- Squeeze / select grabs a tree or a rock and lets it go back into the scene
- Landscape and river are not grabbable
- Directional light with shadows

## Model viewer (AR)

Open `ar.html` (for example `http://localhost:5173/ar.html`).

- `<model-viewer>` loads `public/models/amg-gt.glb` (Mercedes-AMG GT Black Series)
- Hotspots on the nose, the front wheel and the cabin
- Paint variants Black and Red (`KHR_materials_variants`)
- AR button from model-viewer

## Physics and teleport

Open `physics.html` (for example `http://localhost:5173/physics.html`).

- Rapier physics. Four crates fall and rest on the ground
- The floor is the landscape mesh from `lowpoly-world.glb`, not a box collider
- Click the ground to teleport the camera. In VR, release the trigger while the pointer hits the ground
- A blue ring shows the teleport spot

## Campsite (final project)

Open `camp.html` (for example `http://localhost:5173/camp.html`).

- New landscape from `blender/campsite.blend`: flat camp, hills at the edge, no water
- Tent, trees, campfire, barrels, crates, a ball, a log and a ramp
- The AMG model is parked on the dirt pad and blocks the props with a box collider
- Rapier: crates are stacked, the ball bounces, the ramp is slippery, the log can roll
- In VR, grab a prop and release it to throw. Click the ground to teleport

## Course demo

Open the site root (`http://localhost:5173/`). That address serves `final.html` directly.

- Model-viewer with the AMG GT, hotspots and the Black / Red paint
- A link to the VR world (`vr.html`), where the VR button starts the headset view
- Screenshots and links for the snowman, the low poly world and the physics scene

## Scripts

```bash
npm install
npm run dev
npm run build
```
