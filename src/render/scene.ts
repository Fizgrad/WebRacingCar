import {
  Engine,
  Scene,
  Color3,
  HemisphericLight,
  DirectionalLight,
  Vector3,
} from "../babylon";
import { palette } from "./palette";
import { Daylight } from "./daylight";
import { createNoise } from "./noise";
import { createLandscape } from "./landscape";
import { grassPatch } from "../world/foliage";
import { grassSurface } from "../world/terrain";

export type Setting = "valley" | "county";

export interface RenderContext {
  setting: Setting;
  engine: Engine;
  scene: Scene;
  daylight: Daylight;
  landscape: ReturnType<typeof createLandscape>;
  grass: ReturnType<typeof grassPatch>;
}

export function createRenderContext(canvas: HTMLCanvasElement): RenderContext {
  const engine = new Engine(canvas, true, {
    antialias: true,
    // Preserve local offsets when composing the chase camera and models
    // far along the endless highway. WebGL uniforms are still float32.
    useHighPrecisionMatrix: true,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
  });
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio, 2));

  const scene = new Scene(engine);
  // Right-handed to match Rapier. Documented in AGENTS.md.
  scene.useRightHandedSystem = true;
  scene.clearColor = palette.sky.clone();
  scene.ambientColor = new Color3(0.68, 0.62, 0.72);

  // A close peach-lilac haze hides the edge of the sparse world and gives
  // distant objects the soft, half-remembered dreamcore silhouette.
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = palette.fog.clone();
  scene.fogStart = 42;
  scene.fogEnd = 520;

  // Single key with hemispheric fill; only lightweight projected shadows.
  const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.75;
  hemi.diffuse = new Color3(1.0, 0.90, 0.91);
  hemi.groundColor = new Color3(0.42, 0.48, 0.58);

  const daylight = new Daylight(createNoise(scene));
  const dir = new DirectionalLight("sun", daylight.sun.negate(), scene);
  dir.diffuse = daylight.light;
  dir.intensity = 0.58;
  scene.onBeforeRenderObservable.add(() => {
    daylight.sun.negateToRef(dir.direction);
    hemi.diffuse.copyFrom(daylight.sky).scaleInPlace(1.16);
  });

  const landscape = createLandscape(scene, daylight);
  return { setting: "valley", engine, scene, daylight, landscape, grass: grassPatch(scene, grassSurface(scene, daylight)) };
}
