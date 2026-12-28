import { Frustum } from "@babylonjs/core/Maths/math.frustum";
import type { Mesh, Scene } from "../babylon";
import { TerrainCover, Wall } from "./occlusion";

function tracker() {
  return {
    walls: new Set<Wall>(), near: [] as Wall[],
    ground: undefined as { cover: TerrainCover; mesh: Mesh; positions: Float32Array; cuts: Float32Array } | undefined,
    offscreen: 0, occluded: 0, dry: false, frame: -1,
  };
}
const trackers = new WeakMap<Scene,ReturnType<typeof tracker>>();

export function visibilityStats(scene: Scene): { offscreen: number; occluded: number; dry: boolean } {
  return trackers.get(scene) ?? { offscreen: 0, occluded: 0, dry: false };
}

export function terrainCover(mesh: Mesh, radius: number, step: number, positions: Float32Array, cuts: Float32Array) {
  const state = trackers.get(mesh.getScene());
  if (!state) return;
  const cover = new TerrainCover(radius,step);
  state.ground = {cover,mesh,positions,cuts};
  mesh.onDisposeObservable.addOnce(() => {
    if (state.ground?.mesh===mesh) state.ground = undefined;
  });
  return cover;
}

export function registerWall(wall: Wall) {
  const state = trackers.get(wall.owner.getScene());
  if (!state) return;
  state.walls.add(wall);
  wall.owner.onDisposeObservable.addOnce(() => state.walls.delete(wall));
}

/** Cull before Babylon tests readiness, recomputes transforms and selects
 * an LOD. Shadow volumes belong to the driving camera only. Render targets
 * (especially the six cube faces) have their own independent geometry lists. */
export function cullStaticScenery(scene: Scene) {
  const candidates = scene.getActiveMeshCandidates;
  const visible = { data: [] as Scene["meshes"], length: 0 };
  const state = tracker();
  trackers.set(scene,state);
  const waterPlanes = Frustum.GetPlanes(scene.getTransformMatrix());
  scene.onBeforeRenderObservable.add(() => {
    state.near.length = 0;
    state.frame = -1;
    state.dry = false;
    const camera = scene.activeCamera;
    if (!camera || camera.mode!==0 || scene.skipFrustumClipping || scene.activeCameras?.length) return;
    camera.getViewMatrix();
    const lens = camera.getProjectionMatrix().m;
    const eye = camera.globalPosition;
    const ground = state.ground;
    if (ground && ground.mesh.isVisible && ground.mesh.isEnabled()) {
      const clipRadius = camera.minZ * Math.sqrt(1 + 1/lens[0]**2 + 1/lens[5]**2);
      ground.cover.begin(eye,clipRadius,ground.positions,ground.cuts);
      Frustum.GetPlanesToRef(camera.getTransformationMatrix(),waterPlanes);
      state.dry = ground.cover.hidesWater(waterPlanes,camera.maxZ);
      state.frame = scene.getFrameId();
    }
    for (const wall of state.walls) {
      if (wall.project(eye)) state.near.push(wall);
    }
  });
  scene.getActiveMeshCandidates = () => {
    const all = candidates();
    const planes = scene.frustumPlanes;
    state.offscreen = state.occluded = 0;
    if (!planes?.length || scene.skipFrustumClipping) return all;
    const camera = scene.activeCamera;
    const main = camera && state.frame===scene.getFrameId() && scene.getViewMatrix()===camera.getViewMatrix();
    const ground = main ? state.ground?.cover : undefined;
    const eye = main ? camera.globalPosition : undefined;
    let n = 0;
    for (let i = 0; i < all.length; ++i) {
      const mesh = all.data[i];
      // Source meshes may draw other instances. Destructible props
      // unfreeze before they move and must become candidates immediately.
      if (mesh.isWorldMatrixFrozen && !mesh.alwaysSelectAsActiveMesh && !mesh.hasInstances) {
        const info = mesh.getBoundingInfo();
        if (!mesh.isInFrustum(planes)) {
          state.offscreen++;
          continue;
        }
        if (eye && ground && mesh.isVisible && mesh.isEnabled()) {
          const {centerWorld: center, extendSizeWorld: extent} = info.boundingBox;
          // Allow for wind deformation, paint lifts and LOD trim.
          let behind = ground.hides(center.x,center.y,center.z,extent.x+1,extent.y+1,extent.z+1);
          if (!behind && state.near.length && info.boundingSphere.radiusWorld<24) {
            const {centerWorld: p, radiusWorld: radius} = info.boundingSphere;
            for (let k=0;k<state.near.length;k++) {
              if (state.near[k].hides(p.x-eye.x,p.y-eye.y,p.z-eye.z,radius+1)) {
                behind = true;
                break;
              }
            }
          }
          if (behind) {
            state.occluded++;
            continue;
          }
        }
      }
      visible.data[n++] = mesh;
    }
    visible.data.length = visible.length = n;
    return visible;
  };
}
