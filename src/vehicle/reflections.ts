import { ReflectionProbe } from "@babylonjs/core/Probes/reflectionProbe";
import { FreeCamera, Vector3, type Mesh, type ShaderMaterial } from "../babylon";
import type { Daylight } from "../render/daylight";
import { landscapeFarPlane } from "../render/quality";

/** A moving panorama for the lacquer and windows. Only the local
 * scenery and the sky belong here. Never sample the car's own material. */
function capture(shell: Mesh, finish: ShaderMaterial, light: Daylight, tint?: ShaderMaterial) {
  const scene = shell.getScene();
  // Each face covers a fraction of the car. Keep the full probe on
  // high-density buffers, and avoid six oversized targets at 720p.
  const engine = scene.getEngine();
  const side = engine.getRenderHeight(true) >= 1200 ? 512 : 256;
  const probe = new ReflectionProbe("car.surroundings", side, scene);
  const cube = probe.cubeTexture;
  cube.refreshRate = 0;
  // Our camera-relative shaders use activeCamera.globalPosition. The
  // six views need the same eye even when the chase camera swings around.
  const eye = new FreeCamera("car.reflection", probe.position, scene);
  eye.detachControl();
  eye.minZ = .15;
  eye.maxZ = landscapeFarPlane;
  cube.activeCamera = eye;
  cube.renderParticles = false;
  cube.renderSprites = false;
  cube.renderListPredicate = mesh => {
    if (!mesh.isVisible || !mesh.isEnabled() || mesh.material === finish || mesh.material === tint) return false;
    if (mesh.name === "sky.gradient") return true;
    if (mesh.name === "fengjie.yangtze" || mesh.name === "fengjie.turf" ||
        mesh.material?.name === "fengjie.canopy") return false;
    const name = mesh.material?.name ?? "";
    if (!(name.startsWith("county.") || name.startsWith("fengjie.") ||
        name.startsWith("landscape.") || mesh.name === "fengjie.grove")) return false;
    // A sphere around a long, thin street tile can overlap the probe
    // even if its closest corner is hundreds of metres away.
    const {centerWorld: p,extendSizeWorld: r} = mesh.getBoundingInfo().boundingBox;
    const x = Math.max(0,Math.abs(p.x-probe.position.x)-r.x);
    const y = Math.max(0,Math.abs(p.y-probe.position.y)-r.y);
    const z = Math.max(0,Math.abs(p.z-probe.position.z)-r.z);
    return x*x+y*y+z*z < 95*95;
  };
  const face: typeof scene.meshes = [];
  cube.getCustomRenderList = (_, meshes) => {
    face.length = 0;
    if (meshes) for (const mesh of meshes) {
      if (mesh.name === "sky.gradient" || mesh.isInFrustum(scene.frustumPlanes)) face.push(mesh);
    }
    return face;
  };
  scene.customRenderTargets.push(cube);
  for (const mat of [finish, tint]) {
    mat?.setVector3("probePosition",probe.position)
      .setTexture("surroundings",cube).setDefine("CAR_REFLECTION",true);
  }
  let last = -Infinity, weather = light.weather;
  const sun = new Vector3();
  const next = new Vector3();
  return {
    update() {
      // Share the driving camera's LOD decisions with the main pass.
      cube.cameraForLOD = scene.activeCamera;
      shell.computeWorldMatrix(true).getTranslationToRef(next);
      next.y += .46;
      // Capture all six faces together so edges match. This environment
      // is world aligned: steering alone doesn't require a recapture.
      const age = scene.getFrameId()-last;
      const travel = Vector3.DistanceSquared(probe.position,next);
      if (age < (travel < .0004 ? 8 : 3) && travel < 1.2**2 &&
          weather === light.weather && Vector3.DistanceSquared(sun,light.sun)<.0001) return;
      last = scene.getFrameId();
      // Hysteresis avoids toggling the cube on small resolution changes.
      const height = engine.getRenderHeight(true);
      if (cube.getRenderSize()===512 && height<1050) cube.resize(256);
      else if (cube.getRenderSize()===256 && height>=1350) cube.resize(512);
      sun.copyFrom(light.sun);
      weather = light.weather;
      probe.position.copyFrom(next);
      cube.resetRefreshCounter();
    },
    dispose() {
      finish.setDefine("CAR_REFLECTION",false);
      finish.removeTexture("surroundings");
      tint?.setDefine("CAR_REFLECTION",false);
      tint?.removeTexture("surroundings");
      probe.dispose();
      eye.dispose();
    },
  };
}

export function reflectScenery(shell: Mesh, finish: ShaderMaterial, light: Daylight, tint?: ShaderMaterial) {
  const scene = shell.getScene();
  let active: ReturnType<typeof capture> | undefined;
  const watch = scene.onBeforeRenderObservable.add(() => {
    if (light.quality.tier === 2) {
      active ??= capture(shell, finish, light, tint);
      active.update();
    } else if (active) {
      active.dispose();
      active = undefined;
    }
  });
  shell.onDisposeObservable.addOnce(() => {
    scene.onBeforeRenderObservable.remove(watch);
    active?.dispose();
  });
}
