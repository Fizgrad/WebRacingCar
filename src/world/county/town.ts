import { Mesh, TransformNode } from "../../babylon";
import type { RenderContext } from "../../render/scene";
import type { PhysicsWorld } from "../../physics/world";
import { SceneryBodies } from "../../physics/scenery";
import { RoadClearance } from "../../track/clearance";
import type { Vec2 } from "../../track/spline";
import type { MemorySound } from "../memoryRoad";
import type { Roadside } from "../endlessProps";
import { elevation, localSlope } from "../elevation";
import { broadleaf } from "../foliage";
import { leafSurface } from "../terrain";
import { groundShade } from "../groundShade";
import { solidMesh } from "../site";
import { ruin, van, weeds } from "./remains";
import { shed, stall, hoarding, neighbourhood } from "./districts";
import { gantry, column, lostFloor } from "./threshold";
import { lampPool } from "./pools";
import type { Vertex } from "../sceneryMesh";
import { frontage, variants, SHOP_WIDTH, SHOP_DEPTH } from "./facades";
import { backdrop, lane, sidewalk } from "./blocks";
import { civic, places, memories } from "./places";
import { bins, busStop, cycle, lines, pole } from "./streetware";
import { Street, available, move, type Frame, type Lot } from "./street";
import { countySurface } from "./surface";
import { Building } from "./signs";
import { random } from "./palette";

interface Block {
  node: TransformNode;
  bodies?: SceneryBodies;
  sources: (Frame & { site: number; id: number })[];
}

const RADIUS = 345;

export function buildCounty(
  ctx: RenderContext,
  phys: PhysicsWorld | null,
  clearance: RoadClearance,
  seed: number,
  streaming: boolean,
  stage?: TransformNode,
): Roadside {
  const { scene, daylight } = ctx;
  const root = new TransformNode("county.root", scene);
  root.parent = stage ?? null;
  const street = new Street(clearance);
  const finish = countySurface(scene, daylight);
  const leaf = leafSurface(scene, daylight);
  const tree = broadleaf(scene, leaf);
  tree.parent = root;
  const shade = groundShade(scene, true, !!stage);
  const pool = lampPool(scene, daylight, !!stage);
  pool.mesh.parent = root;
  const shadeMaterial = shade.material;
  shade.parent = root;
  const blocks = new Map<number, Block>();
  // Reserve footprints in first-visit order on finite routes. Re-entering a
  // hairpin from the opposite direction must restore exactly the same shops.
  // Endless mode only needs the live window, never the entire trip.
  const reserved = new Map<number, Lot[]>();
  const bank = new Map<string, Mesh>();
  const level = stage ? () => 0 : elevation;
  const mobile = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
  const prefab = (key: string, make: (near: boolean) => Building, detail = false) => {
    let proto = bank.get(key);
    if (!proto) {
      proto = make(true).mesh(scene, "county.proto." + key, finish.material);
      proto.isVisible = false;
      proto.parent = root;
      if (detail) {
        const far = make(false).mesh(scene, "county.far." + key, finish.material);
        far.isVisible = false;
        far.parent = proto;
        proto.addLODLevel(mobile ? 44 : 71, far);
      }
      proto.addLODLevel(detail ? 254 : 163, null);
      bank.set(key, proto);
    }
    return proto;
  };

  function create(index: number) {
    const section = new TransformNode("county.block." + index, scene);
    section.parent = root;
    const bodies = phys ? new SceneryBodies(phys) : undefined;
    const lots: Lot[] = [];
    const sources: Block["sources"] = [];
    const origin = index * street.block;
    const here = street.at(origin);
    const neighbors: Lot[] = [];
    for (const [other, footprints] of reserved) {
      if (other === index) break;
      const there = street.at(other * street.block);
      // Two street lengths, two rear yards and their bounding corners.
      if (Math.hypot(here.x - there.x, here.z - there.z) > 2 * street.block + 155) continue;
      for (const lot of footprints) neighbors.push(lot);
    }
    const take = (plot: Lot) => {
      if (!available(plot, clearance, neighbors)) return false;
      lots.push(plot);
      neighbors.push(plot);
      return true;
    };

    const put = (source: Mesh, p: Frame, tilt = false, size = 1, depth = size, dy = 0) => {
      const mesh = source.createInstance("county." + source.name.replace("county.proto.", "") + "." + index);
      mesh.parent = section;
      mesh.position.set(p.x, level(p.x, p.z) + dy, p.z);
      mesh.rotation.y = p.yaw;
      if (tilt && !stage) {
        const [dx, dz] = localSlope(p.x, p.z, p.yaw);
        mesh.rotation.x = -Math.atan(dz);
        mesh.rotation.z = Math.atan(dx);
      }
      mesh.scaling.set(size, size, depth);
      if (!stage) mesh.freezeWorldMatrix();
      return mesh;
    };
    const addBody = (plot: Lot, h: number) => {
      const { x, z, w, d, yaw } = plot;
      bodies?.box(x, level(x, z) + h * 0.5 - 0.51, z, w, h + 1.02, d, yaw);
    };
    const place = (a: Frame, side: number, off: number) => {
      const p = move(a, side * (clearance.halfWidth + off));
      p.yaw += (side * Math.PI) / 2; // Local +Z points away from the driver.
      return p;
    };
    const base = Math.imul(index + 1, 0x1a23d05) ^ seed;
    const { district, flip, offset } = neighbourhood(index, seed);
    const span = Math.min(street.block, street.length - origin);
    if (index % 3 === 1 && span > 34) {
      const pos = street.at(origin + span - 0.32);
      const off = clearance.halfWidth + 2.39;
      const posts = [-off, off].map((d) => ({ ...move(pos, d), w: 0.88, d: 1.04 }));
      if (posts.every((p) => available(p, clearance, neighbors))) {
        const id = Math.floor(index / 3) % 3;
        for (const post of posts) {
          take(post);
          put(prefab("column", column), post);
          addBody(post, 8);
        }
        put(
          prefab("gantry" + id, () => gantry(off * 2, id)),
          pos,
          true,
        );
      }
    }
    const binsPerBlock = Math.min(4, Math.max(1, Math.floor((span + 1) / 13.6)));
    const pitch = span / binsPerBlock;
    const wires = new Building();
    let wired = false;
    let opposite: Vertex | undefined;
    for (const side of [1, -1]) {
      const rng = random(base ^ Math.imul(side, 0x2144ad1));
      let last: Vertex | undefined;
      for (let j = 0; j < binsPerBlock; j++) {
        const s = origin + pitch * (j + 0.5);
        const centre = street.at(s);
        const mayBuild = span > 10;
        const rank = district * 4 + j;
        const lotType = (index * 4 + j + (side === flip ? 0 : 5)) % 12;
        const industrial = district === 2 && lotType % 3 !== 0;
        const market = district === 6;
        const demolition = !industrial && (lotType === 2 || lotType === 11 || (district === 5 && j !== 1));
        const streetEnd = streaming && s < 87;
        const setback = streetEnd ? 10.5 : 5.99;
        const front = place(centre, side, setback + rng() * 0.69);
        const parcel = { ...move(front, 0, SHOP_DEPTH * 0.5), w: SHOP_WIDTH + 0.18, d: SHOP_DEPTH + 0.22 };

        const feature = (rank % 7 === 1 && side === flip) || (rank % 7 === 4 && side === -flip);
        const heritage = (district === 3 || (j === 3 && rng() < 0.39)) && !feature && !industrial;
        // Reserve room for the ticket booths, steps and portico as well as
        // the main building: a crossing can approach from the opposite side.
        const forecourt = { ...move(front, 0, -1.23), w: 12.12, d: 2.5 };
        if (mayBuild && (!feature || available(forecourt, clearance, neighbors)) && take(parcel)) {
          if (feature) {
            const id = Math.floor(rank / 3.5) % places.length;
            put(
              prefab(places[id], (near) => civic(id, near), true),
              front,
            );
            sources.push({ ...front, site: index * 4 + j, id });
            for (const side of [-1, 1]) {
              const booth = id === 0 || id === 3;
              const pillar = {
                ...move(front, side * (booth ? 4.84 : 5.41), booth ? -0.63 : -1.824),
                w: booth ? 1.81 : 0.355,
                d: booth ? 1.3 : 0.394,
              };
              lots.push(pillar);
              neighbors.push(pillar);
              addBody(pillar, 3.55);
            }
          } else if (industrial) {
            put(prefab("shed", shed, true), front);
          } else if (demolition) {
            const ruins = put(
              prefab("ruin" + (rank % 2), () => ruin(rank % 2)),
              front,
            );
            if (bodies) solidMesh(ruins, bodies);
            if (lotType === 2 && !streetEnd) {
              put(prefab("lost-floor", lostFloor), move(front, 0, 2.77), false, 1, 1, 11.83);
            } else if (j % 2 === 0) {
              const fence = { ...move(front, 0, -0.33), w: 11.76, d: 0.26 };
              if (take(fence)) {
                put(prefab("hoarding", hoarding), fence, true);
                addBody(fence, 2.57);
              }
            }
          } else if (heritage) {
            const kind = rank % 2;
            put(
              prefab("lane" + kind, () => lane(kind)),
              front,
            );
            parcel.d = 5.42;
            Object.assign(parcel, move(front, 0, 2.63));
          } else {
            const id = (rank * 5 + (side === flip ? 1 : 0) + offset) % variants;
            put(
              prefab("shop" + id, (near) => frontage(id, near), true),
              front,
            );
          }
          if (feature || !demolition) addBody(parcel, heritage ? 3 : 6);
          put(shade, move(front, 0, 1.5), false, 7.2, 5.1);
        }
        const walk = place(centre, side, 3.29);
        if (available({ ...walk, w: 12.1, d: 4.85 }, clearance, [], 0.08)) {
          put(prefab("walk", sidewalk), walk, true);
        }
        const near = place(centre, side, clearance.closed ? 2.92 : 2.37);
        const coach = feature && Math.floor(rank / 3.5) % places.length === 1;
        if ((demolition || heritage || j === 3) && span > 8) {
          const patch = move(front, 1.35, -0.972);
          if (clearance.allows(patch.x, patch.z, 2.5, 0.32)) put(prefab("weeds", weeds), patch, true);
        }
        if (market && !coach && !(side === 1 && j === 1)) {
          const table = { ...place(centre, side, 3.31), w: 4.42, d: 3.29 };
          if (take(table)) {
            const kind = (j + Number(side > 0)) % 2;
            put(
              prefab("stall" + kind, (near) => stall(kind, near), true),
              table,
              true,
            );
            addBody({ ...table, w: 3.56, d: 1.42 }, 1.34);
            put(shade, table, false, 2.62, 2.07);
          }
        } else if (!streetEnd && (coach || lotType === 7 || (rank === 2 && side === -1))) {
          const parking = { ...place(centre, side, 3.36), w: coach ? 7.66 : 4.46, d: 2.43 };
          if (take(parking)) {
            put(
              prefab(coach ? "bus" : "van", () => van(coach)),
              parking,
              true,
            );
            addBody({ ...parking, d: coach ? 2.23 : 1.85 }, coach ? 2.79 : 2.04);
            put(shade, parking, false, parking.w * 0.56, 1.86);
          }
        } else if (!streetEnd) {
          const choice = (rank + (side === 1 ? 0 : 1)) % 5;
          const sign = choice === 0;
          const who = sign ? "stop" + (index % 8) : choice === 3 ? "bins" : choice === 2 ? "cycle" : "tricycle";
          const item = { ...near, w: 2.68, d: 1.08 };
          if (take(item)) {
            const factory = () => (sign ? busStop(index % 8) : choice === 3 ? bins() : cycle(choice !== 2));

            if (sign) item.yaw -= side * 1.09;
            put(prefab(who, factory), item, true);
            if (sign) bodies?.trunk(item.x, level(item.x, item.z), item.z, 0.116, 3.81);
            else addBody({ ...item, w: choice === 3 ? 1.41 : 1.89, d: choice === 2 ? 0.42 : 0.92 }, 1.09);
            put(shade, item, false, 1.18, 0.69);
          }
        }
        const treePlot = {
          ...place(street.at(s - 3.31), side, streetEnd ? (side > 0 ? 6.4 : 8.44) : 3.143),
          w: 2.96,
          d: 2.76,
        };
        if (span > 9 && rng() < 0.43 && take(treePlot)) {
          put(tree, treePlot, false, 1.18);
          bodies?.trunk(treePlot.x, level(treePlot.x, treePlot.z), treePlot.z, 0.194, 4.2);
          put(shade, treePlot, false, 2.51, 4.32);
        }
        if (j % 2 === 0 && span > 12) {
          const support = {
            ...place(street.at(s + 3.5), side, streetEnd ? (side > 0 ? 5.17 : 7.59) : 1.62),
            w: 0.62,
            d: 0.62,
          };
          if (take(support)) {
            const lit = (side === 1) === (j === 0);
            put(
              prefab("pole" + Number(lit), () => pole(lit ? 0 : 1)),
              support,
            );
            if (lit) put(pool.mesh, move(support, 0, -2.34), false, 4.77, 3.58);
            const h = level(support.x, support.z);
            bodies?.trunk(support.x, h, support.z, 0.16, 8.75);
            const point: Vertex = [support.x, h, support.z];
            if (last) {
              lines(wires, last, point, centre.yaw);
              wired = true;
            }
            if (j === 0) {
              if (opposite) {
                lines(wires, opposite, point, centre.yaw, true);
                wired = true;
              }
              opposite = point;
            }
            last = point;
          }
        }

        for (let row = 0; row < 2; row++) {
          if (j % 2 !== row || !mayBuild) continue;
          const lot = { ...place(centre, side, 25.61 + row * 21 + rng() * 4), w: 16.1, d: 10.25 };
          if (take(lot)) {
            const id = Math.floor(rng() * 5);
            put(
              prefab("yard" + id, () => backdrop(id)),
              lot,
            );
            addBody(lot, 7);
          }
        }
      }
    }
    if (wired) wires.mesh(scene, "county.wires." + index, finish.material).parent = section;
    reserved.set(index, lots);
    blocks.set(index, { node: section, bodies, sources });
  }
  let lastX = Infinity,
    lastZ = Infinity;
  function update(p: Vec2) {
    if (!street.length || Math.hypot(p.x - lastX, p.z - lastZ) < 6) return;
    lastX = p.x;
    lastZ = p.z;
    const distance = (i: number) => {
      const a = street.at(Math.min((i + 0.5) * street.block, street.length));
      return Math.hypot(a.x - p.x, a.z - p.z);
    };
    for (const [idx, b] of blocks) {
      if (distance(idx) < RADIUS + 72) continue;
      b.bodies?.dispose();
      b.node.dispose();
      blocks.delete(idx);
      if (streaming) reserved.delete(idx);
    }
    const [lo, hi] = street.range(p, streaming, RADIUS + 30);
    for (let idx = lo; idx <= hi; idx++) {
      if (!blocks.has(idx) && distance(idx) < RADIUS) create(idx);
    }
  }
  function nearbySite(p: Vec2) {
    let nearest = 84,
      choice: (MemorySound & { caption: string }) | null = null;
    for (const b of blocks.values())
      for (const source of b.sources) {
        const dx = source.x - p.x,
          dz = source.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist >= nearest) continue;
        const [voice, caption] = memories[source.id];
        choice = { site: source.site, voice, caption, dx, dz };
        nearest = dist;
      }
    return choice;
  }

  return {
    setCenterline(points) {
      street.setCenterline(points);
    },
    update,
    nearbySite,
    dispose() {
      for (const b of blocks.values()) b.bodies?.dispose();
      blocks.clear();
      bank.clear();
      reserved.clear();
      root.dispose(false, false);
      shadeMaterial?.dispose();
      pool.mat.dispose();
      finish.dispose();
      leaf.dispose();
    },
  };
}
export function previewTown(ctx: RenderContext, stage: TransformNode) {
  const town = buildCounty(ctx, null, new RoadClearance(5.6), 1997, false, stage);
  town.setCenterline([
    { x: 0, z: -12 },
    { x: 0, z: 152 },
  ]);
  town.update({ x: 0, z: 0 });
  return town;
}
