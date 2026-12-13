import { Engine, FreeCamera, Scene, Vector3 } from "../babylon";
import { Daylight } from "../render/daylight";
import type { CarSpec } from "../vehicle/cars";
import { createCarModel } from "../vehicle/model";

export interface CarPreview {
  canvas: HTMLCanvasElement;
  dispose(): void;
}

export function createCarPreview(car: CarSpec): CarPreview {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 232;
  canvas.className = "carPreviewCanvas";
  canvas.style.pointerEvents = "none";

  const engine = new Engine(canvas, true, {
    antialias: true,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "low-power",
  });
  engine.setHardwareScalingLevel(1);

  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor.set(0, 0, 0, 0);
  const camera = new FreeCamera("preview.camera", new Vector3(4.9, 1.82, 4.75), scene);
  camera.setTarget(new Vector3(0, 0.16, 0));
  camera.fov = 0.485;
  scene.activeCamera = camera;

  const { root, shadow, wheels } = createCarModel(scene, new Daylight(), car);
  for (const wheel of wheels) wheel.parent = root;
  shadow.parent = root;
  shadow.position.y = -0.46;
  root.rotation.y = -0.21;

  let disposed = false;
  engine.runRenderLoop(() => {
    if (disposed) return;
    root.rotation.y -= Math.min(engine.getDeltaTime(), 80) * 0.00034;
    scene.render();
  });

  return {
    canvas,
    dispose(): void {
      disposed = true;
      engine.stopRenderLoop();
      scene.dispose();
      engine.dispose();
    },
  };
}
