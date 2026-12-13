import { Mesh, TransformNode, VertexData } from "../babylon";
import type { RenderContext } from "../render/scene";
import { distance, tangentAt, type Vec2 } from "./spline";

export interface RibbonSpan {
  start: number;
  end: number;
  startHeading: number;
  endHeading: number;
}

/**
 * The collider keeps the exact sampled road width. Only the visual ribbon
 * extends into a gravel verge. A duplicated UV seam avoids a backwards run of
 * hundreds of dashes over the last few centimetres of a closed circuit.
 */
export function buildRibbon(
  ctx: RenderContext, parent: TransformNode, name: string, points: readonly Vec2[],
  half: number, closed: boolean, span?: RibbonSpan,
) {
  const n = points.length;
  const steps = closed ? n : n - 1;
  const roadPos: number[] = [];
  const roadIdx: number[] = [];
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];
  const lengths = [0];
  for (let i = 1; i <= steps; i++) {
    lengths.push(lengths[i - 1] + distance(points[i - 1], points[i % n]));
  }
  const total = lengths[steps];
  const end = closed ? Math.max(9, Math.round(total / 9) * 9) : total;
  const scale = (span ? span.end - span.start : end) / Math.max(total, 0.001);
  const mesh = new Mesh(name, ctx.scene);
  mesh.parent = parent;
  let nextPatch = 4;
  // Open tracks spawn two metres BEFORE the timed centreline. Cover the
  // start grid with asphalt for both the tyres and the visual apron.
  if (!closed && !span) {
    const t = tangentAt(points, 0);
    for (const sign of [1, -1]) {
      const w = (half + 1.12) * sign;
      positions.push(points[0].x + t.z * w - t.x * 16, 0.06, points[0].z - t.x * w - t.z * 16);
      uvs.push(w, -16);
    }
    indices.push(0, 2, 1, 1, 2, 3);
  }

  for (let i = 0; i <= steps; i++) {
    const p = points[i % n];
    const t = tangentAt(points, i % n, closed);
    const s = (span?.start ?? 0) + lengths[i] * scale;
    // Adjacent streamed meshes use the same normal at their shared seam.
    const heading = span && (i === 0 || i === steps) ? (i === 0 ? span.startHeading : span.endHeading) : null;
    const nx = heading == null ? t.z : Math.cos(heading);
    const nz = heading == null ? -t.x : -Math.sin(heading);
    // Grass is part of the visual shoulder. Only patch instances close to
    // the camera render, and retiring a chunk frees its instances with it.
    if (lengths[i] >= nextPatch) {
      for (const sign of [1, -1]) {
        const tuft = ctx.grass.createInstance("verge.grass");
        tuft.parent = mesh;
        const patch = .5 + .5 * Math.sin(s * .17 + sign * 2.37);
        const w = sign * (half + .474 + .217 * patch);
        tuft.position.set(p.x + nx * w, 0.021, p.z + nz * w);
        tuft.rotation.y = Math.atan2(t.x, t.z) + (sign < 0 ? Math.PI : 0);
        const extent = half > 5 ? .46 : .84;
        tuft.scaling.set(extent * (.66 + .83 * patch), .63 + .58 * patch, .91 + .186 * Math.sin(s * sign));
        tuft.freezeWorldMatrix();
      }
      nextPatch += 8.87 + 1.51 * Math.sin(s * .41);
    }
    for (const sign of [1, -1]) {
      const w = (half + 1.12) * sign;
      positions.push(p.x + nx * w, 0.06, p.z + nz * w);
      uvs.push(w, s);
      if (i < n) roadPos.push(p.x + t.z * half * sign, 0.06, p.z - t.x * half * sign);
    }
    if (i < steps) {
      const a = positions.length / 3 - 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, c, b, b, c, d);
      const next = (i + 1) % n * 2;
      roadIdx.push(i * 2, next, i * 2 + 1, i * 2 + 1, next, next + 1);
    }
  }
  if (!closed && !span) {
    const t = tangentAt(points, 0);
    const k = roadPos.length / 3;
    for (const sign of [1, -1]) {
      roadPos.push(points[0].x + t.z * half * sign - t.x * 16, .06, points[0].z - t.x * half * sign - t.z * 16);
    }
    roadIdx.push(k, 0, k + 1, k + 1, 0, 1);
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.uvs = uvs;
  data.applyToMesh(mesh);
  mesh.material = ctx.landscape.road;
  ctx.landscape.road.setFloat("halfWidth", half);
  return { mesh, roadPos, roadIdx };
}
