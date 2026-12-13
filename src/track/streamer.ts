import { RoadClearance } from "./clearance";
import { ROAD } from "../physics/scenery";
/**
 * Streams an infinite track into the scene chunk by chunk.
 *
 *   - Generation is lazy. Only the first chunk is built at construction
 *     time. As the player approaches the front of the live queue, more
 *     chunks are generated and built one at a time.
 *   - Bookkeeping is index-based. We track which chunk the car is currently
 *     "in" (the chunk whose centerline the car is closest to) and recycle
 *     anything more than `BEHIND_KEEP` chunks earlier.
 *
 * Each chunk merges `SEGMENTS_PER_CHUNK` segments into one mesh + Rapier
 * trimesh, so we don't pay per-segment driver overhead while streaming.
 */

import {
  Mesh,
  TransformNode,
  Vector3,
} from "../babylon";
import RAPIER from "@dimforge/rapier3d-compat";
import type { RenderContext } from "../render/scene";
import type { PhysicsWorld } from "../physics/world";
import { EndlessTrackGenerator, type Segment } from "./endless";
import { buildRibbon, type RibbonSpan } from "./ribbon";
import { buildEndlessStartArea } from "./endlessStart";
import { tangentAt, type Vec2 } from "./spline";
import type { SceneryExclusion } from "../world/sceneryExclusion";

const ROAD_WIDTH = 8;
/** Extra road behind the car so the whole vehicle and chase camera start on asphalt. */
const START_ROAD_BACK = 40;
/** Distance from the beginning of that extra road to the vehicle spawn. */
const START_SPAWN_DISTANCE = 18;
/** Distance from the beginning of that extra road to the start gantry. */
const START_GATE_DISTANCE = 30;

/** How many segments are merged into one mesh+collider chunk. */
const SEGMENTS_PER_CHUNK = 3;
/** Keep at least this many chunks live in front of the car's current chunk. */
const AHEAD_CHUNKS = 4;
/** Keep at most this many chunks live behind the car's current chunk. */
const BEHIND_KEEP = 1;

interface Chunk {
  /** Monotonically increasing index assigned at creation. */
  index: number;
  /** Centerline points used by this chunk (including shared join points). */
  centerline: ReadonlyArray<Vec2>;
  /** Cached centroid for cheap "nearest chunk" search. */
  centerX: number;
  centerZ: number;
  meshes: Mesh[];
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
}

export interface EndlessTrack {
  /** Starting point of the track (where the car spawns). */
  spawn: { position: Vector3; yaw: number };
  /** Centerline points emitted so far (used for the minimap; grows as we stream). */
  centerline: ReadonlyArray<Vec2>;
  /** Areas that procedural scenery must leave empty. */
  sceneryExclusions: ReadonlyArray<SceneryExclusion>;
  clearance: RoadClearance;
  /** Call every frame with the car position. */
  update(carPos: { x: number; z: number }): void;
  dispose(): void;
}

export function buildEndlessTrack(
  ctx: RenderContext,
  phys: PhysicsWorld,
  seed: number,
): EndlessTrack {
  const { scene } = ctx;
  const { world, rapier } = phys;

  const clearance = new RoadClearance(ROAD_WIDTH/2);
  const generator = new EndlessTrackGenerator(seed, { startZ: -START_ROAD_BACK });
  const root = new TransformNode("endless.root", scene);

  const segments: Segment[] = [];
  const chunks: Chunk[] = [];
  const fullCenterline: Vec2[] = [];

  // Pull one segment from the generator and append its points to the
  // master centerline (skipping the duplicate join with the previous one).
  function pullSegment(): Segment {
    const seg = generator.next();
    segments.push(seg);
    const start = fullCenterline.length === 0 ? 0 : 1;
    for (let i = start; i < seg.points.length; i++) fullCenterline.push(seg.points[i]);
    return seg;
  }

  // Bootstrap: a couple of segments so we know where to spawn the car and
  // can build at least one chunk under their wheels.
  for (let i = 0; i < SEGMENTS_PER_CHUNK + 1; i++) pullSegment();

  // Spawn on a generous asphalt run-up, facing the first start gantry.
  const firstSeg = segments[0];
  const startC = firstSeg.points[0];
  const t0 = tangentAt(firstSeg.points, 0);
  const yaw = Math.atan2(t0.x, t0.z);
  const spawn = {
    position: new Vector3(
      startC.x + t0.x * START_SPAWN_DISTANCE,
      0.52,
      startC.z + t0.z * START_SPAWN_DISTANCE,
    ),
    yaw,
  };
  const startArea = buildEndlessStartArea(
    ctx,
    phys,
    root,
    {
      x: startC.x + t0.x * START_GATE_DISTANCE,
      z: startC.z + t0.z * START_GATE_DISTANCE,
    },
    yaw,
  );
  const sceneryExclusions = [startArea.sceneryExclusion];

  // ── chunk creation ─────────────────────────────────────────────────────

  let nextSegToBuild = 0;
  let nextChunkIndex = 0;

  function buildOneChunk(): Chunk | null {
    const segs = segments.slice(nextSegToBuild, nextSegToBuild + SEGMENTS_PER_CHUNK);
    if (segs.length < SEGMENTS_PER_CHUNK) return null;
    nextSegToBuild += segs.length;

    // Concatenate the segments' centerlines, dropping duplicate joins.
    const centerline: Vec2[] = [];
    const isFirst = nextChunkIndex === 0;
    for (let i = 0; i < segs.length; i++) {
      const start = i === 0 && isFirst ? 0 : 1;
      for (let j = start; j < segs[i].points.length; j++) centerline.push(segs[i].points[j]);
    }
    if (centerline.length < 2) return null;

    // For chunks beyond the first, prepend the previous chunk's last
    // centerline point so quads bridge cleanly with no visible gap.
    if (!isFirst && chunks.length > 0) {
      const prev = chunks[chunks.length - 1];
      const tail = prev.centerline[prev.centerline.length - 1];
      centerline.unshift({ x: tail.x, z: tail.z });
    }

    const last = segs[segs.length - 1];
    const chunk = buildChunk(ctx, world, rapier, centerline, root, nextChunkIndex, {
      start: segs[0].startDistance,
      end: last.startDistance + last.length,
      startHeading: isFirst ? yaw : segments[nextSegToBuild - segs.length - 1].endHeading,
      endHeading: last.endHeading,
    });
    chunks.push(chunk);
    nextChunkIndex += 1;
    return chunk;
  }

  // Build the first chunk now so something is visible the instant the car
  // spawns. We *don't* build the entire lookahead upfront — that's the
  // user-visible "lazy" feel they asked for.
  buildOneChunk();

  // ── per-frame update ──────────────────────────────────────────────────

  function distance2(ax: number, az: number, bx: number, bz: number): number {
    const dx = ax - bx, dz = az - bz;
    return dx * dx + dz * dz;
  }

  function update(carPos: { x: number; z: number }): void {
    if (chunks.length === 0) {
      ensureSegments();
      buildOneChunk();
      if (chunks.length === 0) return;
    }

    // 1. Find the chunk that contains the centerline point nearest the car.
    //    Per-point search is more reliable than centroid distance on long /
    //    curved chunks, where centroids can be far from the actual path.
    let curIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < chunks.length; i++) {
      const cl = chunks[i].centerline;
      for (let j = 0; j < cl.length; j++) {
        const d2 = distance2(carPos.x, carPos.z, cl[j].x, cl[j].z);
        if (d2 < bestD2) {
          bestD2 = d2;
          curIdx = i;
        }
      }
    }

    // 2. Recycle chunks too far behind. Keep BEHIND_KEEP chunks before the
    //    current one as a safety margin so the car doesn't fall off the
    //    world if it briefly reverses or skids backward.
    while (curIdx > BEHIND_KEEP) {
      disposeChunk(chunks[0], world);
      chunks.shift();
      curIdx -= 1;
    }

    // 3. Stream ahead: build chunks one at a time until we have AHEAD_CHUNKS
    //    chunks live in front of the car's current chunk. We may build more
    //    than one per frame to recover from a single dropped frame, but cap
    //    it so a long pause doesn't stall the main thread.
    let toBuild = AHEAD_CHUNKS - (chunks.length - 1 - curIdx);
    let safety = 4;
    while (toBuild > 0 && safety-- > 0) {
      ensureSegments();
      const built = buildOneChunk();
      if (!built) break;
      toBuild -= 1;
    }
  }

  function ensureSegments(): void {
    while (segments.length - nextSegToBuild < SEGMENTS_PER_CHUNK) pullSegment();
  }

  // ── lifecycle ─────────────────────────────────────────────────────────

  function dispose(): void {
    for (const c of chunks) disposeChunk(c, world);
    chunks.length = 0;
    startArea.dispose();
    root.dispose(false, true);
  }

  return { spawn, centerline: fullCenterline, sceneryExclusions, clearance, update, dispose };
}

// ── chunk construction ────────────────────────────────────────────────────

function buildChunk(
  ctx: RenderContext,
  world: RAPIER.World,
  rapier: typeof RAPIER,
  centerline: ReadonlyArray<Vec2>,
  parent: TransformNode,
  index: number,
  span: RibbonSpan,
): Chunk {
  const { mesh, roadPos, roadIdx } = buildRibbon(
    ctx, parent, `endless.road.${index}`, centerline, ROAD_WIDTH / 2, false, { span },
  );

  // Physics: trimesh of the road surface only.
  const vertices = new Float32Array(roadPos);
  const indices = new Uint32Array(roadIdx);
  const trimeshDesc = rapier.ColliderDesc.trimesh(vertices, indices).setCollisionGroups(ROAD).setFriction(1.1);
  const body = world.createRigidBody(rapier.RigidBodyDesc.fixed());
  const collider = world.createCollider(trimeshDesc, body);

  // Centroid (cheap, used for nearest-chunk lookup).
  let cx = 0, cz = 0;
  for (const p of centerline) { cx += p.x; cz += p.z; }
  cx /= centerline.length;
  cz /= centerline.length;

  return {
    index,
    centerline,
    centerX: cx,
    centerZ: cz,
    meshes: [mesh],
    body,
    collider,
  };
}

function disposeChunk(c: Chunk, world: RAPIER.World): void {
  for (const m of c.meshes) m.dispose();
  world.removeCollider(c.collider, false);
  world.removeRigidBody(c.body);
}
