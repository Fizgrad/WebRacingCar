import { Mesh, TransformNode, type ShaderMaterial } from "../../babylon";
import { Wall } from "../../render/occlusion";
import { registerWall } from "../../render/visibility";
import type { RenderContext } from "../../render/scene";
import type { PhysicsWorld } from "../../physics/world";
import { part, SceneryBodies } from "../../physics/scenery";
import { RoadClearance } from "../../track/clearance";
import type { Vec2 } from "../../track/spline";
import type { MemorySound } from "../memoryRoad";
import type { Roadside } from "../endlessProps";
import { elevation, localSlope } from "../elevation";
import { broadleaf } from "../foliage";
import { detailedBroadleaf } from "../broadleaf";
import { leafSurface } from "../terrain";
import { groundShade } from "../groundShade";
import { indexSamples } from "../nearby";
import { solidMesh } from "../site";
import { ruin, van, weeds } from "./remains";
import { crate, shed, stall, hoarding, neighbourhood } from "./districts";
import { gantry, column, directionBoard, lostFloor } from "./threshold";
import { lampMist, lampPool } from "./pools";
import type { Vertex } from "../sceneryMesh";
import { frontage, variants, SHOP_WIDTH, SHOP_DEPTH } from "./facades";
import { homeHeight, parcelsIn, quarterOf, shopElevation, shopHouse } from "./residences";
import { estateGate, shopFronts } from "./frontage";
import { backdrop, lane } from "./blocks";
import { sidewalk } from "./sidewalk";
import { civic, places, memories } from "./places";
import { bin, busStop, cycle, hedge, lines, magnolia, pole } from "./streetware";
import { Street, available, move, type Frame, type Lot } from "./street";
import { countySurface } from "./surface";
import { Building, streetNames } from "./signs";
import { random } from "./palette";

interface Block {
  node: TransformNode;
  distant: boolean;
  bodies?: SceneryBodies;
  sources: (Frame & { site: number; id: number })[];
}

export interface TownBlock {
  road: { name: string; at(metres: number): Frame };
  center: Frame;
  origin: number;
  span: number;
  half: number;
  riverside: boolean;
  lowRise?: boolean;
}

interface TownPlan {
  jobs: import("../streamQueue").StreamJobs;
  blocks: TownBlock[];
  owns: (block: TownBlock, plot: Lot) => boolean;
  canEnter?: (entry: Frame) => boolean;
  directions: (Frame & { y: number; half: number; left: string; right: string })[];
}

export interface TownAssets {
  surface: ShaderMaterial;
  tree: Mesh;
}

// The old spline scenes still exercise the breakable props in the
// scenery suite. Keep those factories out of the mapped game's bundle.
function splineAssets() {
  return { gantry, column, lostFloor, ruin, hoarding, shed, lane, backdrop,
    civic, places, memories, frontage, variants };
}

export function buildCounty(
  ctx: RenderContext,
  phys: PhysicsWorld | null,
  clearance: RoadClearance,
  seed: number,
  streaming: boolean,
  stage?: TransformNode,
) {
  return buildStreets(ctx, phys, clearance, seed, { streaming, stage, classic: splineAssets() });
}

type StreetLayout =
  | { layout: TownPlan; streaming?: never; stage?: never; classic?: never }
  | { classic: ReturnType<typeof splineAssets>; streaming: boolean; stage?: TransformNode; layout?: never };

export function buildStreets(
  ctx: RenderContext,
  phys: PhysicsWorld | null,
  clearance: RoadClearance,
  seed: number,
  { layout, classic, streaming = false, stage }: StreetLayout,
): Roadside & TownAssets {
  const { scene, daylight } = ctx;
  const root = new TransformNode("county.root", scene);
  root.parent = stage ?? null;
  const route = new Street(clearance);
  const plan = layout?.blocks;
  const jobs = layout?.jobs;
  // A block can extend 50 m closer than its centre. Load its silhouette
  // before the fade begins and only allocate contacts in the inner ring.
  const radius = plan ? 216 : 345;
  const nearby = plan && indexSamples(plan.map(b => b.center));
  const center = (i: number) => plan?.[i].center ?? route.at(Math.min((i + .5) * route.block, route.length));
  const finish = countySurface(scene, daylight, ctx.landscape.shade);
  for (const { x, y, z, yaw, half, left, right } of layout?.directions ?? []) {
    const board = directionBoard(half, left, right).mesh(scene, "county.directions", finish.material);
    board.parent = root;
    board.position.set(x, y, z);
    board.rotation.y = yaw;
    board.addLODLevel(325, null);
    board.freezeWorldMatrix();
  }
  const leaf = leafSurface(scene, daylight);
  const tree = broadleaf(scene, leaf, "tree", daylight.quality, true);
  tree.parent = root;
  if (plan) tree.addLODLevel(163, null);
  const silhouettes = new Set([tree]);
  const bed = plan && hedge(true).mesh(scene, "hedge.proto", leaf);
  if (bed) {
    const far = hedge(false).mesh(scene, "hedge.proto.far", leaf);
    far.parent = bed;
    bed.parent = root;
    bed.isVisible = far.isVisible = false;
    bed.addLODLevel(36, far);
    bed.addLODLevel(154, null);
    detailedBroadleaf(bed, leaf, "hedge", daylight.quality);
    silhouettes.add(bed);
  }
  const shade = groundShade(scene, daylight, true, !!stage || !!plan);
  const pool = lampPool(scene, daylight, !!stage || !!plan);
  pool.mesh.parent = root;
  const mist = plan && lampMist(scene,daylight);
  if (mist) mist.mesh.parent = root;
  const shadeMaterial = shade.material;
  shade.parent = root;
  const blocks = new Map<number, Block>();
  const displaced = streaming || plan ? undefined : new Set<string>();
  // Spline scenes reserve a succession of footprints. The county instead
  // assigns each plot to its own section of road and stores no lot history.
  const reserved = new Map<number, Lot[]>();
  const bank = new Map<string, Mesh>();
  const facades = new Map<Mesh, (near: boolean) => Building>();
  const level = stage ? () => 0 : ctx.elevation ?? elevation;
  const mobile = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
  function applyDistances(proto: Mesh) {
    if (!plan) return;
    const { facade, props } = daylight.quality.detail;
    for (const level of proto.getLODLevels()) {
      level.distanceOrScreenCoverage = level.mesh ? facade : silhouettes.has(proto) ? 168 : props;
    }
  }
  const prefab = (key: string, make: (near: boolean) => Building, detail = false) => {
    let proto = bank.get(key);
    if (!proto) {
      proto = make(true).mesh(scene, "county.proto." + key, finish.material);
      proto.isVisible = false;
      proto.parent = root;
      if (detail) {
        const far = make(false).mesh(scene, "county.far." + key, plan ? finish.far : finish.material);
        far.isVisible = false;
        far.parent = proto;
        proto.addLODLevel(mobile ? 41 : 57, far);
      }
      const large = (detail && !key.startsWith("crate")) || /^(ruin|lane|yard|pole|lost-floor)/.test(key);
      if (large) silhouettes.add(proto);
      proto.addLODLevel(plan ? large ? 168 : 94 : detail ? 254 : 163, null);
      applyDistances(proto);
      bank.set(key, proto);
      if (plan && key.startsWith("shop.")) facades.set(proto, make);
    }
    return proto;
  };

  function create(index: number, distant: boolean) {
    const section = new TransformNode("county.block." + index, scene);
    section.parent = root;
    const bodies = phys && !distant ? new SceneryBodies(phys, displaced) : undefined;
    const lots: Lot[] = [];
    const sources: Block["sources"] = [];
    const block = plan?.[index];
    const street = block?.road ?? route;
    const half = block?.half ?? clearance.halfWidth;
    const quarter = quarterOf(block);
    const boulevard = block && (quarter !== "lane" || block.road.name.endsWith("匝道") || block.road.name === "诗城一路");
    const origin = block?.origin ?? index * route.block;
    const here = street.at(origin);
    const neighbors: Lot[] = [];
    for (const [other, footprints] of reserved) {
      if (other === index) break;
      const there = plan ? plan[other].center : route.at(other * route.block);
      // Two street lengths, two rear yards and their bounding corners.
      if (Math.hypot(here.x - there.x, here.z - there.z) > 2 * route.block + 155) continue;
      for (const lot of footprints) neighbors.push(lot);
    }
    const take = (plot: Lot, check?: (plot: Lot) => boolean) => {
      if (layout && block && !layout.owns(block, plot)) return false;
      if (!available(plot, clearance, neighbors)) return false;
      if (check && !check(plot)) return false;
      lots.push(plot);
      neighbors.push(plot);
      return true;
    };

    const put = (source: Mesh, p: Frame, tilt = false, size = 1, depth = size, dy = 0, width = size) => {
      // Continue to reserve all plots and consume the same random stream
      // in both rings. Only near blocks use this return value for physics.
      if (distant && !silhouettes.has(source)) return source;
      const mesh = source.createInstance("county." + source.name.replace("county.proto.", "") + "." + index);
      mesh.parent = section;
      mesh.position.set(p.x, level(p.x, p.z) + dy, p.z);
      mesh.rotation.y = p.yaw;
      if ((tilt || (plan && (source === shade || source === pool.mesh))) && !stage) {
        const [dx, dz] = localSlope(p.x, p.z, p.yaw, level);
        mesh.rotation.x = -Math.atan(dz);
        mesh.rotation.z = Math.atan(dx);
      }
      mesh.scaling.set(width, size, depth);
      if (!stage) mesh.freezeWorldMatrix();
      return mesh;
    };
    const addBody = (plot: Lot, h: number) => {
      const { x, z, w, d, yaw } = plot;
      if (plan && w>9 && d>7) ctx.landscape.shade.add(section, { ...plot, h });
      bodies?.box(x, level(x, z) + h * 0.5 - 0.51, z, w, h + 1.02, d, yaw);
    };
    const place = (a: Frame, side: number, off: number) => {
      const p = move(a, side * (half + off));
      p.yaw += (side * Math.PI) / 2; // Local +Z points away from the driver.
      return p;
    };
    const base = Math.imul(index + 1, 0x1a23d05) ^ seed;
    const planting = random(base ^ 0x326ac8);
    const gaps: { plot: Lot; treeChance: number }[] = [];
    function plantTree(plot: Lot, size: number) {
      const node = put(tree, plot, false, size);
      const scale = size / 1.18;
      if (plan) ctx.landscape.shade.add(section, { x:plot.x, z:plot.z, r:2.32*scale, h:6.38*scale });
      bodies?.trunk(plot.x, node.position.y, plot.z, .194*scale, 4.2*scale);
      put(shade, plot, false, 2.51*scale, 4.32*scale);
    }
    function plantShrubs(plot: Lot) {
      if (!bed) return;
      const p = planting() < .5 ? plot : { ...plot, yaw: plot.yaw + Math.PI };
      put(bed, p, true, .83 + planting()*.38, .88 + planting()*.18, 0, .81 + planting()*.19);
    }
    function placeGate(front: Frame) {
      const entry = { ...move(front,0,1.8), w:13, d:1.18 };
      if (!layout?.canEnter || !take(entry,layout.canEnter)) return false;
      const modern = quarter === "river";
      put(prefab("gate." + Number(modern), near => estateGate(modern,near), true), entry);
      // The opening is reserved for access. Only the piers and the low
      // walls either side of the 6.4 m passage are solid.
      const ground = level(entry.x,entry.z);
      for (const sign of [-1,1]) {
        const wing = move(entry,sign*4.81);
        const pier = move(entry,sign*3.69);
        bodies?.box(wing.x,ground+.62,wing.z,3.19,2.34,.66,wing.yaw);
        bodies?.box(pier.x,ground+1.12,pier.z,.96,3.34,1.03,pier.yaw);
        put(shade, wing, false, 1.95, 1.12);
        for (const d of [7.74,10.04,12.34]) {
          const plot = { ...move(entry,sign*d), w:2.17, d:1.14 };
          gaps.push({ plot, treeChance:0 });
        }
      }
      return true;
    }
    const { district, flip, offset } = neighbourhood(index, seed);
    const span = block?.span ?? Math.min(route.block, route.length - origin);
    if (classic && index % 3 === 1 && span > 34) {
      const pos = street.at(origin + span - 0.32);
      const off = half + 2.39;
      const posts = [-off, off].map((d) => ({ ...move(pos, d), w: 0.88, d: 1.04 }));
      if (posts.every((p) => available(p, clearance, neighbors))) {
        const id = Math.floor(index / 3) % 3;
        for (const post of posts) {
          take(post);
          put(prefab("column", classic.column), post);
          addBody(post, 8);
        }
        put(
          prefab("gantry" + id, () => classic.gantry(off * 2, id)),
          pos,
          true,
        );
      }
    }
    const binsPerBlock = parcelsIn(span);
    const pitch = span / binsPerBlock;
    const shops = block && layout ? shopFronts(block,index,seed,layout.owns,clearance) : [];
    for (const { front, plot, id } of shops) {
      neighbors.push(plot);
      const building=put(prefab("shop." + quarter + id, near => shopHouse(quarter,id,near,daylight.quality.tier), true), front);
      if (!stage && building.isAnInstance) {
        // Both LODs start with the same 12 x 8.95 m solid shop body.
        const middle = move(front,0,4.55);
        const y = building.position.y;
        registerWall(new Wall(building,middle.x,middle.z,front.yaw,11.6,8.6,y-2,
          y+shopElevation(quarter,id).height-.2));
      }
      finish.reflections?.add(section,front,building.position.y,shopElevation(quarter,id));
      addBody(plot, homeHeight(quarter,id));
      put(shade, move(front, 0, 1.5), false, 7.2, 5.1);
    }
    const wires = new Building();
    let wired = false;
    let opposite: Vertex | undefined;
    for (const side of [1, -1]) {
      const rng = random(base ^ Math.imul(side, 0x2144ad1));
      let gatePlaced = false;
      let last: Vertex | undefined;
      for (let j = 0; j < binsPerBlock; j++) {
        const s = origin + pitch * (j + 0.5);
        const centre = street.at(s);
        const mayBuild = span > 10 && !(block?.riverside && side < 0);
        const rank = district * 4 + j;
        const lotType = (index * 4 + j + (side === flip ? 0 : 5)) % 12;
        const industrial = classic && district === 2 && lotType % 3 !== 0;
        const storefront = shops.some(shop => shop.side === side && shop.bin === j);
        const opening = block && mayBuild && !storefront && pitch > 13;
        const market = district === 6 && (!plan || (quarter === "lane" && storefront));
        const demolition = classic && !industrial && (lotType === 2 || lotType === 11 || (district === 5 && j !== 1));
        const streetEnd = streaming && s < 87;
        const setback = streetEnd ? 10.5 : 5.99;
        const front = place(centre, side, plan ? 6.3 : setback + rng() * 0.69);
        const gate = opening && !block.lowRise && !gatePlaced && !block.riverside && !block.road.name.endsWith("匝道") &&
          (index%2 === 0) === (side > 0) && placeGate(front);
        if (gate) gatePlaced = true;

        // The classic spline scene selects its own shops and civic buildings.
        const feature = !!classic && ((rank % 7 === 1 && side === flip) || (rank % 7 === 4 && side === -flip));
        const heritage = classic && (district === 3 || (j === 3 && rng() < 0.39)) && !feature && !industrial;
        // Reserve room for the ticket booths, steps and portico as well as
        // the main building: a crossing can approach from the opposite side.
        const forecourt = feature && { ...move(front, 0, -1.23), w: 12.12, d: 2.5 };
        const parcel = classic && mayBuild && { ...move(front, 0, SHOP_DEPTH * 0.5), w: SHOP_WIDTH + 0.18, d: SHOP_DEPTH + 0.22 };
        if (classic && parcel && (!forecourt || available(forecourt, clearance, neighbors)) && take(parcel)) {
          const height = heritage ? 3 : 6;
          if (feature) {
            const id = Math.floor(rank / 3.5) % classic.places.length;
            put(
              prefab(classic.places[id], (near) => classic.civic(id, near), true),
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
            put(prefab("shed", classic.shed, true), front);
          } else if (demolition) {
            const ruins = put(
              prefab("ruin" + (rank % 2), () => classic.ruin(rank % 2)),
              front,
            );
            if (bodies) solidMesh(ruins, bodies, undefined, false, level);
            if (lotType === 2 && !streetEnd) {
              put(prefab("lost-floor", classic.lostFloor), move(front, 0, 2.77), false, 1, 1, 11.83);
            } else if (j % 2 === 0) {
              const fence = { ...move(front, 0, -0.33), w: 11.76, d: 0.26 };
              if (take(fence)) {
                for (const k of [-1, 0, 1]) {
                  const panel = put(prefab(k ? "hoarding" + k : "hoarding", () => classic.hoarding(k)),
                    move(fence, 3.885 * k), true);
                  bodies?.prop(panel, [part(72, 3.86, 2.5, .18)], {
                    fracture: () => [-1, 0, 1].map(i => {
                      const node = classic.hoarding(k, i).mesh(scene, "county.torn-sheet", finish.material);
                      node.parent = section;
                      return { node, collider: part(24, 1.26, 2.5, .16, 1.25, i * 1.295) };
                    }),
                  });
                }
              }
            }
          } else if (heritage) {
            const kind = rank % 2;
            put(
              prefab("lane" + kind, () => classic.lane(kind)),
              front,
            );
            parcel.d = 5.42;
            Object.assign(parcel, move(front, 0, 2.63));
          } else {
            const id = (rank * 5 + (side === flip ? 1 : 0) + offset) % classic.variants;
            put(
              prefab("shop" + id, (near) => classic.frontage(id, near), true),
              front,
            );
          }
          if (feature || !demolition) addBody(parcel, height);
          put(shade, move(front, 0, 1.5), false, 7.2, 5.1);
        }
        const walk = place(centre, side, 3.29);
        // Match the kerb to the parcel width on straight streets. Near
        // a bend or a crossing shorten it before it touches the asphalt.
        const width = plan ? Math.min(20,pitch) : 12.13;
        const fits = (w: number) => available({ ...walk, w, d: 4.86 }, clearance, [], .08);
        const run = fits(width) ? width : width > 12.13 && fits(12.13) ? 12.13 : 0;
        if (run > 2) {
          put(prefab("walk", sidewalk, true), walk, true, 1, 1, 0, run/12.13);
        }
        const near = place(centre, side, clearance.closed ? 2.92 : 2.37);
        const coach = feature && Math.floor(rank / 3.5) % classic.places.length === 1;
        if (!gate && (demolition || heritage || j === 3) && span > 8) {
          const patch = move(front, 1.35, -0.972);
          if (clearance.allows(patch.x, patch.z, 2.5, 0.32)) put(prefab("weeds", weeds), patch, true);
        }
        // Sparse settlement along Baima. Keep parked vans, signs and
        // stalls with the shops and leave the river walk unobstructed.
        const furnished = !block?.lowRise || storefront;
        if (market && mayBuild && !coach && !(side === 1 && j === 1)) {
          const table = { ...place(centre, side, 3.31), w: 4.42, d: 3.29 };
          if (take(table)) {
            const kind = (j + Number(side > 0)) % 2;
            const stand = put(
              prefab("stall" + kind, (near) => stall(kind, near), true),
              table,
              true,
            );
            const shadow = put(shade, table, false, 2.62, 2.07);
            const crates = [];
            for (const k of [-1, 0, 1]) {
              const type = (k + kind + 1) % 3;
              const box = put(prefab("crate" + type, near => crate(type, near), true), move(table, k * 1.102), true);
              if (bodies) crates.push(bodies.prop(box, [part(18, 1.02, .43, 1.16, 1.14)]));
            }
            bodies?.prop(stand, [
              part(113, 3.56, .84, 1.4, .5), part(12, .093, 1.35, .093, 2.06, 0, .23),
              part(16, 4.12, .37, 3.06, 2.31),
            ], { shade: shadow, supported: crates });
          }
        } else if (furnished && !streetEnd && !gate && (coach || lotType === 7 || (rank === 2 && side === -1))) {
          const parking = { ...place(centre, side, 3.36), w: coach ? 7.66 : 4.46, d: 2.43 };
          if (take(parking)) {
            const parked = put(prefab(coach ? "bus" : "van", () => van(coach)), parking, true);
            const shadow = put(shade, parking, false, parking.w * 0.56, 1.86);
            // A parked vehicle can be shunted, but its heavy undercarriage
            // transfers far more momentum back to the player than a bike.
            const w = coach ? 7.46 : 4.26, d = coach ? 2.23 : 1.81;
            bodies?.prop(parked, [
              part(coach ? 2700 : 780, w - .58, .48, d - .11),
              part(coach ? 2900 : 970, w, coach ? 2.33 : 1.56, d, coach ? 1.645 : 1.26),
            ], { shade: shadow });
          }
        } else if (furnished && !streetEnd && !gate) {
          const choice = (rank + (side === 1 ? 0 : 1)) % 5;
          const sign = choice === 0;
          // Index 8 is the county name on roads without a dedicated plate.
          const routeId = block ? streetNames.indexOf(block.road.name) : index % 8;
          const stop = routeId < 0 ? 8 : routeId;
          const who = sign ? "stop" + stop : choice === 2 ? "cycle" : "tricycle";
          const item = { ...near, w: 2.68, d: 1.08 };
          if (take(item)) {
            if (choice === 3) {
              for (const d of [-1, 1]) {
                const p = move(item, .361 * d);
                const can = put(prefab("bin" + d, () => bin(d > 0)), p, true);
                const shadow = put(shade, p, false, .47, .69);
                bodies?.prop(can, [part(26, .68, 1.03, .61)], { shade: shadow });
              }
            } else {
              if (sign) item.yaw -= side * 1.09;
              const prop = put(prefab(who, () => sign ? busStop(stop) : cycle(choice !== 2)), item, true);
              const shadow = put(shade, item, false, 1.18, .69);
              if (sign) {
                bodies?.prop(prop, [
                  part(35, .35, .21, .38), part(21, .13, 3.8, .13),
                  part(9, .82, 1.59, .15, 1.88), part(10, 1.76, .78, .15, 3.29),
                ], { shade: shadow });
              } else {
                const frame = part(19, 1.87, 1.04, .23, .62);
                const parts = [frame];
                if (choice !== 2) parts.push(part(64, 1.22, 1.08, .88, .64, .81));
                bodies?.prop(prop, parts, { shade: shadow });
              }
            }
          }
        }
        const station = street.at(s - (gate ? 4.7 : 3.31));
        const treePlot = {
          ...place(station, side, streetEnd ? (side > 0 ? 6.4 : 8.44) : 3.143),
          w: 2.96,
          d: 2.76,
        };
        const treeRate = block?.lowRise && block.riverside && side<0 ? .1 : .43;
        if (span > 9 && rng() < treeRate && take(treePlot)) {
          plantTree(treePlot, 1.18);
          if (block && planting() < .67) plantShrubs(treePlot);
        } else if (block && span > 10) {
          // Keep the open side of the river walk low for views across the water.
          const treeChance = block.riverside && side < 0 ? 0 : boulevard ? .78 : .54;
          const plot = { ...place(station, side, 2.54), w: 2.64, d: 1.46 };
          gaps.push({ plot, treeChance });
        }
        if (j % 2 === 0 && span > 12) {
          const support = {
            ...place(street.at(s + (gate ? 4.7 : 3.5)), side, streetEnd ? (side > 0 ? 5.17 : 7.59) : 1.62),
            w: 0.62,
            d: 0.62,
          };
          if (take(support)) {
            const lit = boulevard || (side === 1) === (j === 0);
            put(boulevard ? prefab("magnolia", magnolia, true)
              : prefab("pole" + Number(lit), () => pole(lit ? 0 : 1)), support);
            if (lit) put(pool.mesh, move(support, 0, -2.34), false, 4.77, 3.58);
            if (lit && plan) {
              const head = move(support,0,boulevard ? -2.22 : -2.335);
              const height = level(support.x,support.z)+(boulevard ? 8.195 : 6.344);
              ctx.landscape.lamps.add(section,head,height);
              if (mist) put(mist.mesh,head,false,1,1,height-level(head.x,head.z));
            }
            if (plan) ctx.landscape.shade.add(section, {
              start:support, end:support, from:0, to:8.75, width:.283,
            });
            const h = level(support.x, support.z);
            bodies?.trunk(support.x, h, support.z, 0.16, 8.75);
            // Keep centimetre-wide wires local to this block even after
            // many kilometres, just like the instanced poles they join.
            const point: Vertex = [support.x - here.x, h, support.z - here.z];
            if (!boulevard && last && !distant) {
              lines(wires, last, point, centre.yaw);
              wired = true;
            }
            if (!boulevard && j === 0 && !distant) {
              if (opposite) {
                lines(wires, opposite, point, centre.yaw, true);
                wired = true;
              }
              opposite = point;
            }
            last = point;
          }
        }

        if (opening) {
          // Plant the edges of the break in the retail row. The middle
          // stays open onto the estate beyond the public sidewalk.
          for (const edge of [-1,1]) {
            const p = gate ? move(front,edge*4.81,5.8) : move(front,edge*pitch*.27,edge < 0 ? 3 : 5.4);
            gaps.push({ plot: { ...p, w:3.2, d:2.8 }, treeChance: edge < 0 ? .68 : .19 });
          }
        }
        if (classic && mayBuild) {
          const row = j % 2;
          const lot = { ...place(centre, side, 25.61 + row * 21 + rng() * 4), w: 16.1, d: 10.25 };
          if (take(lot)) {
            const id = Math.floor(rng() * 5);
            put(prefab("yard" + id, near => classic.backdrop(id, near)), lot);
            addBody(lot, 7);
          }
        }
      }
    }
    // Fill leftover spaces only after homes, lamp posts, bus stops and
    // parking have claimed their lots. Their random sequence stays intact.
    for (const { plot, treeChance } of gaps) {
      const roll = planting();
      if (roll > .93 || !take(plot)) continue;
      if (roll < treeChance) plantTree(plot, .86 + .21*planting());
      if (roll >= treeChance || planting() < .78) plantShrubs(plot);
    }
    if (wired) {
      const cables = wires.mesh(scene, "county.wires." + index, finish.material);
      cables.parent = section;
      cables.position.set(here.x, 0, here.z);
    }
    if (!plan) reserved.set(index, lots);
    blocks.set(index, { node: section, distant, bodies, sources });
  }
  let lastX = Infinity, lastZ = Infinity, tier = -1;
  function update(p: Vec2) {
    const delta = Math.hypot(p.x - lastX, p.z - lastZ);
    if (tier !== daylight.quality.tier) {
      tier = daylight.quality.tier;
      // Refresh the shared facade in place. The street, its instances and
      // any already damaged objects keep their transforms and contacts.
      for (const [proto, make] of facades) {
        const replacement = make(true).mesh(scene, "county.next", finish.material);
        proto.releaseSubMeshes();
        proto.geometry?.releaseForMesh(proto,true);
        replacement.geometry!.applyToMesh(proto);
        replacement.dispose();
        for (const instance of proto.instances) instance.refreshBoundingInfo();
      }
      for (const proto of bank.values()) applyDistances(proto);
    }
    if ((!plan && !route.length) || delta < 6) return;
    jobs?.clear();
    lastX = p.x;
    lastZ = p.z;
    const distance = (i: number) => {
      const a = center(i);
      return Math.hypot(a.x - p.x, a.z - p.z);
    };
    for (const [idx, b] of blocks) {
      if (distance(idx) < radius + (plan ? 24 : 72)) continue;
      b.bodies?.dispose();
      b.node.dispose();
      blocks.delete(idx);
      if (streaming) reserved.delete(idx);
    }
    const candidates = nearby?.(p, radius);
    const [lo, hi] = candidates ? [0, candidates.length - 1] : route.range(p, streaming, radius + 30);
    for (let n = lo; n <= hi; n++) {
      const idx = candidates?.[n] ?? n;
      const d = distance(idx);
      if (d >= radius) continue;
      const live = blocks.get(idx);
      // Hysteresis prevents resources from churning during a three-point turn.
      const distant = !!plan && d > (live && !live.distant ? 163 : 135);
      if (live?.distant === distant) continue;
      const replace = () => {
        live?.bodies?.dispose();
        live?.node.dispose();
        create(idx, distant);
      };
      // A block extends about 42 m towards the driver. Keep more than
      // a second of contacts at 200 km/h and a smaller ring at rest.
      if (jobs && d > (jobs.arriving ? 76 : 110)) jobs.add(center(idx), d - 40, replace);
      else replace();
    }
  }
  function nearbySite(p: Vec2) {
    if (!classic) return null;
    let nearest = 84,
      choice: (MemorySound & { caption: string }) | null = null;
    for (const b of blocks.values())
      for (const source of b.sources) {
        const dx = source.x - p.x,
          dz = source.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist >= nearest) continue;
        const [voice, caption] = classic.memories[source.id];
        choice = { site: source.site, voice, caption, dx, dz };
        nearest = dist;
      }
    return choice;
  }

  return {
    get loaded() { return blocks.size; },
    surface: finish.material,
    tree,
    setCenterline(points) {
      route.setCenterline(points);
    },
    update,
    nearbySite,
    reset: () => displaced?.clear(),
    dispose() {
      for (const b of blocks.values()) b.bodies?.dispose();
      blocks.clear();
      bank.clear();
      facades.clear();
      reserved.clear();
      root.dispose(false, false);
      shadeMaterial?.dispose();
      pool.mat.dispose();
      mist?.mat.dispose();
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
