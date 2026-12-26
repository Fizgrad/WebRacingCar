import type { StreamJobs } from "../streamQueue";
import type { RenderQuality } from "../../render/quality";
import type { Mesh } from "../../babylon";
import { SceneryBodies } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import type { Vec2 } from "../../track/spline";

export const SEED = 500236;

/** Independent of visiting order and the number of random draws made by
 * neighbouring tiles. Use a different salt for each kind of scenery. */
export function tileSeed(x: number, z: number, salt: number) {
  let h = SEED ^ salt ^ Math.imul(x, 73856093) ^ Math.imul(z, 19349663);
  h = Math.imul(h ^ h >>> 16, 0x7feb352d);
  return h ^ h >>> 15;
}

type Install = (bodies: SceneryBodies) => void;
interface Patch extends Vec2 {
  add: Install[];
  bodies?: SceneryBodies;
}

/** A 144 m grove can overhang a render tile by 17 m. Group trunks and
 * tower footprints by their actual centres. Crossing a render boundary
 * needn't bring hundreds of distant Rapier shapes into the world. */
export class NearbyContacts {
  private readonly patches = new Map<number, Patch>();

  add(x: number, z: number, install: Install) {
    const u = Math.floor(x / 32), v = Math.floor(z / 32), key = u + 1024*v;
    let group = this.patches.get(key);
    if (!group) {
      group = { x: u*32 + 16, z: v*32 + 16, add: [] };
      this.patches.set(key, group);
    }
    group.add.push(install);
  }

  follow(phys: PhysicsWorld, x: number, z: number) {
    for (const group of this.patches.values()) {
      const dx = Math.max(0, Math.abs(group.x - x) - 16);
      const dz = Math.max(0, Math.abs(group.z - z) - 16);
      const d2 = dx*dx + dz*dz;
      if (!group.bodies && d2 <= 82*82) {
        group.bodies = new SceneryBodies(phys);
        for (const install of group.add) install(group.bodies);
      } else if (group.bodies && d2 > 104*104) {
        group.bodies.dispose();
        group.bodies = undefined;
      }
    }
  }

  clear() {
    for (const group of this.patches.values()) {
      group.bodies?.dispose();
      group.bodies = undefined;
    }
  }
}

interface Tile {
  mesh: Mesh;
  contacts: NearbyContacts;
}

interface Area {
  u: number;
  v: number;
  tier: number;
  lod: number;
  tile?: Tile;
}

/** Use the nearest edge of a cell, never its centre, for collision and
 * detail. A tiny disabled cache avoids churn during switchbacks. Large
 * jumps dispose it immediately. Empty cells also remember their result. */
export function streamTiles(phys: PhysicsWorld, jobs: StreamJobs, size: number,
  quality: RenderQuality, layer: "skyline" | "forest",
  build: (u: number, v: number, lod: number) => Tile | undefined) {
  const live = new Map<number, Area>(), spare = new Map<number, Area>();
  let lastX = Infinity, lastZ = Infinity, lastTier = -1, lastRange = -1;

  function release(area: Area) {
    area.tile?.contacts.clear();
    area.tile?.mesh.dispose();
  }

  function emptyCache() {
    for (const area of spare.values()) release(area);
    spare.clear();
  }

  return {
    get loaded() { return live.size; },
    update({ x, z }: Vec2) {
      const moved = (x - lastX) ** 2 + (z - lastZ) ** 2;
      const tier = quality.tier;
      const range = quality.range[layer];
      // A paused car can still change its view distance in settings.
      const resized = range !== lastRange;
      if (moved < 14 ** 2 && tier === lastTier && !resized) return;
      const jump = moved > size ** 2 || tier !== lastTier || resized;
      if (jump) emptyCache();
      jobs.clear();
      lastX = x;
      lastZ = z;
      lastTier = tier;
      lastRange = range;
      const distance = (u: number, v: number) => Math.hypot(
        Math.max(0, Math.abs((u + .5) * size - x) - size / 2),
        Math.max(0, Math.abs((v + .5) * size - z) - size / 2),
      );
      for (const [k, area] of live) {
        const d = distance(area.u, area.v);
        if (area.lod === 0 && d > 132) area.tile?.contacts.clear();
        if (d <= range + (resized ? 0 : 32)) continue;
        live.delete(k);
        if (jump || !area.tile) {
          release(area);
          continue;
        }
        area.tile.mesh.setEnabled(false);
        spare.set(k, area);
        if (spare.size > 3) {
          const key = spare.keys().next().value!;
          release(spare.get(key)!);
          spare.delete(key);
        }
      }
      for (let u = Math.floor((x - range) / size); u <= Math.floor((x + range) / size); u++) {
        for (let v = Math.floor((z - range) / size); v <= Math.floor((z + range) / size); v++) {
          const d = distance(u, v);
          if (d > range) continue;
          const k = u + v * 1024;
          let area = live.get(k);
          if (!area && spare.has(k)) {
            area = spare.get(k)!;
            spare.delete(k);
            area.tile!.mesh.setEnabled(true);
            live.set(k, area);
          }
          const near = 110 + tier * 18 + (area?.lod === 0 ? 27 : 0);
          const mid = 213 + tier * 37 + (area?.lod === 1 ? 37 : 0);
          const lod = d < near ? 0 : d < mid ? 1 : 2;
          if (area?.lod === 0 && d <= 132) area.tile?.contacts.follow(phys, x, z);
          if (area && area.lod === lod && (area.tier === tier || lod === 0)) continue;
          const replace = () => {
            if (area) release(area);
            const next = { u, v, tier, lod, tile: build(u, v, lod) };
            live.set(k, next);
            if (!lod) next.tile?.contacts.follow(phys, x, z);
          };
          if (d <= (jobs.arriving ? 46 : 95)) replace();
          else jobs.add({ x:(u+.5)*size, z:(v+.5)*size }, d + (area && area.lod < lod ? 92 : 0), replace);
        }
      }
    },
    dispose() {
      jobs.clear();
      emptyCache();
      for (const area of live.values()) release(area);
      live.clear();
    },
  };
}
