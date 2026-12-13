import { FreeCamera, TransformNode, Vector3 } from "../babylon";
import { Daylight } from "../render/daylight";
import type { RenderContext } from "../render/scene";
import { buildRibbon } from "../track/ribbon";
import type { CarSpec } from "../vehicle/cars";
import { createCarModel } from "../vehicle/model";
import { previewTown } from "../world/county/town";

/** One parked model in the game scene. No additional WebGL contexts,
 * physics bodies or independent render loops for thumbnails. */
export function createCarPreview(ctx: RenderContext) {
  const { scene, daylight } = ctx;
  const camera = new FreeCamera("menu.camera", new Vector3(0, 1.29, -7), scene);
  camera.detachControl();
  camera.maxZ = 1500;
  camera.minZ = 0.1;
  scene.activeCamera = camera;
  const stage = new TransformNode("menu.stage", scene);
  camera.parent = stage;
  const fill = new Daylight(daylight.noise);
  fill.update(2);
  fill.sky.set(0.75, 0.82, 0.96);
  fill.sun.set(-0.34, 0.88, -0.22).normalize();
  const line = Array.from({ length: 81 }, (_, i) => ({ x: 0, z: i * 4 - 45 }));
  let road: ReturnType<typeof buildRibbon> | undefined;
  let town: ReturnType<typeof previewTown> | undefined;
  function setSetting() {
    road?.mesh.dispose();
    town?.dispose();
    road = buildRibbon(ctx, stage, "menu.tarmac", line, 5.6, false, { flat: true });
    for (const tuft of road.mesh.getChildMeshes()) tuft.unfreezeWorldMatrix();
    town = ctx.setting === "county" ? previewTown(ctx, stage) : undefined;
  }
  setSetting();
  ctx.landscape.aim(0, 0, 0);
  let car: ReturnType<typeof createCarModel> | undefined;
  let current: CarSpec | undefined;

  function select(next: CarSpec) {
    if (current === next) return;
    current = next;
    car?.dispose();
    car = createCarModel(scene, fill, next);
    car.root.parent = stage;
    for (const wheel of car.wheels) wheel.parent = car.root;
    car.shadow.parent = car.root;
    car.shadow.position.y = -0.45;
    car.root.position.y = 0.52;
    car.root.rotation.y = 2.23;
    resize();
  }

  function resize() {
    if (!car) return;
    const aspect = ctx.engine.getAspectRatio(camera);
    const portrait = matchMedia("(max-aspect-ratio: 1/1)").matches;
    stage.rotation.y = portrait ? 0.425 : 0.555;
    const width = portrait ? Math.max(6.34, aspect * 10.4) : Math.max(10.54, aspect * 5.8);
    const focal = Math.max(7.9, width / aspect / 0.78);
    camera.fov = 2 * Math.atan(width / aspect / (2 * focal));
    camera.position.set(0, 0.47 + 0.129 * focal, -focal);
    camera.rotation.set(0.128 + (portrait ? 0.196 : -0.05) * camera.fov, 0, 0);
    car.root.position.x = portrait ? 0 : -0.189 * width;
  }

  return {
    select,
    resize,
    setSetting,
    dispose() {
      town?.dispose();
      car?.dispose();
      camera.dispose();
      stage.dispose(false, false);
    },
  };
}
