# Three.js course scenes

## Snowman

Open `index.html` (`npm run dev`, then the site root).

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

## Scripts

```bash
npm install
npm run dev
npm run build
```
