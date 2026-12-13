import { OBSTACLE, ROAD, SceneryBodies } from "../physics/scenery";
import { RoadClearance } from "./clearance";
import { elevation } from "../world/elevation";
import { buildBarrier } from "./barrier";
import { exterior } from "../render/exterior";
import { SceneryMesh } from "../world/sceneryMesh";
import { buildRibbon } from "./ribbon";
import {
  TransformNode,
  Vector3,
} from "../babylon";
import type { RenderContext } from "../render/scene";
import type { PhysicsWorld } from "../physics/world";
import type RAPIER from "@dimforge/rapier3d-compat";
import { tangentAt, type Vec2 } from "./spline";
import { DEFAULT_ROAD_WIDTH, planCourse } from "./course";

export interface BuiltTrack {
  /** Where the car should spawn. */
  spawn: { position: Vector3; yaw: number };
  /** Smoothed centerline samples (post Catmull-Rom + resample). */
  centerline: ReadonlyArray<Vec2>;
  clearance: RoadClearance;
  /** Root node grouping all visuals so we can dispose them on rebuild. */
  root: TransformNode;
  /** Collider handle so we can free it on rebuild. */
  colliderHandle: number;
  /** Whether the centerline is a loop suitable for lap timing. */
  closed: boolean;
  /** Free meshes + physics. */
  dispose(): void;
}

/**
 * Build a drivable track from a polyline drawn by the player.
 *
 * Pipeline:
 *   raw points -> dedupe -> Catmull-Rom -> resample uniformly -> ribbon
 *
 * Visuals: a single metre-mapped ribbon for the road, markings and shoulders.
 *
 * Physics: a static trimesh of the road surface. The car can also drive off
 * the track because the ground is its own collider.
 */
export function buildPlayerTrack(
  ctx: RenderContext,
  phys: PhysicsWorld,
  drawn: ReadonlyArray<Vec2>,
  opts?: { walls?: boolean; closed?: boolean; roadWidth?: number },
): BuiltTrack | null {
  const roadWidth = Math.max(5, opts?.roadWidth ?? DEFAULT_ROAD_WIDTH);
  const closed = !!opts?.closed;
  const centerline = planCourse(drawn, closed, roadWidth);
  if (!centerline) return null;

  const { scene } = ctx;
  const { world, rapier } = phys;

  const root = new TransformNode("track.root", scene);

  const half = roadWidth / 2;
  const clearance = new RoadClearance(half, closed, true);
  clearance.setCenterline(centerline);
  const props = new SceneryBodies(phys);
  const n = centerline.length;
  const segmentCount = closed ? n : n - 1;
  const fixtures = exterior(scene, ctx.daylight, "track.fixtures");
  const { roadPos, roadIdx } = buildRibbon(ctx, root, "track.road", centerline, half, closed, { clearance });

  const vertices = new Float32Array(roadPos);
  const indices = new Uint32Array(roadIdx);
  const trimeshDesc = rapier.ColliderDesc.trimesh(vertices, indices).setCollisionGroups(ROAD).setFriction(1.1);
  const body = world.createRigidBody(rapier.RigidBodyDesc.fixed());
  const collider = world.createCollider(trimeshDesc, body);

  // ── Optional perimeter walls (for ovals etc.) ──────────────────────────

  const wallExtras: {
    body: RAPIER.RigidBody;
    collider: RAPIER.Collider;
  }[] = [];
  if (opts?.walls) {
    const wallOffset = half + 1.6;
    const wallHeight = 1.4;
    for (const side of [-1, 1] as const) {
      const wPos: number[] = [];
      const wIdx: number[] = [];
      for (let i = 0; i < n; i++) {
        const c = centerline[i];
        const t = tangentAt(centerline, i, closed);
        const nx = t.z * side;
        const nz = -t.x * side;
        const ex = c.x + nx * wallOffset;
        const ez = c.z + nz * wallOffset;
        const h = elevation(ex, ez);
        wPos.push(ex, h + 0.02, ez);
        wPos.push(ex, h + wallHeight, ez);
      }
      for (let i = 0; i < segmentCount; i++) {
        const ni = (i + 1) % n;
        const a = i * 2, b = i * 2 + 1, c2 = ni * 2, d = ni * 2 + 1;
        wIdx.push(a, b, c2, b, d, c2);
      }
      buildBarrier(scene, side, wPos, fixtures).parent = root;

      const verts = new Float32Array(wPos);
      const indsW = new Uint32Array(wIdx);
      const wallDesc = rapier.ColliderDesc.trimesh(verts, indsW).setCollisionGroups(OBSTACLE)
        .setFriction(0.4)
        .setRestitution(0.05);
      const wallBody = world.createRigidBody(rapier.RigidBodyDesc.fixed());
      const wallCol = world.createCollider(wallDesc, wallBody);
      wallExtras.push({ body: wallBody, collider: wallCol });
    }
  }

  // ── Start markers ──────────────────────────────────────────────────────

  const startC = centerline[0];
  const startT = tangentAt(centerline, 0, closed);
  const markers = new SceneryMesh();
  const yaw = Math.atan2(startT.x, startT.z);
  let hasMarker = false;
  for (const side of [-1, 1]) {
    const x = side * (half + .84);
    const u = startC.x + startT.z * x, v = startC.z - startT.x * x;
    if (!clearance.allows(u, v, .39, .12)) continue;
    hasMarker = true;
    const h = elevation(u,v);
    props.box(u, h + 1.11, v, .184, 2.22, .17, yaw);
    props.box(u, h + .188, v, .52, .376, .56, yaw);
    markers.box([.18,.175,.21],x,h+.88,0,.159,1.76,.169);
    markers.box([.51,.465,.48],x,h+.188,0,.52,.376,.56);
    markers.box([.957,.312,.246],x,h+1.78,0,.372,.913,.096);
    for (let i = 0; i < 3; i++) {
      markers.box([.968,.855,.669],x,h+1.519+i*.259,-.056,.373,.093,.024);
    }
  }
  if (hasMarker) {
    const startMarkers = markers.mesh(scene, "track.markers", fixtures);
    startMarkers.position.set(startC.x, 0, startC.z);
    startMarkers.parent = root;
    startMarkers.rotation.y = yaw;
  }

  const spawnPos = new Vector3(startC.x - startT.x * 2.0, 0.52, startC.z - startT.z * 2.0);

  spawnPos.y += elevation(spawnPos.x, spawnPos.z);

  return {
    spawn: { position: spawnPos, yaw },
    centerline,
    clearance,
    root,
    colliderHandle: collider.handle,
    closed,
    dispose() {
      props.dispose();
      root.dispose(false, false);
      world.removeCollider(collider, false);
      world.removeRigidBody(body);
      for (const w of wallExtras) {
        world.removeCollider(w.collider, false);
        world.removeRigidBody(w.body);
      }
      fixtures.dispose();
    },
  };
}

// ── built-in track presets ────────────────────────────────────────────────

/**
 * Each preset returns a polyline (the same shape the designer hands in) so
 * presets reuse the entire smoothing + mesh + collider pipeline.
 */
export interface TrackPreset {
  id: string;
  label: string;
  description: string;
  polyline(): Vec2[];
  walls?: boolean;
  closed?: boolean;
  roadWidth?: number;
}

export const PRESETS: ReadonlyArray<TrackPreset> = [
  {
    id: "infinite-straight",
    label: "Yesterday's Straight / 昨日直线",
    description:
      "Five kilometres through a horizon that always looks familiar.",
    polyline(): Vec2[] {
      return [
        { x: 0, z: -50 },
        { x: 0, z: 5000 },
      ];
    },
  },
  {
    id: "nascar-oval",
    label: "Recurring Loop / 循环梦",
    description:
      "A 1.6 km oval that keeps returning to the same quiet place.",
    walls: true,
    closed: true,
    roadWidth: 12,
    polyline(): Vec2[] {
      const a = 240; // semi-major (along Z)
      const b = 150; // semi-minor (along X)
      const samples = 220;
      const pts: Vec2[] = [];
      for (let i = 0; i < samples; i++) {
        const t = (i / samples) * Math.PI * 2;
        pts.push({ x: Math.sin(t) * b, z: Math.cos(t) * a });
      }
      return pts;
    },
  },
];

export function findPreset(id: string): TrackPreset | undefined {
  return PRESETS.find((p) => p.id === id);
}

/** Build a preset by id. Same return shape as `buildPlayerTrack`. */
export function buildPresetTrack(
  ctx: RenderContext,
  phys: PhysicsWorld,
  presetId: string,
): BuiltTrack | null {
  const preset = findPreset(presetId);
  if (!preset) return null;
  return buildPlayerTrack(ctx, phys, preset.polyline(), {
    walls: preset.walls,
    closed: preset.closed,
    roadWidth: preset.roadWidth,
  });
}
