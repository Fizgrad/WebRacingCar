import type { ShaderMaterial } from "../../babylon";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import { RoadClearance } from "../../track/clearance";
import type { Vec2 } from "../../track/spline";
import { move, type Lot } from "../county/street";
import { buildCounty, type TownBlock } from "../county/town";
import { buildRoadside } from "../endlessProps";
import type { Fengjie } from "./land";
import { buildLandmarks } from "./landmarks";
import { buildGuardrails } from "./guardrails";
import { buildWoods } from "./woods";
import { buildSkyline } from "./skyline";
import { StreamQueue } from "../streamQueue";
import { SEED } from "./stream";
import type { Road } from "./network";
import type { canopyShade } from "./canopy";

/** Share the complete street index between the existing two prop builders.
 * A street on the other side of a bend is just as important as the local one. */
class PlotClearance extends RoadClearance {
  constructor(private readonly map: Fengjie, private readonly country: boolean) {
    super(4);
  }

  override allows(x: number, z: number, radius: number, shoulder = 1.35) {
    if (!this.map.allows(x, z, radius, shoulder) || this.map.shore(x, z) < radius + 2 ||
        this.map.reserved(x, z, radius)) return false;
    if (this.country) {
      const street = this.map.nearest(x, z, 78 + radius);
      if (street && street.road.zone !== "hill") return false;
      // Large props need a usable terrace. Keep trees and ground cover on
      // steep slopes, but skip sites where a building would hang in space.
      if (radius >= 3.5) {
        const y = this.map.elevation(x, z);
        const d = radius * .69;
        const maxRise = .21 + d * .115;
        if (Math.abs(this.map.elevation(x - d, z) - y) > maxRise ||
            Math.abs(this.map.elevation(x + d, z) - y) > maxRise ||
            Math.abs(this.map.elevation(x, z - d) - y) > maxRise ||
            Math.abs(this.map.elevation(x, z + d) - y) > maxRise) return false;
      }
    }
    return true;
  }
}

export function buildScenery(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie, material: ShaderMaterial,
  shade: ReturnType<typeof canopyShade>) {
  const town: TownBlock[] = [];
  const anchors: (Vec2 & { tx: number; tz: number; road: Road; s: number })[] = [];
  for (const road of map.roads) {
    if (road.zone === "bridge" || road.zone === "roundabout") continue;
    if (road.zone === "hill") {
      for (let s = 12; s < road.length - 8; s += 19) {
        const { x, z, yaw } = road.at(s);
        anchors.push({ x, z, road, s, tx: Math.sin(yaw), tz: Math.cos(yaw) });
      }
    } else {
      const n = Math.max(1, Math.round(road.length / 57)), span = road.length / n;
      for (let i = 0; i < n; i++) {
        town.push({
          road, center: road.at((i + .5) * span), origin: i * span,
          span, half: road.half, riverside: road.zone === "bank",
        });
      }
    }
  }

  // Assign every corner to its nearest street interval. Blocks can now be
  // generated in either order without both claiming the inside of a bend.
  function owns(block: TownBlock, plot: Lot) {
    const { w, d } = plot;
    const y = map.elevation(plot.x, plot.z);
    for (const u of [-.5, .5]) {
      for (const v of [-.5, .5]) {
        const { x, z } = move(plot, u * w, v * d);
        const hit = map.nearest(x, z, 52);
        if (!hit || hit.road !== block.road || hit.s < block.origin || hit.s > block.origin + block.span) return false;
        // No parked vans, market stalls or houses balancing over a cliff.
        if (w > 2 && Math.abs(map.ground(x, z, hit) - y) > (d > 5 ? 2.18 : .43)) return false;
      }
    }
    return true;
  }

  const seed = SEED;
  const queue = new StreamQueue();
  const skyline = buildSkyline(ctx, phys, map, town, owns, queue.layer());
  const bridge = map.bridge;
  const north = bridge.at(74), south = bridge.at(bridge.length - 74);
  const streets = buildCounty(ctx, phys, new PlotClearance(map, false), seed, false, undefined, {
    blocks: town, owns, jobs: queue.layer(),
    directions: [
      { ...north, yaw: north.yaw + Math.PI, half: bridge.half, left: "诗城路", right: "滨江路" },
      { ...south, half: bridge.half, left: "奉利路", right: "甘钦线" },
    ],
  });
  const hills = buildRoadside(ctx, phys, {
    seed, jobs: queue.layer(), clearance: new PlotClearance(map, true), anchors,
    owns(index, x, z, radius) {
      const anchor = anchors[index];
      const hit = map.nearest(x, z, 135);
      if (!hit || hit.road !== anchor.road) return false;
      if (radius > 9) return hit.distance > 39;
      return Math.abs(anchor.s - hit.s) + radius <= 9.5;
    },
  });
  const landmarks = buildLandmarks(ctx, phys, map, streets, material);
  const guards = buildGuardrails(ctx, phys, map, streets.surface, queue.layer());
  const woods = buildWoods(ctx, phys, map, queue.layer(), shade);
  let site: ReturnType<typeof streets.nearbySite> = null;
  let nextSite = 0, arriving = false;

  return {
    stream: {
      get loaded() { return skyline.loaded + woods.loaded + streets.loaded + hills.loaded; },
      get pending() { return queue.pending; },
    },
    update(position: Vec2, time: number, velocity?: Vec2) {
      // The car starts stationary after relocation. First install all
      // objects that can reach it, then fill the usual high-speed radius.
      queue.arriving = arriving;
      arriving = false;
      skyline.update(position);
      landmarks.update(position);
      woods.update(position);
      guards.update(position);
      streets.update(position, time);
      hills.update(position, time);
      queue.run(position, velocity, ctx.daylight.quality.detail.budget);
      if (time >= nextSite || time + .13 < nextSite) {
        site = streets.nearbySite(position) ?? hills.nearbySite(position);
        nextSite = time + .12;
      }
      return site;
    },
    reset() {
      nextSite = 0;
      arriving = true;
      guards.reset();
      streets.reset();
      hills.reset();
      phys.breakables.reset();
    },
    dispose() {
      queue.clear();
      skyline.dispose();
      woods.dispose();
      guards.dispose();
      landmarks.dispose();
      streets.dispose();
      hills.dispose();
    },
  };
}
