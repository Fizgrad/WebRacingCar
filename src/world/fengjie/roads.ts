import { Mesh, TransformNode, VertexData } from "../../babylon";
import { uploadGeometry } from "../../render/geometry";
import { ROAD } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import type { Network, Road, RoadPoint } from "./network";
import { planMarkings } from "./junctions";

const TILE = 288;
const RISE = .06;

class Asphalt {
  readonly vertices: number[] = [];
  readonly indices: number[] = [];
  readonly uv: number[] = [];
  readonly section: number[] = [];
  readonly control: number[] = [];
  readonly pavement: number[] = [];
  readonly deck: number[] = [];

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
  return { ...p, nx: (b.z - a.z) / length, nz: (a.x - b.x) / length };
}

/** On a long fork the two arms overlap. The short dashed centre guides
 * belong to the top of that surface, whichever arm was drawn last. Add
 * them to the existing road batch without changing the collision mesh. */
function forkGuide(batch: Asphalt, network: Network, road: Road, atStart: boolean, length: number) {
  for (let d = 2.1; d < length-1.2; d += 3.4) {
    const i = batch.vertices.length/3;
    for (const along of [-1,1]) {
      const s = atStart ? d+along : road.length-d-along;
      const p = section(road,road.at(s));
      const other = network.nearest(p.x,p.z,11,p.y,{road,s});
      const top = other && other.distance <= other.road.half && Math.abs(other.y-p.y)<.4
        ? Math.max(p.y,other.y) : p.y;
      for (const w of [-.25,.25]) {
        batch.point(p.x+w*p.nx,top+.018,p.z+w*p.nz,w,along,road.half,-1);
      }
    }
    batch.indices.push(i,i+1,i+2,i+2,i+1,i+3);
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
  // Main river crossings have 16 m approach aprons on either side.
  const span = length-32;
  const panels = Math.max(1, Math.round(span/115));
  return { lamp: (s-25)/42, joint: (s-16)*panels/span, span: span/panels };
}

export function buildRoads(ctx: RenderContext, phys: PhysicsWorld, network: Network) {
  const root = new TransformNode("fengjie.roads", ctx.scene);
  const tiles = new Map<number, Asphalt>();
  const markings = planMarkings(network);
  const vertices: number[] = [], indices: number[] = [];
  const ends = new Map<string, { p: RoadPoint; radius: number }>();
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
    const { points, zone, half } = road;
    const { start, end: finish } = markings.get(road)!;
    if (start.guide) forkGuide(tile(points[0]),network,road,true,start.inset);
    if (finish.guide) forkGuide(tile(points.at(-1)!),network,road,false,finish.inset);
    // Two six-bit approach codes. Bit 5 selects an angled fork arrow.
    const paint = start.paint + (start.fork ? 32 : 0) + 64 * (finish.paint + (finish.fork ? 32 : 0));
    const west = abutments.get(points[0].x + "," + points[0].z);
    const east = abutments.get(points.at(-1)!.x + "," + points.at(-1)!.z);
    for (const p of [points[0], points.at(-1)!]) {
      const id = p.x + "," + p.z;
      if ((ends.get(id)?.radius ?? 0) < half) ends.set(id, { p, radius: half });
    }
    const kind = zone === "bank" ? 4 : zone === "hill" ? 1 : half < 5.5 ? 2 : 3;
    const widths = [half + 1, half, 0, -half, -half - 1];
    let previous = section(road, points[0]);
    let lastTile: Asphalt | undefined;
    const row = (batch: Asphalt, p: ReturnType<typeof section>, physical: boolean) => {
      // Both banks share the deck's exact terminal cross section. No
      // flat junction disc can protrude above a sloping approach.
      const end = p.s === 0 ? west : p.s === road.length ? east : undefined;
      const nx = end?.nx ?? p.nx, nz = end?.nz ?? p.nz;
      const heading = road.at(p.s+7).yaw - road.at(p.s-7).yaw;
      const bend = Math.atan2(Math.sin(heading),Math.cos(heading));
      const deck = zone === "bridge" ? deckCoordinates(road,p.s) : undefined;
      for (const w of widths) {
        const x = p.x + nx * w, z = p.z + nz * w;
        batch.point(x, p.y, z, w, p.s, zone === "hill" ? -half : half, paint,
          p.s - start.inset, road.length - p.s - finish.inset, deck?.span ?? kind, bend, deck?.lamp, deck?.joint);
        if (physical && Math.abs(w) <= half) vertices.push(x, p.y + RISE, z);
      }
    };
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], n = Math.ceil((b.s - a.s) / 8);
      for (let k = 1; k <= n; ++k) {
        const p = section(road, k === n ? b : road.at(a.s + (b.s - a.s) * k / n));
        const batch = tile(p);
        if (batch !== lastTile) row(batch, previous, !lastTile);
        const first = batch.vertices.length / 3;
        const edge = vertices.length / 3;
        row(batch, p, true);
        for (let j = first; j < first + 4; ++j) {
          batch.indices.push(j - 5, j, j - 4, j - 4, j, j + 1);
        }
        // The crown splits the sloping surface into the same triangle pairs
        // as the visible mesh, including on the inside of every hairpin.
        for (let j = edge; j < edge + 2; ++j) {
          indices.push(j - 3, j, j - 2, j - 2, j, j + 1);
        }
        previous = p;
        lastTile = batch;
      }
    }
  }
  // One flat apron per shared endpoint fills the outside of sharp turns,
  // with identical unmarked asphalt on every arm of a junction.
  for (const [id, { p, radius }] of ends) {
    if (abutments.has(id)) continue;
    const batch = tile(p);
    const first = batch.vertices.length / 3, edge = vertices.length / 3;
    for (let i = -1; i < 20; i++) {
      const angle = Math.PI * i / 10, r = i < 0 ? 0 : radius;
      const x = p.x + r * Math.cos(angle), z = p.z + r * Math.sin(angle);
      batch.point(x, p.y, z, 0, 0, radius, 0);
      vertices.push(x, p.y + RISE, z);
      if (i < 0) continue;
      const next = (i + 1) % 20;
      batch.indices.push(first, first + next + 1, first + i + 1);
      indices.push(edge, edge + next + 1, edge + i + 1);
    }
  }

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
    mesh.addLODLevel(773, null);
    mesh.freezeWorldMatrix();
  }
  const { world, rapier } = phys;
  const road = world.createCollider(rapier.ColliderDesc.trimesh(
    Float32Array.from(vertices), Uint32Array.from(indices),
  ).setCollisionGroups(ROAD).setFriction(1.1));

  return {
    dispose() {
      world.removeCollider(road, false);
      root.dispose(false, false);
    },
  };
}
