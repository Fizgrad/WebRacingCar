# Rally Dream

Minimalist dreamcore 3D browser racing simulator built with **Babylon.js**, **Vite**, **TypeScript**, and **Rapier** physics.

## Features

- Procedural snow ridges, layered drifting clouds and pastel haze across a dreamcore landscape
- Floating doors, impossible stairways, memory shards, stone circles and giant roadside figures
- Track-bound memory encounters: portals, empty pools, playgrounds, repeated houses, and bus stops
- Four slowly shifting atmosphere chapters with event-triggered dream captions
- Brief landmark signal interruptions on Endless Highway, with the ambient fracture loop disabled
- Level chase camera with a fixed field of view, smooth yaw and portrait framing
- Contoured car bodies, model-specific wheels, reactive lights and headlight pools at dusk
- Weathered asphalt, worn markings, gravel shoulders, fading tire tracks and adaptive driving resolution
- Raycast-suspension vehicle physics
- Selectable cars:
  - Apex RS
  - Retro Wedge
  - V10 Strada
- Built-in tracks:
  - Infinite Straight
  - Speedway Oval
  - Endless Highway
- Custom track keypoint editor
- Procedural endless track streaming
- Car-centered speed-scaling minimap
- Procedural engine and tire-slip audio
- Two selectable original 8-bit dream-radio loops, synthesized at runtime
- Mobile touch controls:
  - screen gas/brake buttons
  - tilt steering via device orientation
- Instanced roadside scenery: trees, wildflowers, reed-lined ponds, farmhouses and water towers

## Stack

- Runtime: Babylon.js (`@babylonjs/core`)
- Physics: Rapier (`@dimforge/rapier3d-compat`)
- Tooling: Vite + TypeScript
- Package manager: npm

## Setup

```bash
npm install
npm run dev
```

Open the dev server URL shown by Vite.

## Scripts

```bash
npm run dev        # start Vite dev server
npm run typecheck  # TypeScript check only
npm run lint       # ESLint over src/**/*.ts
npm run build      # typecheck + production build
npm run preview    # serve production build
```

Before considering changes complete, run:

```bash
npm run typecheck && npm run lint && npm run build
```

## Controls

### Desktop

- `W` / `ArrowUp`: throttle
- `S` / `ArrowDown`: brake, then reverse once stopped
- `A/D` / `ArrowLeft/ArrowRight`: steer
- `Space`: handbrake
- `R`: reset to start
- `T`: back to menu
- `M`: play / pause the dream radio
- `Enter`: start driving from custom track editor
- `Esc`: leave track editor

### Mobile

- Tilt phone left/right to steer
- Right button: gas
- Left button: brake / reverse
- Top-right button: menu

For Android/Samsung device orientation, test through a secure context. `http://<LAN-IP>:5173` may block motion sensors in Chrome. Use HTTPS, localhost tunneling, or a trusted local setup.

## Custom Track Mode

Choose **Custom — Draw Your Own** to open the top-down keypoint editor.

- Click empty ground to add key points.
- Drag existing points to reshape the route.
- Green point = start, red point = end, blue points = intermediate controls.
- Use the curve smoothness slider to move between straighter connections and smoother arc-like bends.
- Use the mouse wheel to zoom; the side panel shows the approximate view scale.
- Click **Start driving** or press `Enter` when the route is ready.

The final path is still processed by the track builder: high-curvature regions are smoothed, unsafe corners are rounded, the road ribbon is generated from centerline normals, and Rapier trimesh colliders are created.

## Project Layout

```text
src/
  main.ts              # bootstrap, menu, mode switching, render loop
  game/                # input, camera, minimap, audio, car previews
  physics/             # Rapier world and fixed timestep
  render/              # Babylon scene, sky, palette
  track/               # track builder, designer, endless generator/streamer
  vehicle/             # car specs and raycast vehicle physics
  world/               # vegetation, terrain features, endless scenery props
```

## Notes

- Babylon scene uses `scene.useRightHandedSystem = true` to match Rapier.
- Rapier forces are persistent; vehicle update resets forces/torques before applying new ones each frame.
- Visual style intentionally avoids heavy assets, PBR materials, HDR, skyboxes, and postprocessing.
- The `NØP SIGNAL` and `ARE YOU LOST?` radio presets are original in-game chiptune compositions. They evoke the requested moods without embedding or reproducing third-party recordings or melodies.
- All music is made with the Web Audio API, so there are no audio files to host and playback begins only after a browser-approved user gesture.
- Do not commit `dist/`, `node_modules/`, or Vite cache output.
