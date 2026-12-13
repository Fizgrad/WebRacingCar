# Rally Dream

Minimalist dreamcore 3D browser racing simulator built with **Babylon.js**, **Vite**, **TypeScript**, and **Rapier** physics.

## Features

- Two live environments for every car and route: **山野** (the original valley) and **旧县城** (the old county town)
- Procedural snow ridges, layered drifting clouds and pastel haze across a dreamcore landscape
- A moon low behind the clouds, drifting ground fog and a door into a different time of day
- Floating tenements, railway platforms with backwards clocks, stone circles and giant roadside figures
- Track-bound memory encounters: portals, empty pools, playgrounds, repeated houses, and bus stops
- [110 additional roadside scenes](docs/relics.md), shuffled without replacement; reset keeps the current layout
- Rolling roads and meadows share their height profile with the tyres, props and shadows
- Solid scenery with open passages and a chase camera that retracts at obstructions
- Physics-driven crashes, deforming bodywork, breakaway scenery and a vehicle condition gauge
- Four slowly shifting atmosphere chapters with event-triggered dream captions
- Clear driving instruments and readable story captions, without timed glitches or full-screen corruption
- Live sunset car selection, a compact radio and a lap display for closed courses
- Furnished roadside memories, with weathered surfaces, projected shadows and animated details
- Level chase camera with a fixed field of view, smooth yaw and portrait framing
- Contoured car bodies, model-specific wheels, reactive lights and headlight pools at dusk
- Weathered asphalt, worn markings, gravel shoulders, fading tire tracks and adaptive driving resolution
- Four load-sensitive raycast tyres, progressive brakes and speed-sensitive steering
- Automatic gearboxes with a live gear / rev display, different engine notes and ratios per car
- Surface-specific handling: less grip, higher resistance and dust on the grass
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
- Crank-synchronous engine sound, gear changes, wind, tyre scrub and per-wheel surface sound
- Three original dream-radio scores with stereo room echoes and light tape drift
- Positional sound from fluorescent corridors, pools, ancient sites and empty stations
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

For a WebGL precision check, append `scripts/precision.html` to the dev server base URL. It renders the same shop at the start and at 1, 5, 10, 50 and 100 km with a fixed viewing angle and lighting. A passing result means no significant depth flicker appeared from changing the world offset alone.

## Choose a setting

Click **山野** or **旧县城** on either menu screen, or use `←` / `→`. The preview changes immediately without resetting your car or route selection. The game starts in the valley on first use and remembers the latest setting locally when storage is available. Press `T` during a drive to return to the menu.

**旧县城** takes place in fictional Huichuan, 1997. Pass shuttered shops, the cinema and bus station, a textile mill, tiled houses, a partly demolished block and an empty morning market. Watch the shop signs and lamps change with the light. The buildings, lettering and road wear are generated locally. Streets follow the straight, oval, endless highway or your own drawing; the editor itself stays clear.

## Scripts

```bash
npm run dev        # start Vite dev server
npm run typecheck  # TypeScript check only
npm run lint       # ESLint over src/**/*.ts
npm run test:handling # deterministic Rapier tests for all three cars, without a browser
npm run test:scenery # both settings: impacts, clearance, streaming, reset and cleanup
npm run build      # typecheck + production build
npm run preview    # serve production build
```

Before considering changes complete, run:

```bash
npm run typecheck && npm run lint && npm run build
```

## Crashes and restarting

Rapier resolves collisions at a fixed 60 Hz. The car loses condition (车况) based on contact impulse and the change in velocity, not its speedometer reading. A glancing scrape can be harmless where a head-on stop would end the run. Dents and power loss accumulate. At 0% the engine cuts out, driving inputs are disabled and the lap timer stops. The wreck and debris can still slide or tumble.

Road markers, wire fences, drums, hay bales and street furniture can be knocked aside. A hard hit can break a billboard or sheet-metal fence into separate pieces. Market crates can fall off their stall, and parked vans and buses can be pushed. Buildings, large trees and concrete barriers remain solid. On fixed routes, a cleared obstacle stays cleared on later laps, even when its debris has been unloaded.

Press `R`, use the top face button on a gamepad, or tap **重新开始** to return to the start with full condition and restore the scenery. Use `T` or **返回菜单** to choose a different run.

## Controls

### Desktop

- In the menu use `↑` / `↓` to browse, `←` / `→` to change settings, `Enter` to select, and `Esc` to change car. You can also click any option.
- `W` / `ArrowUp`: throttle
- `S` / `ArrowDown`: brake, then reverse once stopped
- `A/D` / `ArrowLeft/ArrowRight`: steer
- `Space`: handbrake
- `R`: reset to start
- `T`: back to menu
- `M`: play / pause the dream radio
- Use the waveform button to adjust music and effects separately. The levels are kept in your browser.
- `Enter`: start driving from custom track editor
- `Esc`: leave track editor

### Standard gamepad (during a drive)

- Left stick: steer; right / left trigger: throttle and brake / reverse
- Bottom face button (A / Cross): handbrake; top face button (Y / Triangle): reset
- Press a button after focusing the game so the browser can detect the controller.

**Cornering:** Brake before the bend. For a slide, turn in and tap the handbrake for
about half a second, then keep some throttle on. Ease off the steering or briefly
countersteer to straighten up. The chase camera looks toward the exit without rolling.

### Mobile

- Left: steering arrows and handbrake (手刹)
- Right: accelerate (油门) or brake / reverse (刹车 / 倒车)
- Top right: enable tilt steering (重力), restart (重开) or return to the menu (菜单)

For Android/Samsung device orientation, test through a secure context. `http://<LAN-IP>:5173` may block motion sensors in Chrome. Use HTTPS, localhost tunneling, or a trusted local setup.

## Custom Track Mode

Choose **绘制记忆 / Track Editor** to open the top-down keypoint editor.

- Click empty ground to add key points.
- Drag existing points to reshape the route.
- Green point = start, red point = end, blue points = intermediate controls.
- Use the curve smoothness slider to move between straighter connections and smoother arc-like bends.
- Use the mouse wheel to zoom. The panel shows the point count and estimated route length. Closed loops need at least three points.
- Click **开始驾驶** or press `Enter` when the route is ready.

The fog-free grid previews the 8 m road without spawning obstacles. Scenery is added only after you accept a valid route. Each placement is checked against the whole road, including intersections, the start apron and the seam of a closed loop.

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
- The radio plays three original scores: 午后失物 (felt piano), 泳池潮汐 (glass in 5/4) and 昨日末班 (music box in 3/4). Choose a title on the radio to change the score. Passing a landmark changes the sound of the room, not the tempo of the piece.
- All music is made with the Web Audio API, so there are no audio files to host and playback begins only after a browser-approved user gesture.
- Do not commit `dist/`, `node_modules/`, or Vite cache output.
