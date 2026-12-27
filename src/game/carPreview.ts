import { FreeCamera, TransformNode, Vector3 } from "../babylon";
import type { RenderContext } from "../render/scene";
import { landscapeFarPlane } from "../render/quality";
import type { CarSpec } from "../vehicle/cars";
import { createCarModel } from "../vehicle/model";

/** One parked model in the game scene. No additional WebGL contexts,
 * physics bodies or independent render loops for thumbnails. */
export function createCarPreview(ctx: RenderContext, spawn: { position: Vector3; yaw: number }) {
  const { scene, daylight } = ctx;
  const camera = new FreeCamera("menu.camera", new Vector3(0, 1.29, -7), scene);
  camera.detachControl();
  camera.maxZ = landscapeFarPlane;
  camera.minZ = 0.1;
  scene.activeCamera = camera;
  const stage = new TransformNode("menu.stage", scene);
  camera.parent = stage;
  stage.position.copyFrom(spawn.position);
  stage.position.y -= .55;
  ctx.landscape.aim(stage.position.x, stage.position.z, spawn.yaw);
  let car: ReturnType<typeof createCarModel> | undefined;
  let current: CarSpec | undefined;

  function select(next: CarSpec) {
    if (current === next) return;
    current = next;
    car?.dispose();
    // Share the selected weather, reflections and street light with
    // the vehicle that will leave this spot when the player starts.
    car = createCarModel(scene, daylight, next, ctx.landscape.shade);
    car.root.parent = stage;
    for (const wheel of car.wheels) wheel.parent = car.root;
    car.shadow.parent = car.root;
    car.shadow.position.y = -0.45;
    car.root.position.y = 0.52;
    car.root.rotation.y = 2.23;
    resize();
  }

  function resize() {
    if (!car || !current) return;
    const aspect = ctx.engine.getAspectRatio(camera);
    const portrait = matchMedia("(max-aspect-ratio: 1/1)").matches;
    stage.rotation.y = spawn.yaw + (portrait ? .022 : .26);
    const scale = current.id === "motorcycle" ? .73 : Math.max(1, current.chassisHalf.z / 2.23);
    const width = scale * (portrait ? Math.max(6.34, aspect * 10.4) : Math.max(10.54, aspect * 5.8));
    const focal = Math.max(7.9 * scale, width / aspect / 0.78);
    camera.fov = 2 * Math.atan(width / aspect / (2 * focal));
    const center = current.profile ? current.profile.height * .43 : .47;
    camera.position.set(0, center + 0.129 * focal, -focal);
    camera.rotation.set(0.128 + (portrait ? 0.196 : -0.05) * camera.fov, 0, 0);
    car.root.position.x = portrait ? 0 : -0.189 * width;
  }

  return {
    select,
    resize,
    dispose() {
      car?.dispose();
      camera.dispose();
      stage.dispose(false, false);
    },
  };
}
