import { woodlandLevels } from "../woodland";
import { meadowLevels } from "../meadow";
import { ShaderMaterial, TransformNode, type InstancedMesh, type Mesh } from "../../babylon";
import { SceneryBodies } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import { exterior } from "../../render/exterior";
import type { RenderContext } from "../../render/scene";
import type { RoadClearance } from "../../track/clearance";
import type { Vec2 } from "../../track/spline";
import { outcrop } from "../country";
import { random } from "../county/palette";
import { localSlope } from "../elevation";
import { broadleaf, pine } from "../foliage";
import { groundShade } from "../groundShade";
import { indexSamples } from "../nearby";
import { isInsideAnySceneryExclusion, type SceneryExclusion } from "../sceneryExclusion";
import { solidMesh } from "../site";
import type { StreamJobs } from "../streamQueue";
import { leafSurface } from "../terrain";
import { brambles, meadowGrass, vergePlants } from "../vegetation";
import { farmstead } from "./farmstead";
import type { Fengjie } from "./land";
import type { Road } from "./network";
import { tileSeed } from "./stream";

export type HillAnchor = Vec2 & { tx: number; tz: number; road: Road; s: number };
export const HILL_STEP = 19;

function offsetAt(pt: HillAnchor, lat: number, along: number) {
  return { x: pt.x + pt.tz*lat + pt.tx*along, z: pt.z - pt.tx*lat + pt.tz*along };
}

/** Each 19 m interval owns its terrace and vegetation. Only the strip
 * index survives a drive away and back. No event objects on these roads. */
export function buildHillside(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie,
  anchors: readonly HillAnchor[], clearance: RoadClearance, jobs: StreamJobs) {
  const { scene, daylight } = ctx;
  const root = new TransformNode("fengjie.hills", scene);
  const leaf = leafSurface(scene, daylight);
  const solid = exterior(scene, daylight, "fengjie.farmhouse");
  const gable = farmstead(scene, solid, "gable");
  const terrace = farmstead(scene, solid, "terrace");
  const flat = farmstead(scene, solid, "flat");
  const blades = ctx.grass.material instanceof ShaderMaterial ? ctx.grass.material : leaf;
  const plants = { ...vergePlants(scene, leaf, blades, daylight.quality), brush: brambles(scene, leaf),
    meadow: meadowGrass(scene, blades), sapling: broadleaf(scene, leaf, "sapling", daylight.quality) };
  meadowLevels(plants.meadow,blades,daylight.quality,"meadow");
  const conifer = pine(scene, leaf), tree = broadleaf(scene, leaf, "tree", daylight.quality);
  const shrub = broadleaf(scene, leaf, "shrub", daylight.quality), stone = outcrop(scene, solid);
  woodlandLevels(conifer,plants.brush,leaf,daylight.quality);
  const shadow = groundShade(scene, daylight, false, true);
  for (const source of [conifer, tree, shrub, stone, shadow, ...Object.values(plants), gable.mesh, terrace.mesh, flat.mesh]) {
    source.parent = root;
  }
  const sparse = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
  const nearby = indexSamples(anchors);
  const strips = new Map<number, { meshes: InstancedMesh[]; bodies: SceneryBodies }>();

  function fitsStrip(pt: HillAnchor, { x, z }: Vec2, radius: number) {
    const hit = map.nearest(x, z, 55);
    return hit && hit.road === pt.road && Math.abs(pt.s - hit.s) + radius <= HILL_STEP/2 &&
      clearance.allows(x, z, radius, 1.8);
  }

  // Resolve the same site even when a neighbouring strip has not loaded.
  // All four corners must fit between the buried base and the top of the slab.
  function yardAt(index: number) {
    const pt = anchors[index], site = random(tileSeed(index, 0, 721));
    const settlement = (tileSeed(pt.road.id, Math.floor(pt.s/150), 3209) & 0xff) < 81;
    if (site() >= (settlement ? .37 : .035)) return;
    const side = site() > .5 ? 1 : -1, along = site()*4-2;
    const distance = 13 + site()*6, radius = 6.15;
    for (const lat of [side*distance, -side*distance]) {
      const p = offsetAt(pt, lat, along);
      if (!fitsStrip(pt, p, radius)) continue;
      const corners = [];
      for (const u of [-4.33, 4.33]) for (const v of [-4.03, 4.03]) {
        const { x, z } = offsetAt(pt, lat+v, along+u);
        const edge = map.nearest(x, z, 32);
        if (!edge || edge.road !== pt.road || Math.abs(pt.s-edge.s) > HILL_STEP/2) break;
        corners.push(map.elevation(x, z));
      }
      if (corners.length < 4) continue;
      const y = Math.max(map.elevation(p.x, p.z), Math.max(...corners)-.25);
      if (y - Math.min(...corners) > 1.37) continue;
      return { ...p, y, radius, side: Math.sign(lat), style: site(), width: .87+.13*site() };
    }
  }

  function spawn(index: number) {
    const pt = anchors[index], heading = Math.atan2(pt.tx, pt.tz);
    const meshes: InstancedMesh[] = [], bodies = new SceneryBodies(phys);
    const occupied: SceneryExclusion[] = [];
    const offset = (lat: number, along: number) => offsetAt(pt, lat, along);
    const yard = yardAt(index);
    const yards: SceneryExclusion[] = yard ? [yard] : [];
    for (const i of [index-1, index+1]) {
      if (anchors[i]?.road !== pt.road) continue;
      const neighbour = yardAt(i);
      if (neighbour) yards.push(neighbour);
    }
    function nearYard(p: Vec2, radius: number) {
      return yards.length > 0 && isInsideAnySceneryExclusion(p.x, p.z, yards, radius);
    }
    // Crowns can overlap neighbouring trees, but must clear the whole yard.
    function fits(p: Vec2, radius: number, reach = radius) {
      return !nearYard(p, reach) && !isInsideAnySceneryExclusion(p.x, p.z, occupied, radius) &&
        fitsStrip(pt, p, radius);
    }
    function place(source: Mesh, { x, z }: Vec2, yaw: number, w: number, h: number, d: number,
      upright = false, y = map.elevation(x, z)) {
      const mesh = source.createInstance("roadside." + source.name + "." + index);
      mesh.parent = root;
      mesh.position.set(x, y, z);
      mesh.scaling.set(w, h, d);
      mesh.rotation.y = yaw;
      if (!upright) {
        const [dx, dz] = localSlope(x, z, yaw, map.elevation);
        mesh.rotation.x = -Math.atan(dz);
        mesh.rotation.z = Math.atan(dx);
      }
      mesh.freezeWorldMatrix();
      // Let the same crown shadow fall across the grass, kerb and car.
      // The instanced plant owns the footprint for its entire lifetime.
      if (source===tree || source===conifer || source===plants.sapling) {
        const r = source===tree ? 2.12 : source===conifer ? 1.52 : 1.19;
        ctx.landscape.shade.add(mesh,{x,z,r:w*r,h:h*(source===conifer ? 5.3 : 4.61),stem:true});
      } else if (source===plants.brush || source===plants.flowers || source===plants.meadow) {
        const brush = source===plants.brush;
        for (let i=-1;i<=1;i++) {
          const span = i*d*(brush ? 1.23 : .81);
          ctx.landscape.shade.add(mesh,{x:x+span*Math.sin(yaw),z:z+span*Math.cos(yaw),
            r:w*(brush ? .75 : .54),h:.54*h});
        }
      }
      meshes.push(mesh);
      return mesh;
    }

    if (yard) {
      const home = yard.style < .48 ? gable : yard.style < .78 ? terrace : flat;
      const node = place(home.mesh, yard, heading+yard.side*Math.PI/2, yard.width, 1, 1, true, yard.y);
      home.collide(node, bodies);
      place(shadow, yard, 0, 4.87, 1, 6.77);
    }
    for (const side of [-1, 1]) {
      const rng = random(tileSeed(index, side, 2371));
      const cluster = .5 + .5*Math.sin(index*.197 + side*3.72);
      const n = Math.floor((sparse ? 2.55 : 4.75)*cluster + rng()*2.02);
      for (let i=0; i<n; i++) {
        const p = offset(side*(9.6+rng()*43), (rng()-.5)*12);
        const kind = rng(), size = .73 + rng()*.94, yaw = rng()*Math.PI*2;
        const radius = size*(kind < .6 ? 2.4 : 1.32);
        if (!fits(p, radius, kind >= .41 && kind < .6 ? 2.8*size : radius)) continue;
        occupied.push({ ...p, radius });
        if (kind < .6) {
          const fir = kind < .41, h = size*(fir ? 1.26 : .98);
          const node = place(fir ? conifer : tree, p, yaw, size, h, size, true);
          place(shadow, p, 0, size*(fir ? 1.87 : 2.84), 1, 4.32*h);
          bodies.trunk(p.x, node.position.y, p.z, size*(fir ? .12 : .19), h*4.2);
        } else {
          const node = place(kind < .88 ? shrub : stone, p, yaw, size, size, size);
          const shade = place(shadow, p, 0, 1.28*size, 1, 1.41*size);
          if (kind < .88) {
            const ball = phys.rapier.ColliderDesc.ball(size*.5).setDensity(23).setTranslation(0, size*.5, 0);
            bodies.prop(node, [ball], { shade });
          } else solidMesh(node, bodies, undefined, false, map.elevation);
        }
      }
      const verge = random(tileSeed(index, side, 276389)), edge = pt.road.half;
      if (verge() < (sparse ? .39 : .61)) {
        const along = verge()*11-5.5, length = .53 + verge()*.58, lat = side*(edge+1.67);
        if ([-1, 0, 1].every(k => {
          const { x, z } = offset(lat, along+k*length*3);
          return clearance.allows(x, z, .74, .35);
        })) place(plants.tufts, offset(lat, along), heading, .81, .61+.57*verge(), length);
      }
      for (let i=0; i<(sparse ? 2 : 4); ++i) {
        const p = offset(side*(edge+3.69+verge()*(i ? 9 : 3)), verge()*11-5.5);
        const size = .69+verge()*.94, radius = i%2 ? 2.33*size : Math.hypot(size*3.35, 5.38);
        if (nearYard(p, radius) || isInsideAnySceneryExclusion(p.x, p.z, occupied, radius) ||
            !clearance.allows(p.x, p.z, radius, .27)) continue;
        if (i%2) place(plants.flowers, p, heading+verge(), size, .7+verge()*.6, size);
        else place(ctx.grass, p, heading+(side < 0 ? Math.PI : 0), size, 1.19+verge()*.68, .88);
      }
    }
    // Give open lots an irregular belt of trees and ground cover. All
    // decisions follow the same strip seed, regardless of streaming order.
    for (const side of [-1, 1]) {
      const fill = random(tileSeed(index,side,57083)), edge = pt.road.half;
      const cover = .5 + .5*Math.sin(pt.s*.077 + side*2.58 + pt.road.id);
      const open = side !== yard?.side;
      const far = offset(side*(edge+21),0);
      const shore = map.shore(far.x,far.z);
      const riverside = shore < 36 && shore < map.shore(pt.x,pt.z);
      const junction = Math.min(pt.s,pt.road.length-pt.s) < 28;
      if (open && !junction && !riverside) {
        const wood = random(tileSeed(index,side,9626));
        // A taller crown set back from the shoulder, then younger trees
        // and a broken margin of bushes. Keep open gaps between groups.
        const density = .5+.5*Math.sin(pt.s*.044 + side*1.77 + pt.road.id*.54);
        const mature = wood() < .57+.37*density;
        const count = 1 + Number(wood() < .22+.48*density);
        for (let k = mature ? 0 : 1; k<=count; ++k) {
          const big = k===0;
          const size = big ? 1.19+.46*wood() : .48+.36*wood();
          const h = big ? 1.31+.65*wood() : .43+.31*wood();
          const radius = big ? 2.03*size : 1.75*size;
          for (let attempt=0; attempt<3; ++attempt) {
            const depth = big ? 11+8*wood() : 5.8+6.2*wood();
            const p = offset(side*(edge+depth), (wood()-.5)*(big ? 11 : 15));
            if (!fits(p,radius,size*(big ? 2.8 : 1.82))) continue;
            const node = place(big ? tree : plants.sapling,p,wood()*Math.PI*2,size,h,size,true);
            place(shadow,p,0,(big ? 2.84 : 2.04)*size,1,4.32*h);
            bodies.trunk(p.x,node.position.y,p.z,(big ? .18 : .118)*size,h*4.2);
            occupied.push({ ...p,radius });
            break;
          }
        }
      }
      if (open) {
        const grass = random(tileSeed(index,side,7351));
        // Stagger two irregular swathes. Leave room for the low flowers
        // and thin the grass on the downhill side of a river guardrail.
        const bands = riverside ? 1 : 2;
        for (let band=0; band<bands; ++band) {
          const count = band ? (sparse ? 1 : 3) : (sparse ? 3 : 4);
          const phase = grass()*Math.PI*2;
          for (let i=0; i<count; ++i) {
            if (grass() < .08+.18*cover) continue;
            const along = ((i+.22+.56*grass())/count-.5)*18;
            const lat = edge+(band ? 6.6+grass()*2.6 : 3.38+grass()*1.12)+.46*Math.sin(phase+i*1.77);
            const p = offset(side*lat,along);
            const w = .8+.38*grass(), length = .75+.48*grass();
            const yaw = heading+(grass()-.5)*.58+(grass()<.5 ? 0 : Math.PI);
            const radius = 2.5*Math.max(w,length);
            if (nearYard(p,radius) || !clearance.allows(p.x,p.z,radius,.54)) continue;
            const h = (.78+.53*grass())*(riverside || junction ? .69 : 1);
            place(plants.meadow,p,yaw,w,h,length);
          }
        }
      }
      const n = 1 + Math.floor(fill() + cover*(sparse ? 1 : 2));
      for (let j=0; j<n; j++) {
        const size = .74 + .52*fill(), radius = 2.57*size;
        const p = offset(side*(edge+radius+2+fill()*(j ? 7 : 2)), ((j+.2+.6*fill())/n-.5)*15);
        if (!fits(p,radius)) continue;
        const yaw = heading + .91*(fill()-.5) + (fill()<.5 ? 0 : Math.PI);
        place(plants.brush,p,yaw,size,size*(.82+.82*fill()),size);
      }
      // Follow the flat lip between the stone shoulder and the cut slope.
      if (fill() < (sparse ? .58 : .94)) {
        const lat = side*(edge+1.98+.46*fill()), along = fill()*12-6;
        const length = 1.01+.61*fill();
        if ([-1,0,1].every(k => {
          const { x,z } = offset(lat,along+k*length*3.15);
          return clearance.allows(x,z,.94,.52);
        })) place(plants.tufts,offset(lat,along),heading,1.02,1.24+.64*fill(),length);
      }
    }
    strips.set(index, { meshes, bodies });
  }

  let lastX = Infinity, lastZ = Infinity;
  return {
    get loaded() { return strips.size; },
    update(p: Vec2) {
      if (Math.hypot(lastX-p.x, lastZ-p.z) < 5) return;
      jobs.clear();
      lastX = p.x;
      lastZ = p.z;
      for (const [i, { meshes, bodies }] of strips) {
        if (Math.hypot(anchors[i].x-p.x, anchors[i].z-p.z) <= 238) continue;
        bodies.dispose();
        for (const mesh of meshes) mesh.dispose();
        strips.delete(i);
      }
      for (const i of nearby(p, 211)) {
        if (strips.has(i)) continue;
        const pt = anchors[i], distance = Math.hypot(pt.x-p.x, pt.z-p.z);
        if (distance <= (jobs.arriving ? 44 : 104)) spawn(i);
        else jobs.add(pt, distance-20, () => spawn(i));
      }
    },
    dispose() {
      jobs.clear();
      for (const { bodies } of strips.values()) bodies.dispose();
      strips.clear();
      root.dispose(false, false);
      shadow.material?.dispose();
      leaf.dispose();
      solid.dispose();
    },
  };
}
