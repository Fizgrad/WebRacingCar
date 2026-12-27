import type { RenderQuality } from "../render/quality";
import { type Mesh, VertexData } from "../babylon";
import { uploadGeometry } from "../render/geometry";

/** Share a transition across all instances. The small model is embedded
 * in its predecessor so both see exactly the same root, wind, depth and
 * draw order. Call in increasing distance order before creating instances.
 * UV2.x is a signed cutover distance, UV2.y the final visibility radius. */
export function blendPlant(near: Mesh, far: Mesh, distance: number, limit = 151) {
  const mask = (mesh: Mesh, cut: number) => {
    const values = new Float32Array(mesh.getTotalVertices()*2);
    for (let i=0;i<values.length;i+=2) {
      values[i] = cut;
      values[i+1] = limit;
    }
    return values;
  };
  const close = VertexData.ExtractFromMesh(near);
  const small = VertexData.ExtractFromMesh(far);
  close.uvs2 = mask(near,-distance);
  small.uvs2 = mask(far,distance);
  const large = near.getTotalVertices()+far.getTotalVertices()>=65536;
  close.merge(small,large,true,false,true);
  uploadGeometry(near,close);
  far.setVerticesData("uv2",mask(far,0));
}

/** Install shared prototypes lazily when the graphics setting changes.
 * The instanced base, its bounds and physics handles never get replaced. */
export function plantLevels(base: Mesh, quality: RenderQuality, tier: number, distances: number[],
  create: (lod: number) => Mesh, limit = 151) {
  const scene = base.getScene();
  const simple = base.getLODLevels().find(l => l.mesh);
  if (simple?.mesh) blendPlant(base,simple.mesh,simple.distanceOrScreenCoverage,limit);
  const levels: Mesh[] = [];
  let enabled = false;
  const update = () => {
    if (enabled === (quality.tier>=tier)) return;
    enabled = !enabled;
    if (enabled) {
      if (simple?.mesh) base.removeLODLevel(simple.mesh);
      for (const [lod,distance] of distances.entries()) {
        if (!levels[lod]) {
          const model = create(lod);
          model.parent = base;
          model.isVisible = false;
          if (lod>0) blendPlant(levels[lod-1],model,distance,limit);
          levels.push(model);
        }
        base.addLODLevel(distance,levels[lod]);
      }
    } else {
      for (const level of levels) base.removeLODLevel(level);
      if (simple?.mesh) base.addLODLevel(simple.distanceOrScreenCoverage,simple.mesh);
    }
  };
  update();
  const observer = scene.onBeforeRenderObservable.add(update);
  base.onDisposeObservable.addOnce(()=>scene.onBeforeRenderObservable.remove(observer));
}

/** A single coverage decision per pixel, shared between the two models.
 * No alpha-on-alpha darkening, lifting from the ground or animated noise.
 * End early: Babylon measures the scaled bounding sphere, not the foot. */
export const plantLodVertex = `
attribute vec2 uv2;
varying vec2 coverage;
vec2 plantCoverage(float range) {
  float edge = abs(uv2.x);
  float amount = edge>0. ? smoothstep(.53*edge,edge-min(5.,.2*edge),range) : 0.;
  float limit = uv2.y>.5 ? uv2.y : 151.;
  return vec2(uv2.x>0. ? amount-1. : amount, 1.-smoothstep(.71*limit,limit,range));
}
`;

export const plantLodFragment = `
varying vec2 coverage;
void selectPlant() {
  if (coverage.y<=.001) discard;
  if (coverage.x>0. && lodThreshold()<coverage.x) discard;
  if (coverage.x<0. && lodThreshold()>=1.+coverage.x) discard;
}
`;
