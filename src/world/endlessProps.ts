import { makeRelic, shuffled } from "./relics/deck";
import { relics } from "./relics/catalog";
import type { PhysicsWorld } from "../physics/world";
import { part, SceneryBodies } from "../physics/scenery";
import type { RoadClearance } from "../track/clearance";
import { elevation, localSlope } from "./elevation";
import { solidMesh } from "./site";
import { InstancedMesh, Mesh, Quaternion, TransformNode } from "../babylon";
import type { RenderContext } from "../render/scene";
import { exterior } from "../render/exterior";
import { pond, terrainMaterials } from "./terrain";
import { billboard, fieldProps } from "./vegetation";
import type { Vec2 } from "../track/spline";
import { woodedBank } from "./bank";
import { cottage, marker, outcrop } from "./country";
import { broadleaf, pine } from "./foliage";
import { groundShade } from "./groundShade";
import { indexSamples } from "./nearby";
import { tenement } from "./tenement";
import { terminus } from "./terminus";
import type { MemorySound } from "./memoryRoad";
import { isInsideAnySceneryExclusion, type SceneryExclusion } from "./sceneryExclusion";

const STAMP_SPACING = 12;
// Allow for the follow camera and props offset to either side of a strip.
// Hysteresis avoids rebuilding strips when the car hovers near the threshold.
const SPAWN_RADIUS = 590;
const KEEP_RADIUS = 655;

export interface Roadside {
  readonly loaded: number;
  setCenterline(line: ReadonlyArray<Vec2>): void;
  reset(): void;
  update(carPos: Vec2, elapsed?: number): void;
  nearbySite(carPos: Vec2): (MemorySound & { caption?: string }) | null;
  dispose(): void;
}

interface RoadsideOptions {
  jobs?: import("./streamQueue").StreamJobs;
  seed: number;
  anchors?: readonly Anchor[];
  owns?: (index: number, x: number, z: number, radius: number) => boolean;
  clearance: RoadClearance;
  streaming?: boolean;
  exclusions?: readonly SceneryExclusion[];
  occupied?: (x: number, z: number, padding: number) => boolean;
}

type Placement = [source: Mesh, x: number, z: number, w: number, h: number, d: number,
  yaw: number, elevation?: number, roll?: number];
interface Anchor extends Vec2 {
  tx: number;
  tz: number;
}
interface Strip {
  placements: Placement[];
  footprints: SceneryExclusion[];
}

/** Deterministic 12 m strips, shared by the presets, drawn paths and the
 * endless streamer. Reclaim each strip including its light projections. */
export function buildRoadside(ctx: RenderContext, phys: PhysicsWorld, options: RoadsideOptions): Roadside {
  const { scene, daylight } = ctx;
  const { seed, clearance, streaming = false, exclusions = [], occupied } = options;
  const { closed } = clearance;
  const { anchors, owns, jobs } = options;
  const nearby = anchors && indexSamples(anchors);
  const level = ctx.elevation ?? elevation;
  const spawnRadius = anchors ? 211 : SPAWN_RADIUS;
  const keepRadius = anchors ? 238 : KEEP_RADIUS;
  const root = new TransformNode("roadside.root", scene);
  const terrain = terrainMaterials(scene, daylight);
  const solid = exterior(scene, daylight, "country.siding");
  const plaster = exterior(scene, daylight, "country.tenement", true);
  const proto = {
    pine: pine(scene, terrain.leaf),
    tree: broadleaf(scene, terrain.leaf),
    shrub: broadleaf(scene, terrain.leaf, "shrub"),
    house: cottage(scene, solid), barn: cottage(scene, solid, "barn"),
    stone: outcrop(scene, solid), marker: marker(scene, solid),
    bank: woodedBank(scene, terrain.leaf), shadow: groundShade(scene, daylight, false, !!anchors),
    ...pond(scene, terrain), ...fieldProps(scene, terrain.leaf, solid),
    ...tenement(scene, plaster),
    ...terminus(scene, plaster),
  };
  for (const m of Object.values(proto)) m.parent = root;
  const collection = new Map<string, Mesh>();
  const decorative = new Set<Mesh>([ctx.grass, proto.water, proto.reeds, proto.flowers, proto.tufts, proto.shadow]);
  const upright = new Set<Mesh>([proto.house, proto.barn, proto.tower, proto.block, proto.platform, proto.billboard]);
  const nextRelic = shuffled(relics, mulberry32(seed ^ 0x341fe5d9));
  const stamps = new Map<number, { meshes: InstancedMesh[]; bodies: SceneryBodies }>();
  const sites = new Map<number, InstancedMesh>();
  const clocks = new Map<number, InstancedMesh>();
  let second = -1;
  const layout = new Map<number, Strip>();
  const displaced = streaming || anchors ? undefined : new Set<string>();
  const sparse = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;

  // Centerline we're currently sampling along. We accumulate arc length as
  // it grows so stamp indices remain stable as the streamer appends points.
  let line: ReadonlyArray<Vec2> = [];
  let cumLen: number[] = [];
  let totalLen = 0;

  function setCenterline(newLine: ReadonlyArray<Vec2>): void {
    if (newLine !== line || newLine.length < cumLen.length) {
      for (const {meshes, bodies} of stamps.values()) {
        bodies.dispose();
        for (const mesh of meshes) mesh.dispose();
      }
      stamps.clear();
      sites.clear();
      clocks.clear();
      layout.clear();
      cumLen = [0];
      lastX = Infinity;
    }
    line = newLine;
    clearance.setCenterline(line);
    for (let i = Math.max(1, cumLen.length); i < line.length; i++) {
      const dx = line[i].x - line[i - 1].x;
      const dz = line[i].z - line[i - 1].z;
      cumLen[i] = cumLen[i - 1] + Math.hypot(dx, dz);
    }
    totalLen = cumLen[cumLen.length - 1] ?? 0;
    if (closed && line.length > 1) {
      const a = line[line.length - 1], b = line[0];
      totalLen += Math.hypot(b.x - a.x, b.z - a.z);
    }
  }

  function pointAtArc(s: number): Anchor | null {
    if (line.length < 2 || s <= 0 || s >= totalLen) return null;
    // Binary search the segment containing arc length `s`.
    let lo = 0, hi = closed ? line.length : line.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] <= s) lo = mid; else hi = mid;
    }
    const a = line[lo], b = line[hi % line.length];
    const segLen = Math.max(1e-3, (cumLen[hi] ?? totalLen) - cumLen[lo]);
    const t = (s - cumLen[lo]) / segLen;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    const dx = (b.x - a.x) / segLen;
    const dz = (b.z - a.z) / segLen;
    return { x, z, tx: dx, tz: dz };
  }

  // The endless centreline is monotonic in Z. This bounds both the live
  // window and the road-clearance checks, even after many kilometres.
  function lowerBoundZ(z: number): number {
    let lo = 0, hi = line.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (line[mid].z < z) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function clear(x: number, z: number, padding: number): boolean {
    if (occupied?.(x, z, padding) || isInsideAnySceneryExclusion(x, z, exclusions, padding)) return false;
    return clearance.allows(x, z, padding, closed ? 2.6 : 1.8);
  }

  function plan(idx: number, pt: Anchor): Strip {
    const offset = (lat: number, along = 0) => [
      pt.x + pt.tz * lat + pt.tx * along,
      pt.z - pt.tx * lat + pt.tz * along,
    ];
    const rng = mulberry32(seed ^ idx);
    const placements: Placement[] = [];
    const footprints: SceneryExclusion[] = [];
    function reserve(x: number, z: number, radius: number): boolean {
      if (owns && !owns(idx, x, z, radius)) return false;
      if (!clear(x, z, radius) || isInsideAnySceneryExclusion(x, z, footprints, radius)) return false;
      for (const other of layout.values()) {
        if (isInsideAnySceneryExclusion(x, z, other.footprints, radius)) return false;
      }
      footprints.push({ x, z, radius });
      return true;
    }
    const heading = Math.atan2(pt.tx, pt.tz);
    function add(...placement: Placement) {
      placements.push(placement);
    }
    function meadow(side: number, distance: number) {
      const field = mulberry32(seed ^ idx ^ 5413);
      for (let j = 0; j < (sparse ? 4 : 8); j++) {
        const [x,z] = offset(side * (12 + distance * field()), 14 + field()*43);
        if (!clear(x,z,2)) continue;
        const extent = .83 + 1.21 * field();
        add(proto.flowers, x, z, extent, .73 + field()*.58, extent, field()*5);
      }
    }
    // Each short stretch gets one opportunity, jittered across the verge.
    // Try the other side before giving up at a hairpin. Reserve a circle
    // big enough for any rotation and scale the actual mesh to fit inside.
    const site = mulberry32(seed ^ Math.imul(Math.floor(idx / 3), 0x41fd237));
    if (idx % 3 === (site() < .5 ? 1 : 2)) {
      const side = site() < .5 ? 1 : -1;
      const radius = 3.6 + site() * 2.9;
      const along = (site() - .5) * 9;
      const distance = 7.55 + radius + site() * 5.4;
      for (const d of [side, -side]) {
        const [x, z] = offset(d * distance, along);
        if (!reserve(x, z, radius)) continue;
        // Derive this site's asset independently of which roads were
        // visited first. No need to remember any previous placements.
        const item = anchors ? relics[Math.floor(site() * relics.length)] : nextRelic();
        let mesh = collection.get(item.id);
        if (!mesh) {
          mesh = makeRelic(item, root, plaster);
          collection.set(item.id, mesh);
          if (item.intangible) decorative.add(mesh);
        }
        const { minimum: lo, maximum: hi } = mesh.getBoundingInfo().boundingBox;
        const footprint = Math.hypot(Math.max(-lo.x,hi.x),Math.max(-lo.z,hi.z));
        const scale = Math.min(radius / footprint, (5.7 + site()*5.8) / hi.y);
        const yaw = heading + d * (.67 + site() * .65);
        add(mesh, x, z, scale, scale, scale, yaw);
        add(proto.shadow, x, z, footprint * scale * .74, 1, hi.y * scale * .73, 0);
        break;
      }
    }

    // Claim the whole apartment site before trees, including the strip
    // beneath the power line. Offset along the tangent, never across a bend.
    // Mark the approach before filling neighbouring strips. Low meadow
    // plants are fine here; high crowns shouldn't block the whole platform.
    if (idx % 31 === 5) {
      const side = idx % 62 === 5 ? 1 : -1;
      const [x, z] = offset(51 * side, 73);
      if (reserve(x, z, 24)) {
        const [u, v] = offset(23 * side, 22);
        footprints.push({ x: u, z: v, radius: 12 });
        const yaw = heading + side * .6;
        add(proto.block, x, z, 1, 1, 1, yaw);
        add(proto.floor, x - pt.tz * 5, z + pt.tx * 5, .95, 1, 1, yaw - .23, 23, Math.PI);
        add(proto.shadow, x, z, 16, 1, 12, 0);
        meadow(side, 28);
      }
    } else if (idx % 31 === 20) {
      const side = idx % 62 === 20 ? -1 : 1;
      const [x, z] = offset(38 * side, 75);
      if (reserve(x, z, 20)) {
        for (const along of [26, 49]) {
          const [u, v] = offset(side * (.45 * along + 6), along);
          footprints.push({ x: u, z: v, radius: 13 });
        }
        const yaw = heading + side * .69;
        add(proto.platform, x, z, 1, 1, 1, yaw);
        add(proto.shadow, x, z, 15, 1, 10, 0);
        meadow(side, 16);
      }
    }
    // Outside the starting paddock only: an irregular windbreak behind
    // each fence. Use the same instanced foliage and retirement as the rest.
    if (streaming && idx <= 7) {
      for (const side of [-1, 1]) {
        const field = mulberry32(9931 + idx * 372 + side);
        for (let j = 0; j < (sparse ? 2 : 4); j++) {
          const big = j === 0;
          if (big && idx === (side > 0 ? 3 : 4)) continue;
          const radius = big ? 2.4 : .88;
          const [x, z] = offset(side * (big ? 16 + field() * 8 : 11.6 + field() * 3.7), field() * 9 - 4.5);
          if (!clearance.allows(x, z, radius) || occupied?.(x, z, radius) || isInsideAnySceneryExclusion(x, z, footprints, radius)) continue;
          const size = (big ? 1.18 : .88) * (.66 + field() * .75);
          const kind = big ? (side > 0 ? proto.pine : proto.tree) : proto.shrub;
          const h = big ? size * 1.19 : size;
          add(kind, x, z, size, h, size, field() * 6.28);
          add(proto.shadow, x, z, radius * size, 1, (big ? 4.32 : 1.41) * h, 0);
          footprints.push({ x, z, radius });
        }
      }
    }
    if (streaming) {
      // A denser run on the outside leads the eye into the next bend.
      // The 8 m endless ribbon is monotone; no posts on hand-drawn paths.
      const ahead = pointAtArc(idx * STAMP_SPACING + 23);
      const turn = ahead ? pt.tz * ahead.tx - pt.tx * ahead.tz : 0;
      const bend = Math.abs(turn) > .057;
      if (bend || idx % 4 === 0) {
        for (const side of [-1, 1]) {
          if (bend && side * turn > 0) continue;
          const [x, z] = offset(side * 4.79);
          if (!clearance.allows(x, z, .14, .37) || occupied?.(x, z, .6) || isInsideAnySceneryExclusion(x, z, exclusions, .6)) continue;
          add(proto.guide, x, z, 1, 1, 1, heading);
          add(proto.shadow, x, z, .116, 1, 1.12, 0);
        }
      }
    }
    for (const side of [-1, 1]) {
      const cluster = 0.5 + 0.5 * Math.sin(idx * 0.197 + side * 3.72 + seed % 13);
      const n = Math.floor((sparse ? 2.55 : 4.75) * cluster + rng() * 2.02);
      for (let i = 0; i < n; i++) {
        const lat = side * (9.6 + rng() * 43);
        const along = (rng() - 0.5) * STAMP_SPACING;
        const [x, z] = offset(lat, along);
        const kind = rng();
        const scale = 0.73 + rng() * 0.94;
        const yaw = rng() * Math.PI * 2;
        if (kind < 0.6) {
          const conifer = kind < 0.41;
          const height = scale * (conifer ? 1.26 : 0.98);
          if (!reserve(x, z, scale * 2.4)) continue;
          add(conifer ? proto.pine : proto.tree, x, z, scale, height, scale, yaw);
          add(proto.shadow, x, z, (conifer ? 1.87 : 2.84) * scale, 1, 4.32 * height, 0);
        } else if (kind < 0.95) {
          if (!reserve(x, z, scale * 1.26)) continue;
          add(kind < 0.86 ? proto.shrub : proto.stone, x, z, scale, scale, scale, yaw);
          add(proto.shadow, x, z, 1.28 * scale, 1, 1.41 * scale, 0);
        } else if (kind < 0.981) {
          if (Math.abs(lat) < 20 || !reserve(x, z, 6)) continue;
          add(kind < 0.962 ? proto.barn : proto.house, x, z, 1.24, 1.04, 1.18, heading + side * Math.PI / 2);
          add(proto.shadow, x, z, 4.87, 1, 6.77, 0);
        } else if (reserve(x, z, 1)) {
          add(proto.marker, x, z, 1, 1, 1, heading);
        }
      }
      // Separate bands for ground cover, farm equipment and the water's
      // edge. A second generator keeps this independent of tree placement.
      const detail = mulberry32(seed ^ Math.imul(idx, 86743) ^ side);
      if (anchors) {
        const fringe = mulberry32(seed ^ Math.imul(idx, 276389) ^ side);
        if (fringe() < (sparse ? .39 : .61)) {
          const along = fringe()*11-5.5, length = .53 + fringe()*.58;
          const lat = side * (clearance.halfWidth + 1.67);
          const [x,z] = offset(lat,along);
          if ([-1,0,1].every(k => {
            const [u,v] = offset(lat,along + k*length*3);
            return clearance.allows(u,v,.74,.35);
          })) add(proto.tufts,x,z,.81,.61+.57*fringe(),length,heading);
        }
      }
      // Don't leave a sterile ring around a landmark. Only low ground
      // cover gets to share the clearing, and never the carriageway.
      for (let k = 0; k < (sparse ? 2 : 4); k++) {
        const [x,z] = offset(side * (clearance.halfWidth + 3.69 + detail() * (k ? 9 : 3)), detail()*11 - 5.5);
        const size = .69 + detail()*.94;
        if (!clearance.allows(x,z,2.33*size,.27)) continue;
        if (k % 2) add(proto.flowers, x, z, size, .7 + detail()*.6, size, heading + detail());
        else if (streaming || clearance.allows(x,z,Math.hypot(size * 3.35,5.38),.25)) {
          add(ctx.grass, x, z, size, 1.19 + detail()*.68, .88, heading + (side < 0 ? Math.PI : 0));
        }
      }
      if (idx % 3 === (side === 1 ? 2 : 1)) {
        const [x, z] = offset(side * (16 + detail() * 18));
        const yaw = heading + (detail() - 0.5) * 0.65;
        const kind = detail();
        if (kind < 0.17 && reserve(x, z, 2.81)) {
          add(proto.billboard, x, z, 1, 1, 1, yaw);
          add(proto.shadow, x, z, 2.4, 1, 3.6, 0);
        } else if (kind < 0.76 && reserve(x, z, 1.72)) {
          const hay = kind < .51;
          const cluster = hay ? [[-.772, 0], [.81, 0]] : [[-.38, 0], [.36, .1], [.025, .72]];
          for (const [u, v] of cluster) {
            const px = x + u * Math.cos(yaw) + v * Math.sin(yaw);
            const pz = z - u * Math.sin(yaw) + v * Math.cos(yaw);
            add(hay ? proto.bales : proto.drums, px, pz, 1, 1, 1, yaw);
            add(proto.shadow, px, pz, hay ? .96 : .47, 1, hay ? 1.32 : .91, 0);
          }
        }
      }
      if (!anchors && idx % 11 === (side === 1 ? 7 : 2)) {
        const [x, z] = offset(side * 59);
        const yaw = heading + Math.PI / 2;
        if (reserve(x, z, 15.9)) {
          add(proto.water, x, z, 1, 1, 1, yaw);
          add(proto.reeds, x, z, 1, 1, 1, yaw);
        }
      } else if (idx % 17 === (side === 1 ? 14 : 10)) {
        const [x, z] = offset(side * 58);
        if (reserve(x, z, 3.61)) {
          add(proto.tower, x, z, 1.4, 1.33, 1.4, heading);
          add(proto.shadow, x, z, 3.2, 1, 8, 0);
        }
      }
      // Far trees occupy a separate depth band behind the landmarks.
      if (!anchors && idx % 5 === (side === 1 ? 2 : 4)) {
        const lat = side * (86 + rng() * 39);
        const [x, z] = offset(lat);
        const w = 1.11 + rng() * 0.72, h = 0.81 + rng() * 0.99;
        if (reserve(x, z, 23 * w)) add(proto.bank, x, z, w, h, w, rng() * 6.28);
      }
    }
    return { placements, footprints };
  }

  function spawnStamp(idx: number, pt: Anchor) {
    const strip = layout.get(idx) ?? plan(idx, pt);
    if (!anchors) layout.set(idx, strip);
    const bodies = new SceneryBodies(phys, displaced);
    const meshes = strip.placements.map(([source, x, z, w, h, d, yaw, y = 0, roll = 0]) => {
      const inst = source.createInstance("roadside." + source.name + "." + idx);
      inst.parent = root;
      const ground = level(x,z);
      inst.position.set(x, y + ground, z);
      inst.scaling.set(w, h, d);
      inst.rotation.y = yaw;
      inst.rotation.z = roll;
      if (!y && (anchors ? !upright.has(source) : source !== proto.shadow) && source !== proto.tree && source !== proto.pine) {
        const [dx, dz] = localSlope(x, z, yaw, level);
        inst.rotation.x = -Math.atan(dz);
        inst.rotation.z = Math.atan(dx);
      }
      if (source === proto.block || source === proto.platform) sites.set(idx, inst);
      inst.freezeWorldMatrix();
      if (source === proto.platform) {
        // Inherit the platform's slope and lifetime: never detach the pin.
        const hand = proto.hand.createInstance("roadside.clock." + idx);
        hand.parent = inst;
        hand.position.set(0, 12.3, -5.417);
        hand.rotation.z = -second * Math.PI / 30;
        clocks.set(idx, hand);
      }
      return inst;
    });
    const { ColliderDesc } = phys.rapier;
    for (const [i, inst] of meshes.entries()) {
      const [source, x, z, w, h, , , y] = strip.placements[i];
      if (decorative.has(source) || y) continue;
      const shade = strip.placements[i + 1]?.[0] === proto.shadow ? meshes[i + 1] : undefined;
      if (source === proto.guide) {
        bodies.prop(inst, [part(6, .16, 1.14, .12)], { shade });
      } else if (source === proto.marker) {
        bodies.prop(inst, [part(9, .095, 1.4, .09), part(4, .46, .68, .1, 1.22)]);
      } else if (source === proto.drums) {
        bodies.prop(inst, [ColliderDesc.cylinder(.47, .337).setTranslation(0, .47, 0).setDensity(96)], { shade });
      } else if (source === proto.bales) {
        bodies.prop(inst, [ColliderDesc.cylinder(.69, .7).setTranslation(0, .7, 0).setDensity(104)
          .setRotation(Quaternion.RotationYawPitchRoll(0, 0, Math.PI / 2))], { shade });
      } else if (source === proto.billboard) {
        const shape = (k: number) => k ? part(32, .17, 3.84, .17, 1.92, k * 1.68, .235)
          : part(46, 5, 1.85, .24, 3.27);
        const pieces = [-1, 0, 1];
        bodies.prop(inst, pieces.map(shape), {
          shade,
          fracture: () => pieces.map(k => {
            const node = billboard(k).mesh(scene, "roadside.broken-sign", solid);
            node.parent = root;
            return { node, collider: shape(k) };
          }),
        });
      } else if (source === proto.shrub) {
        bodies.prop(inst, [ColliderDesc.ball(w * .5).setDensity(23).setTranslation(0, h * .5, 0)], { shade });
      } else if (source === proto.pine || source === proto.tree) {
        bodies.trunk(x, level(x, z), z, w * (source === proto.pine ? .12 : .19), h * 4.2);
      } else {
        solidMesh(inst, bodies, undefined, false, level);
      }
    }
    stamps.set(idx, {meshes, bodies});
  }

  let lastX = Infinity, lastZ = Infinity;
  function update(car: Vec2, elapsed = 0): void {
    const tick = Math.floor(elapsed) % 60;
    if (tick !== second) {
      second = tick;
      for (const hand of clocks.values()) hand.rotation.z = -tick * Math.PI / 30;
    }
    if ((!anchors && line.length < 2) || Math.hypot(lastX - car.x, lastZ - car.z) < 5) return;
    jobs?.clear();
    lastX = car.x;
    lastZ = car.z;
    // Arc distance alone would cull scenery across a hairpin or oval.
    const dist2 = (pt: Vec2) => (pt.x - car.x) ** 2 + (pt.z - car.z) ** 2;
    let removed = false;
    for (const [idx, {meshes, bodies}] of stamps) {
      const pt = anchors?.[idx] ?? pointAtArc(idx * STAMP_SPACING);
      if (pt && dist2(pt) <= keepRadius ** 2) continue;
      bodies.dispose();
      for (const m of meshes) m.dispose();
      stamps.delete(idx);
      removed = true;
      clocks.delete(idx);
      sites.delete(idx);
      // Fixed paths can revisit an old strip in a different order; replay
      // its layout exactly. Endless paths only retain the live window.
      if (streaming) layout.delete(idx);
    }

    const lo = streaming ? Math.max(0, lowerBoundZ(car.z - SPAWN_RADIUS) - 1) : 0;
    const hi = streaming ? lowerBoundZ(car.z + SPAWN_RADIUS) : line.length;
    const candidates = nearby?.(car, spawnRadius);
    const from = candidates ? 0 : Math.max(1, Math.ceil(cumLen[lo] / STAMP_SPACING));
    const to = candidates ? candidates.length - 1 : Math.floor((cumLen[hi] ?? totalLen) / STAMP_SPACING);
    for (let n = from; n <= to; n++) {
      const idx = candidates?.[n] ?? n;
      if (stamps.has(idx)) continue;
      const pt = anchors?.[idx] ?? pointAtArc(idx * STAMP_SPACING);
      if (!pt || dist2(pt) > spawnRadius ** 2) continue;
      if (jobs && dist2(pt) > 104 ** 2) jobs.add(pt, Math.sqrt(dist2(pt)) - 20, () => spawnStamp(idx, pt));
      else spawnStamp(idx, pt);
    }
    if (anchors && removed) {
      for (const [id, source] of collection) {
        if (source.instances.length) continue;
        decorative.delete(source);
        source.dispose();
        collection.delete(id);
      }
    }
  }

  function nearbySite(car: Vec2): MemorySound | null {
    let nearest = 103;
    let place: MemorySound | null = null;
    for (const [idx, mesh] of sites) {
      const dx = mesh.position.x - car.x, dz = mesh.position.z - car.z;
      const distance = Math.hypot(dx, dz);
      if (distance < nearest) {
        place = { site: -idx, dx, dz, voice: clocks.has(idx) ? "bell" : "lamp" };
        nearest = distance;
      }
    }
    return place;
  }

  function dispose(): void {
    for (const stamp of stamps.values()) stamp.bodies.dispose();
    stamps.clear();
    clocks.clear();
    sites.clear();
    layout.clear();
    // The noise tile belongs to the render context, not any one track.
    root.dispose(false, false);
    collection.clear();
    terrain.leaf.dispose();
    terrain.water.dispose();
    solid.dispose();
    plaster.dispose();
    proto.shadow.material?.dispose();
  }
  return { get loaded() { return stamps.size; }, setCenterline, update, nearbySite, reset: () => displaced?.clear(), dispose };
}

function mulberry32(a: number): () => number {
  let s = a >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
