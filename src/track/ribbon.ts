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
  // existing flat ground collider with a visual apron under the starting grid.
  if (!closed && !span) {
    const t = tangentAt(points, 0);
    for (const sign of [1, -1]) {
      const w = (half + 1.12) * sign;
      positions.push(points[0].x + t.z * w - t.x * 16, 0.008, points[0].z - t.x * w - t.z * 16);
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
        const w = sign * (half + 0.58 + 0.12 * Math.cos(s));
        tuft.position.set(p.x + nx * w, 0.021, p.z + nz * w);
        tuft.rotation.y = Math.atan2(t.x, t.z) + (sign < 0 ? Math.PI : 0);
        tuft.scaling.set((half > 5 ? 0.49 : 0.92) + 0.076 * Math.sin(s), 1.02 + 0.32 * Math.cos(s * sign + 1), 0.97);
        tuft.freezeWorldMatrix();
      }
      nextPatch += 9;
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
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.uvs = uvs;
  data.applyToMesh(mesh);
  mesh.material = ctx.landscape.road;
  ctx.landscape.road.setFloat("halfWidth", half);
  return { mesh, roadPos, roadIdx };
}
