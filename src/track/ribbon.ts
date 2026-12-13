import type { RoadClearance } from "./clearance";
import { elevation, localSlope } from "../world/elevation";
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
  half: number, closed: boolean, options: { span?: RibbonSpan; flat?: boolean; clearance?: RoadClearance },
) {
  const { span, flat, clearance } = options;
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
  // Local render vertices preserve the cross section far from the origin.
  // Use a whole-metre anchor so adjacent chunks share an exact translation.
  // Rapier and the minimap continue to use absolute world coordinates.
  const ox = span ? Math.round(points[0].x) : 0;
  const oz = span ? Math.round(points[0].z) : 0;
  mesh.position.set(ox, 0, oz);
  let nextPatch = 4;
  // Open tracks spawn two metres BEFORE the timed centreline. Cover the
  // start grid with asphalt for both the tyres and the visual apron.
  // Split at the crown and both asphalt edges. Both surfaces now agree
  // even on diagonal grades, and a tight bend can't expose a gap below.
  function row(p: Vec2, nx: number, nz: number, s: number) {
    const vertex = positions.length / 3;
    const contact = roadPos.length / 3;
    for (const [i, w] of [half + 1.12, half, 0, -half, -half - 1.12].entries()) {
      const x = p.x + nx * w, z = p.z + nz * w;
      const y = .06 + (flat ? 0 : elevation(x, z));
      positions.push(x - ox, y, z - oz);
      uvs.push(w, s);
      if (i > 0 && i < 4) roadPos.push(x, y, z);
    }
    if (vertex === 0) return;
    const connect = (dest: number[], start: number, stride: number) => {
      for (let i = start; i < start + stride - 1; i++) {
        dest.push(i - stride, i, i - stride + 1, i - stride + 1, i, i + 1);
      }
    };
    connect(indices, vertex, 5);
    connect(roadIdx, contact, 3);
  }
  if (!closed && !span) {
    const t = tangentAt(points, 0);
    for (let s = -16; s < 0; s += 4) {
      row({ x: points[0].x + t.x * s, z: points[0].z + t.z * s }, t.z, -t.x, s);
    }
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
    if (ctx.setting !== "county" && lengths[i] >= nextPatch) {
      for (const sign of [1, -1]) {
        const patch = .5 + .5 * Math.sin(s * .17 + sign * 2.37);
        const w = sign * (half + .474 + .217 * patch);
        const x = p.x + nx*w, z = p.z + nz*w;
        // A ribbon's verge can run right across another arm of a drawn
        // course. Check the ends and the outer edge of the whole patch.
        if (clearance && [-5.8, 0, 5.8].some(along => [0, 3].some(across =>
          !clearance.allows(x + nx*sign*across + t.x*along, z + nz*sign*across + t.z*along, 0, .2)
        ))) continue;
        const tuft = ctx.grass.createInstance("verge.grass");
        tuft.parent = mesh;
        tuft.position.set(x - ox, 0.021, z - oz);
        tuft.rotation.y = Math.atan2(t.x, t.z) + (sign < 0 ? Math.PI : 0);
        if (!flat) {
          tuft.position.y += elevation(x, z);
          const [dx, dz] = localSlope(x, z, tuft.rotation.y);
          tuft.rotation.x = -Math.atan(dz);
          tuft.rotation.z = Math.atan(dx);
        }
        const extent = half > 5 ? .46 : .84;
        tuft.scaling.set(extent * (.66 + .83 * patch), .63 + .58 * patch, .91 + .186 * Math.sin(s * sign));
        tuft.freezeWorldMatrix();
      }
      nextPatch += 8.87 + 1.51 * Math.sin(s * .41);
    }
    row(p, nx, nz, s);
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
