import { ReflectionProbe } from "@babylonjs/core/Probes/reflectionProbe";
import { FreeCamera, Vector3, type Mesh, type ShaderMaterial } from "../babylon";
import type { Daylight } from "../render/daylight";
import { landscapeFarPlane } from "../render/quality";

/** A moving panorama for the lacquer and windows. Only the local
 * scenery and the sky belong here. Never sample the car's own material. */
function capture(shell: Mesh, finish: ShaderMaterial, tint?: ShaderMaterial) {
  const scene = shell.getScene();
  const probe = new ReflectionProbe("car.surroundings", 512, scene);
  const cube = probe.cubeTexture;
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
    if (mesh.name === "fengjie.yangtze") return false;
    const name = mesh.material?.name ?? "";
    if (!(name.startsWith("county.") || name.startsWith("fengjie.") ||
        name.startsWith("landscape.") || mesh.name === "fengjie.grove")) return false;
    const sphere = mesh.getBoundingInfo().boundingSphere;
    return Vector3.DistanceSquared(probe.position,sphere.centerWorld) < (95+sphere.radiusWorld)**2;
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
  return {
    update() {
      // Share the driving camera's LOD decisions with the main pass.
      cube.cameraForLOD = scene.activeCamera;
      probe.position.copyFrom(shell.getAbsolutePosition());
      probe.position.y += .46;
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
      active ??= capture(shell, finish, tint);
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
