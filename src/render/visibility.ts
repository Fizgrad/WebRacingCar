import type { Scene } from "../babylon";

/**
 * Babylon normally checks readiness, transforms and distance LOD before
 * testing the frustum. The streamed street props and road tiles already
 * have final world bounds. Reject off-camera ones before that work.
 */
export function cullStaticScenery(scene: Scene) {
  const candidates = scene.getActiveMeshCandidates;
  const visible = { data: [] as Scene["meshes"], length: 0 };
  scene.getActiveMeshCandidates = () => {
    const all = candidates();
    const planes = scene.frustumPlanes;
    if (!planes?.length || scene.skipFrustumClipping) return all;
    let n = 0;
    for (let i = 0; i < all.length; ++i) {
      const mesh = all.data[i];
      // A source mesh handles the visible instances even when its own
      // centre is behind the camera. Broken props unfreeze before moving.
      if (mesh.isWorldMatrixFrozen && !mesh.alwaysSelectAsActiveMesh && !mesh.hasInstances &&
          !mesh.getBoundingInfo().boundingSphere.isInFrustum(planes)) continue;
      visible.data[n++] = mesh;
    }
    // Release any reference to tiles that left view or were unloaded.
    visible.data.length = visible.length = n;
    return visible;
  };
}
