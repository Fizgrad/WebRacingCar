import { Mesh, TransformNode, VertexData } from "../../babylon";
import { uploadGeometry } from "../../render/geometry";
import { ROAD } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import type { Network, Road, RoadPoint } from "./network";
import { hillFork, planMarkings } from "./junctions";
import { paveHillFork } from "./fork";
import { Paving } from "./paving";
import { paintRamps, rampMouth } from "./rampPaint";
import { BOOTH_OFFSET, FLARE, paintPlaza, plazaWidth } from "./toll";

const TILE = 288;
const RISE = .06;

export class Asphalt {
  readonly vertices: number[] = [];
  readonly indices: number[] = [];
  readonly uv: number[] = [];
  readonly section: number[] = [];
  readonly control: number[] = [];
  readonly pavement: number[] = [];
  readonly deck: number[] = [];
  hasBridge = false;

  constructor(readonly x: number, readonly z: number) {}

  point(x: number, y: number, z: number, side: number, s: number, width: number, paint: number,
    start = -1, end = -1, kind = 0, bend = 0, lamp = 0, joint = 0) {
    this.vertices.push(x - this.x, y + RISE, z - this.z);
    this.uv.push(side, s);
    this.section.push(width, paint);
    this.control.push(start, end);
    this.pavement.push(kind, bend);
    this.deck.push(lamp, joint);
  }
}

/** Horizontal cross-sections meet at the angle bisector. The actual asphalt
 * vertices go to both Rapier and Babylon. Only the gravel extends farther. */
export function section(road: Road, p: RoadPoint) {
  const a = road.at(p.s - 2), b = road.at(p.s + 2);
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  // Keep surveyed points and interpolated samples in the same layout.
  return { x: p.x, z: p.z, y: p.y, s: p.s, nx: (b.z - a.z) / length, nz: (a.x - b.x) / length };
}

/** On a long fork the two arms overlap. The short dashed centre guides
 * belong to the top of that surface, whichever arm was drawn last. Add
 * them to the existing road batch without changing the collision mesh. */
function forkGuide(paving: Paving, batch: Asphalt, network: Network, road: Road, atStart: boolean, length: number) {
  for (let d = 2.1; d < length-1.2; d += 3.4) {
    const i = batch.vertices.length/3;
    for (const along of [-1,1]) {
      const s = atStart ? d+along : road.length-d-along;
      const p = section(road,road.at(s));
      const other = network.nearest(p.x,p.z,11,p.y,{road,s});
      const top = other && other.distance <= other.road.half && Math.abs(other.y-p.y)<.4
        ? Math.max(p.y,other.y) : p.y;
      for (const w of [-.25,.25]) {
        batch.point(p.x+w*p.nx,top+.032,p.z+w*p.nz,w,along,road.half,-1);
      }
    }
    batch.indices.push(i,i+1,i+2,i+2,i+1,i+3);
    paving.guide(batch,i);
  }
}

/** UVs for lamps and expansion joints are continuous over a whole deck,
 * including sections split at the edges of render tiles. Integers coincide
 * with real model stations. Nothing is added to the suspension mesh. */
function deckCoordinates(road: Road, s: number) {
  const { length, viaduct, crossing, arch } = road;
  if (viaduct) {
    let start = 0, phase = 0;
    for (const span of viaduct.spans) {
      phase += Math.min(1, (s-start)/span);
      start += span;
      if (s <= start) break;
    }
    return { lamp: (s-14)/34, joint: phase, span: length / viaduct.spans.length };
  }
  if (arch) return { lamp: (s-length/2)/30, joint: (s-crossing)/arch + .5, span: arch };
  if (crossing) return {
    lamp: (s-length/2)/33, span: 30,
    joint: Math.max(-1.5,Math.min(1.5,(s-crossing+15)/30)),
  };
  // Meixi has open railings without the standard overhead lamp rows.
  if (road.name === "梅溪河大桥") return { lamp: .5, joint: (s-79.5)/144, span: 144 };
  const span = length - 2*road.apron;
  const panels = Math.max(1, Math.round(span/115));
  return { lamp: (s-road.apron-9)/42, joint: (s-road.apron)*panels/span, span: span/panels };
}

export function buildRoads(ctx: RenderContext, phys: PhysicsWorld, network: Network) {
  const root = new TransformNode("fengjie.roads", ctx.scene);
  const tiles = new Map<number, Asphalt>();
  const markings = planMarkings(network);
  const paving = new Paving();
  const vertices: number[] = [], indices: number[] = [];
  const ends = new Map<string, { p: RoadPoint; radius: number; hill: boolean }>();
  const abutments = new Map<string, ReturnType<typeof section>>();
  for (const r of [...network.overpasses, ...network.viaducts]) {
    for (const p of r.points) abutments.set(p.x + "," + p.z, section(r, p));
  }
  const tile = ({ x, z }: RoadPoint) => {
    const i = Math.round(x / TILE), j = Math.round(z / TILE), key = i + j * 1024;
    let value = tiles.get(key);
    if (!value) tiles.set(key, value = new Asphalt(i * TILE, j * TILE));
    return value;
  };

  for (const road of network.roads) {
    const { zone, half } = road;
    const toll = road === network.toll;
    const { start, end: finish } = markings.get(road)!;
    // Stop all three ribbons (including their wheel surfaces) exactly
    // where they meet the custom junction. Keep the route graph intact.
    let points = road.points;
    if (start.cut) {
      const cut = road.at(start.cut);
      points = [cut, ...points.filter(p => p.s > cut.s)];
    }
    if (finish.cut) {
      const cut = road.at(road.length-finish.cut);
      points = [...points.filter(p => p.s < cut.s), cut];
    }
    if (start.guide) forkGuide(paving,tile(points[0]),network,road,true,start.inset);
    if (finish.guide) forkGuide(paving,tile(points.at(-1)!),network,road,false,finish.inset);
    // Two six-bit approach codes. Bit 5 selects an angled fork arrow.
    const paint = start.paint + (start.fork ? 32 : 0) + 64 * (finish.paint + (finish.fork ? 32 : 0));
    const west = abutments.get(points[0].x + "," + points[0].z);
    const east = abutments.get(points.at(-1)!.x + "," + points.at(-1)!.z);
    for (const p of [points[0], points.at(-1)!]) {
      if (p.s !== 0 && p.s !== road.length) continue;
      if (road.oneWay || (toll && p.s > 0) || (p.s === 0 ? start.seam : finish.seam)) continue;
      const id = p.x + "," + p.z;
      if ((ends.get(id)?.radius ?? 0) < half) ends.set(id, { p, radius: half, hill: zone === "hill" });
    }
    const kind = zone === "bank" ? 4 : zone === "hill" ? 1 : half < 5.5 ? 2 : 3;
    // Align the 9 m dash cycle across the two ends, even for reversed roads.
    const scale = finish.seam ? Math.round(road.length / 9) * 9 / road.length : 1;
    // The approach inset includes long, curved forks. Include an extra
    // two road widths for tapers and shoulders beside the junction.
    const before = Math.max(26,(start.merge ?? start.inset)+16);
    const after = Math.max(26,(finish.merge ?? finish.inset)+16);
    let previous = section(road, points[0]);
    let lastTile: Asphalt | undefined;
    // Rows advance monotonically, repeating only at tile boundaries.
    // Walk the two sides of the bend window instead of looking up two
    // interpolated positions and their headings at every sample.
    const headings = points.map((p, i) => i ? Math.atan2(p.x - points[i-1].x, p.z - points[i-1].z) : 0);
    let behind = 1, ahead = 1;
    const row = (batch: Asphalt, p: ReturnType<typeof section>, physical: boolean) => {
      // Both banks share the deck's exact terminal cross section. No
      // flat junction disc can protrude above a sloping approach.
      const end = p.s === 0 ? start.seam ?? west : p.s === road.length ? finish.seam ?? east : undefined;
      // Ease the shoulder width over 18 m. The edge lines and wheel mesh
      // follow exactly the same taper, including the first row on a new tile.
      const distance = Math.min(p.s,road.length-p.s);
      const seam = p.s < road.length/2 ? start.seam : finish.seam;
      const width = toll ? plazaWidth(road,p.s) :
        seam && distance < 18 ? half+(seam.half-half)*(1-distance/18) : half;
      const nx = end?.nx ?? p.nx, nz = end?.nz ?? p.nz;
      while (ahead < points.length - 1 && points[ahead].s < p.s + 7) ahead++;
      while (behind < points.length - 1 && points[behind].s < p.s - 7) behind++;
      const heading = headings[ahead] - headings[behind];
      const bend = heading === 0 ? 0 : Math.atan2(Math.sin(heading),Math.cos(heading));
      const deck = zone === "bridge" ? deckCoordinates(road,p.s) : undefined;
      if (deck) batch.hasBridge = true;
      // Non-bridge streets can reuse the two deck coordinates. The
      // signed distance to a merge controls only the outer edge line.
      const mouth = road.oneWay ? rampMouth(road.id,p.s,road.length) :
        Math.max((start.merge ?? -80)-p.s,(finish.merge ?? -80)+p.s-road.length);
      // Both ramps beside the triangular island meet only the north
      // edge of Shicheng First Road. Keep the opposite edge solid.
      const north = road.id === 34 ? Math.max(15.5-p.s,13+p.s-road.length) : mouth;
      for (let j = 0; j < 5; j++) {
        const w = j === 0 ? width+1 : j === 4 ? -width-1 : (2-j)*width;
        const x = p.x + nx * w, z = p.z + nz * w;
        batch.point(x, p.y, z, w, p.s * scale, zone === "hill" ? -width : width, paint,
          p.s - start.inset, (toll ? FLARE : road.length - finish.inset) - p.s, deck?.span ?? kind, bend,
          deck?.lamp ?? road.oneWay, deck?.joint ?? (w >= 0 ? north : mouth));
        if (physical && j > 0 && j < 4) vertices.push(x, p.y + RISE, z);
      }
    };
    const append = (p: ReturnType<typeof section>) => {
      const batch = tile(p);
      if (batch !== lastTile) row(batch, previous, !lastTile);
      const first = batch.vertices.length / 3;
      const edge = vertices.length / 3;
      row(batch, p, true);
      for (let j = first; j < first + 4; ++j) {
        batch.indices.push(j - 5, j, j - 4, j - 4, j, j + 1);
      }
      if (road.oneWay || previous.s < before || road.length-p.s < after) paving.strip(batch,road.id,first,half);
      // The crown splits the sloping surface into the same triangle pairs
      // as the visible mesh, including on the inside of every hairpin.
      for (let j = edge; j < edge + 2; ++j) {
        indices.push(j - 3, j, j - 2, j - 2, j, j + 1);
      }
      previous = p;
      lastTile = batch;
    };
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], n = Math.ceil((b.s - a.s) / (toll ? 2 : 8));
      for (let k = 1; k <= n; ++k) {
        append(section(road, k === n ? b : road.at(a.s + (b.s - a.s) * k / n)));
      }
    }
    if (toll) {
      // Continue the same cross-section behind the public stop line. This
      // strip belongs to the closed station, outside the navigable network.
      const d = BOOTH_OFFSET + 12;
      append({ ...previous, x: previous.x-previous.nz*d, z: previous.z+previous.nx*d, s: previous.s+d });
      paintPlaza(network,road,paving,tile(points[0]));
    }
  }
  // One flat apron per shared endpoint fills the outside of sharp turns,
  // with identical unmarked asphalt on every arm of a junction.
  for (const [id, { p, radius, hill }] of ends) {
    if (abutments.has(id)) continue;
    const batch = tile(p);
    const first = batch.vertices.length / 3, edge = vertices.length / 3;
    for (let i = -1; i < 20; i++) {
      const angle = Math.PI * i / 10, r = i < 0 ? 0 : radius;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      // Fill the wedge between successive gravel strips on the outside
      // of a hill bend. The extra metre is visual only, as on straights.
      const rim = hill && i >= 0 ? r+1 : r;
      batch.point(p.x+rim*dx, p.y, p.z+rim*dz, hill ? rim : 0, 0, hill ? -radius : radius, 0);
      vertices.push(p.x+r*dx, p.y+RISE, p.z+r*dz);
      if (i < 0) continue;
      const next = (i + 1) % 20;
      batch.indices.push(first, first + next + 1, first + i + 1);
      indices.push(edge, edge + next + 1, edge + i + 1);
    }
    paving.apron(batch,first);
  }

  const fork = hillFork(network);
  if (fork) paveHillFork(network, fork, markings, paving, tile(fork.node), vertices, indices);
  paintRamps(network,paving,tile);
  paving.finish();
  for (const batch of tiles.values()) {
    const mesh = new Mesh("fengjie.street", ctx.scene);
    const data = new VertexData();
    data.positions = batch.vertices;
    data.indices = batch.indices;
    data.uvs = batch.uv;
    data.uvs2 = batch.section;
    data.uvs3 = batch.control;
    data.uvs4 = batch.pavement;
    data.uvs5 = batch.deck;
    uploadGeometry(mesh, data);
    mesh.material = ctx.landscape.road;
    mesh.parent = root;
    mesh.position.set(batch.x, 0, batch.z);
    mesh.isPickable = false;
    // Tile centres can be over 200 m farther away than their closest edge.
    // A bridge deck must last as long as its parapets. The camera's far
    // plane already culls these few tiles together with their structures.
    if (!batch.hasBridge) mesh.addLODLevel(773, null);
    mesh.freezeWorldMatrix();
  }
  const { world, rapier } = phys;
  const road = world.createCollider(rapier.ColliderDesc.trimesh(
    new Float32Array(vertices), new Uint32Array(indices),
  ).setCollisionGroups(ROAD).setFriction(1.1));

  return {
    dispose() {
      world.removeCollider(road, false);
      root.dispose(false, false);
    },
  };
}
