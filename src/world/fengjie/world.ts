import { Quaternion, Vector3 } from "../../babylon";
import { CAMERA_QUERY, WHEEL_QUERY } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import type { CarSpec } from "../../vehicle/cars";
import type { RenderContext } from "../../render/scene";
import type { Vec2 } from "../../track/spline";
import { wetStreet } from "../../render/wetStreet";
import { buildBridges, riverMaterial } from "./bridges";
import { Fengjie } from "./land";
import { hillFork } from "./junctions";
import type { MapData, Network, Road } from "./network";
import { buildRoads } from "./roads";
import { buildScenery } from "./scenery";
import { buildRidges } from "./ridges";
import { riverTraffic } from "./shipping";
import { buildTerrain } from "./terrain";

export function onRoad(road: Road, s: number, heading: number) {
  const p = road.at(Math.min(road.length - 8, Math.max(8, s)));
  const reverse = road.oneWay ? road.oneWay < 0 : road.zone !== "roundabout" && Math.cos(p.yaw - heading) < 0;
  const yaw = reverse ? p.yaw + Math.PI : p.yaw;
  // +Z is forward. In the right-handed scene local -X is the right lane.
  const offset = road.oneWay ? 0 : road.half * (road.half >= 7 ? .25 : .45);
  const position = new Vector3(p.x - offset * Math.cos(yaw), p.y + .55, p.z + offset * Math.sin(yaw));
  return { position, yaw };
}

export type Arrival = ReturnType<typeof onRoad> & { fallback?: ReturnType<typeof onRoad>; viewYaw?: number };

export function inCounty({ x, z }: Vec2, margin = 0): boolean {
  return x >= -8600 + margin && x <= 9600 - margin && z >= -7000 + margin && z <= 4300 - margin;
}

/** A wide map needs a little picking tolerance. At street scale, a tap
 * beside the carriageway can target a particular clearing or courtyard. */
export function onMap(map: Fengjie, { x, z }: Vec2, snap: number, level?: "deck" | "land") {
  if (!inCounty({ x, z }, 15)) return;
  const street = map.nearest(x, z, Infinity, level);
  if (!street) return;
  const { road, distance, yaw } = street;
  // The last few metres and the station behind the stop line are closed.
  // A map jump here should face the gate with space to turn around.
  if (road === map.toll && street.s > road.length - 13 && distance < 34) {
    return { road, arrival: inbound(road, true, 26), reason: "收费站关闭" };
  }
  const lane = onRoad(road, street.s, yaw);
  if (level || distance <= Math.max(road.half + 2, snap) || road.zone === "roundabout" && distance <= 22) {
    return { road, arrival: lane, reason: "" };
  }
  const y = map.ground(x, z, street);
  if (map.shore(x, z) < 4 || y < 1) return { road, arrival: lane, reason: "水边" };
  for (const dx of [-2.5, 0, 2.5]) {
    for (const dz of [-2.5, 0, 2.5]) {
      if (Math.abs(map.elevation(x + dx, z + dz) - y) > .41) {
        return { road, arrival: lane, reason: "陡坡" };
      }
    }
  }
  const arrival: Arrival = {
    position: new Vector3(x, y + .55, z), yaw: Math.atan2(street.x - x, street.z - z), fallback: lane,
  };
  return { road, arrival, reason: "" };
}

/** A tap on the crossing can refer to either floor. Only offer the
 * switch when the two drivable surfaces are actually superimposed. */
export function crossing(map: Network, { x, z }: Vec2) {
  const deck = map.nearest(x, z, 12, "deck");
  if (!deck) return;
  const land = map.nearest(x, z, 12, "land");
  if (!land || deck.y - land.y < 5) return;
  return deck.distance <= deck.road.half ? "deck" : "land";
}

/** Drive towards the structure from the adjacent street, so both the
 * upper deck and the space below it can be seen from the driver's seat. */
export interface RoadStart {
  name: string;
  arrival: Arrival;
  bridge?: Road;
  level?: "deck" | "land";
}

const bridgeStart = (map: Network) => onRoad(map.bridge, 631, Math.PI);

/** Look west from the south bank. The first bend frames the cables and
 * river before the three-way junction at the foot of Kuimen Bridge. */
export function scenicStart(map: Network): RoadStart {
  const bank = map.roads.find(r => r.name === "奉利路")!;
  const s = 272;
  return { name: "奉利路 · 南岸江景", arrival: onRoad(bank, s, bank.at(s).yaw + Math.PI) };
}

function inbound(road: Road, atEnd: boolean, distance: number) {
  const s = atEnd ? road.length - distance : distance;
  return onRoad(road, s, road.at(s).yaw + (atEnd ? 0 : Math.PI));
}

export function roadStarts(map: Network) {
  const starts: RoadStart[] = [scenicStart(map), {
    name: map.bridge.name, arrival: bridgeStart(map),
  }];
  // Snap viewpoints to a lane, keeping the car out of the guardrails.
  for (const [name, x, z] of [
    ["盘山公路", -1519, -2669], ["清水桥西口", -1416, -754], ["滨江路 · 白马段", 4554, -2407],
  ] as const) {
    const p = map.nearest(x, z, 8);
    if (p) starts.push({ name, arrival: onRoad(p.road, p.s, p.yaw) });
  }
  // Arrive on the hillside with room to see the bend before the bridge.
  for (const name of ["梅溪河大桥", "九流子大桥"]) {
    const bridge = map.roads.find(r => r.name === name);
    if (!bridge) continue;
    const end = name === "梅溪河大桥" ? bridge.points.at(-1)! : bridge.points[0];
    const touches = (p: Vec2) => p.x === end.x && p.z === end.z;
    const road = map.roads.find(r => r.zone === "hill" && (touches(r.points[0]) || touches(r.points.at(-1)!)));
    if (road) starts.push({ name, arrival: inbound(road, touches(road.points.at(-1)!), 49) });
  }
  for (const bridge of map.overpasses) {
    const p = bridge.at(bridge.crossing);
    starts.push({ name: bridge.name + " · 桥上", arrival: onRoad(bridge, 18, p.yaw), bridge, level: "deck" });
    const lower = map.nearest(p.x, p.z, 24, "land");
    if (lower) {
      const { road, s } = lower;
      const reverse = s <= road.length / 2;
      const gap = reverse ? road.length - s : s;
      let arrival = inbound(road, !reverse, road.length - gap + 117);
      if (gap < 65) {
        // A ramp junction can split the lower street a few metres away.
        const end = reverse ? road.points.at(-1)! : road.points[0];
        const adjacent = map.roads.find(r => r !== road && r.name === road.name &&
          [r.points[0], r.points.at(-1)!].some(q => q.x === end.x && q.z === end.z));
        if (adjacent) arrival = inbound(adjacent, adjacent.points[0].x !== end.x ||
          adjacent.points[0].z !== end.z, 58-gap);
      }
      starts.push({ name: bridge.name + " · 桥下", arrival, bridge, level: "land" });
    }
  }
  for (const bridge of map.viaducts) {
    starts.push({ name: bridge.name, arrival: onRoad(bridge, 14, bridge.at(14).yaw) });
  }
  for (const island of map.islands) {
    const near = (p: Vec2) => Math.hypot(p.x-island.x, p.z-island.z) < island.radius + 8;
    const r = map.roads.find(r => r.zone !== "roundabout" && r.half >= 7 && r.length > 55 &&
      (near(r.points[0]) || near(r.points.at(-1)!)));
    if (r) starts.push({ name: island.name, arrival: inbound(r, near(r.points.at(-1)!), 51) });
  }
  const fork = hillFork(map);
  if (fork) starts.push({ name: "盘山岔路口", arrival: inbound(fork.entry, true, 27) });
  if (map.toll) starts.push({ name: map.toll.name, arrival: inbound(map.toll, true, 47) });
  return starts;
}

/** Check the streamed colliders on confirmation. A car must fit here
 * and have ground under all four tyres. Never hit the player's old body. */
function clearGround(phys: PhysicsWorld, { position: { x, y, z }, yaw }: Arrival, car?: CarSpec) {
  const { world, rapier } = phys;
  const rotation = Quaternion.RotationYawPitchRoll(yaw, 0, 0);
  const height = Math.max(2.2, (car?.profile?.height ?? 0) + .35);
  const length = Math.max(3, (car?.chassisHalf.z ?? 0) + .3);
  if (world.intersectionWithShape({ x, y: y + height/2 - .7, z }, rotation,
    new rapier.Cuboid(1.45, height/2, length), undefined, CAMERA_QUERY)) return false;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const ray = new rapier.Ray({ x, y: y + 1, z }, { x: 0, y: -1, z: 0 });
  for (const u of [-.9, .9]) {
    for (const v of [-Math.max(1.55, car?.wheelLocalPos.rearZ ?? 0), Math.max(1.55, car?.wheelLocalPos.frontZ ?? 0)]) {
      ray.origin.x = x + u * cos + v * sin;
      ray.origin.z = z - u * sin + v * cos;
      const hit = world.castRay(ray, 2, true, undefined, WHEEL_QUERY);
      if (!hit || Math.abs(hit.timeOfImpact - 1.55) > .32) return false;
    }
  }
  return true;
}

/** Choose a road approach, never the centre of a compound or a pier in
 * the water. The two open plazas are entered directly from the roadside. */
export function atPlace(map: Network, place: Network["places"][number]): Arrival {
  const entry = place.kind === "tower" || place.name === "夔州古城"
    ? map.places.find(p => p.kind === "gate")! : place;
  const { road, s, x, y, z } = entry.access;
  // Turn only the chase camera towards the landmark. The car remains
  // aligned with its lane and can pull away without steering first.
  const overlook = (start: Arrival) => ({ ...start,
    viewYaw: Math.atan2(entry.x-start.position.x, entry.z-start.position.z) });
  if (entry.kind === "yangyang") {
    // Across the roundabout the sign is visible between the stair towers.
    const ring = map.islands.find(p => p.name === "人和街转盘");
    const south = ring && map.roads.find(r => r.name === "少陵路" &&
      Math.hypot(r.points[0].x-ring.x,r.points[0].z-ring.z) < ring.radius+8);
    if (south) return overlook(inbound(south, false, 28));
  }
  if (entry.kind === "hotel" || entry.kind === "primary" || entry.kind === "experimental" || entry.kind === "countyHall") {
    const offset = entry.kind === "countyHall" ? -12 : entry.kind === "hotel" ? 3 : 9;
    const p = road.at(s+offset);
    return overlook(onRoad(road,p.s,p.yaw + (offset > 0 ? Math.PI : 0)));
  }
  if (entry.kind === "gate" || entry.kind === "square") {
    const yaw = Math.atan2(entry.x - x, entry.z - z);
    const offset = (entry.kind === "gate" ? -1 : 1) * Math.max(0, road.half - 3);
    return { position: new Vector3(x + offset * Math.sin(yaw), y + .55, z + offset * Math.cos(yaw)), yaw };
  }
  // Approach the larger façades and Yidou Gate from the east. The
  // preceding bend frames them without pointing a car out of its lane.
  const east = ["夔州博物馆", "奉节县人民医院", "宝塔坪码头", "依斗门"].includes(place.name);
  const reverse = east || s < road.length / 2;
  const distance = Math.min(east ? 77 : 58, road.length * .36);
  const p = road.at(s + (reverse ? distance : -distance));
  return onRoad(road, p.s, p.yaw + (reverse ? Math.PI : 0));
}

/** Links can name a destination from the atlas. Never accept an arbitrary
 * transform or height from the URL, especially at a multi-level crossing. */
export function namedStart(map: Network, name: string | null): RoadStart | undefined {
  if (!name) return;
  const key = (s: string) => s.replace(/[·\s]/g, "").replace(/桥桥([上下])$/, "桥$1");
  const wanted = key(name);
  const place = map.places.find(p => key(p.name) === wanted);
  if (place) return { name: place.name, arrival: atPlace(map, place) };
  return roadStarts(map).find(p => key(p.name) === wanted || (p.level === "deck" && p.bridge?.name === wanted));
}

export function buildFengjie(ctx: RenderContext, phys: PhysicsWorld, data: MapData) {
  const map = new Fengjie(data);
  ctx.elevation = map.elevation;
  ctx.setting = "county";
  ctx.daylight.county = true;
  ctx.landscape.setCounty(true);
  for (const [i, deck] of map.overpasses.entries()) {
    const p = deck.at(deck.length/2);
    ctx.landscape.cover(i,p.x,p.y,p.z,p.yaw,deck.length/2,deck.arch ? 10.4 : 12,6);
  }
  const gate = map.sites.find(site => site.kind === "gate")!;
  ctx.landscape.cover(2,gate.x,map.gate.access.y+6,gate.z,gate.yaw,3.1,9.7,4.2);
  const material = riverMaterial(ctx);
  const terrain = buildTerrain(ctx, phys, map);
  const wet = wetStreet(ctx.scene,ctx.daylight,map,ctx.landscape.road);
  const hulls = riverMaterial(ctx,"vessel");
  const boats = riverTraffic(ctx.scene,hulls,terrain.water);
  const ridges = buildRidges(ctx, map, data.relief);
  const streets = buildRoads(ctx, phys, map);
  const bridges = buildBridges(ctx, phys, map, material);
  const scenery = buildScenery(ctx, phys, map, material, terrain.shade);
  const spawn = bridgeStart(map);

  function follow(p: Vec2, seconds: number, velocity?: Vec2) {
    terrain.follow(p.x, p.z, velocity);
    ridges.follow(p.x, p.z);
    boats.follow(p,seconds);
    scenery.update(p, seconds, velocity);
    terrain.shade.update();
    ctx.landscape.shade.update(p);
    ctx.landscape.lamps.update(p);
  }
  function reset(p: Vec2) {
    scenery.reset();
    follow(p, 0);
    phys.world.updateSceneQueries();
  }
  function arrive(point: Arrival, car?: CarSpec): Arrival {
    reset(point.position);
    if (!point.fallback || clearGround(phys, point, car)) return point;
    reset(point.fallback.position);
    return point.fallback;
  }

  return {
    spawn, map, follow, reset, arrive, prepare: terrain.prepare, stream: scenery.stream,
    dispose() {
      scenery.dispose();
      bridges.dispose();
      boats.dispose();
      hulls.dispose();
      wet.dispose();
      streets.dispose();
      ridges.dispose();
      terrain.dispose();
      material.dispose();
      ctx.elevation = undefined;
    },
  };
}
