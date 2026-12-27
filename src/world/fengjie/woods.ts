import { fringe } from "./fringe";
import { scree, screeSurface } from "./scree";
import type { StreamJobs } from "../streamQueue";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import { random } from "../county/palette";
import { Grove, forestShapes, crownRadius, windbreakTree, orchardTree, riverTree } from "./grove";
import { move } from "../county/street";
import { apartmentLots, baimaBank, courtPaving, insideHome, onRiverSide, openSpace, park } from "./housing";
import { bridgeBanks } from "./bridgeBanks";
import { crownAtlas } from "./crowns";
import { leafSurface } from "../terrain";
import type { Fengjie } from "./land";
import type { Crown, canopyShade } from "./canopy";
import { planted, fieldEdge, qingshuiBed, qingshuiIsland } from "./west";
import { NearbyContacts, streamTiles, tileSeed } from "./stream";

const SIZE = 144;

/** Small terraces above rural roads. Rows run across the local fall
 * line. The crowns follow the relief without flattening the terrain. */
function orchards(map: Fengjie, u: number, v: number,
  plant: (x: number, y: number, z: number, h: number, type: number, angle: number) => void) {
  for (let i=0; i<3; i++) for (let j=0; j<3; j++) {
    const rng = random(tileSeed(u*3+i, v*3+j, 7124));
    if (rng() < .44) continue;
    const cx = (u*3+i)*48+19+rng()*10, cz = (v*3+j)*48+19+rng()*10;
    const road = map.nearest(cx,cz,157);
    if (!road || road.road.zone !== "hill" || road.distance < 46 || map.shore(cx,cz) < 25 ||
      map.reserved(cx,cz,24)) continue;
    const y = map.ground(cx,cz,road);
    if (y > 556) continue;
    const a = (map.ground(cx+7,cz,undefined) - y)/7;
    const b = (map.ground(cx,cz+7,undefined) - y)/7;
    const grade = Math.hypot(a,b);
    if (grade < .09 || grade > .92) continue;
    const nx = a/grade, nz = b/grade;
    for (let row = -2; row<=2; row++) {
      const depth = row*5.4;
      for (let k=-3; k<=3; k++) {
        const side = (k + .2*rng() - .1)*4.85;
        const x = cx + nx*depth - nz*side, z = cz + nz*depth + nx*side;
        // The full orchard fits within 19 m of its centre.
        if (road.distance < 56 && map.nearest(x,z,37)) continue;
        const h = 2.88 + rng()*1.38;
        plant(x,map.ground(x,z,undefined),z,h,orchardTree,rng()*6.28);
      }
    }
  }
}

/** Give wooded folds a lower layer of joined bushes. One sample covers
 * several crowns. Lay each patch across the local grade so both ends grow
 * out of the hillside. Open terraces remain clear for the rural buildings. */
function undergrowth(map: Fengjie, u: number, v: number, grove: Grove) {
  const rng = random(tileSeed(u,v,26141));
  const x0 = u*SIZE, z0 = v*SIZE, rows = 5;
  for (let i=0; i<rows; i++) for (let j=0; j<rows; j++) {
    const x = x0+(i+.11+.78*rng())*SIZE/rows;
    const z = z0+(j+.11+.78*rng())*SIZE/rows;
    const roll = rng(), height = rng(), color = 5+Math.floor(rng()*3);
    if (map.nearTown(x,z) || map.shore(x,z)<46 || map.reserved(x,z,6)) continue;
    const street = map.nearest(x,z,84);
    if (street && street.road.zone!=="hill") continue;
    if (street && street.distance < street.road.half + 23) continue;
    const y = map.ground(x,z,street);
    const dx = (map.ground(x+5,z,undefined)-y)/5;
    const dz = (map.ground(x,z+5,undefined)-y)/5;
    const slope = Math.hypot(dx,dz);
    if (street && slope<.266) continue;
    if (roll > .82+.19*slope) continue;
    const h = 2.09+height*1.48;
    grove.plant(x-x0,y,z-z0,h,color,Math.atan2(dx,dz),Math.min(.65,slope));
  }
}

// The small bed between the two exits and Shicheng First Road is narrower
// than the tree grid. Keep it below eye level and trim all three sides.
function splitter(map: Fengjie, x0: number, z0: number, grove: Grove) {
  const { x: cx, z: cz } = qingshuiIsland;
  if (cx < x0 || cx >= x0+SIZE || cz < z0 || cz >= z0+SIZE) return;
  // Root the hedge on the same 3 m triangles as the near terrain.
  // The two ramp grades meet inside a single cell at the south corner.
  const heights = new Map<number, number>();
  const ground = (x: number, z: number) => {
    const key = x*32+z;
    let y = heights.get(key);
    if (y === undefined) {
      y = map.ground(x,z,map.nearest(x,z,38,"land"));
      heights.set(key,y);
    }
    return y;
  };
  for (let j = -8; j <= 8; j++) for (let i = -10; i <= 10; i++) {
    const x = cx + i*.84 + .42*(j%2), z = cz + j*.79;
    if (!map.allows(x,z,.91,.85)) continue;
    const seed = tileSeed(i,j,4120) >>> 0;
    const a = Math.floor(x/3)*3, b = Math.floor(z/3)*3;
    const u = (x-a)/3, v = (z-b)/3;
    const p = ground(a+3,b), q = ground(a,b+3);
    const y = u+v<1 ? (1-u-v)*ground(a,b)+u*p+v*q : (u+v-1)*ground(a+3,b+3)+(1-v)*p+(1-u)*q;
    grove.plant(x-x0,y-.08,z-z0,.68+.16*(seed&255)/255,5+seed%3,((seed>>>8)&255)*Math.PI/128);
  }
}

export function buildWoods(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie, jobs: StreamJobs,
  shade: ReturnType<typeof canopyShade>) {
  const material = leafSurface(ctx.scene, ctx.daylight, true);
  const rock = screeSurface(ctx);
  const atlas = crownAtlas(ctx.scene);
  material.setTexture("branches",atlas);
  const banks = bridgeBanks(map, SIZE);
  let tier = ctx.daylight.quality.tier;
  let shapes = forestShapes(tier);
  const approach = map.roads.find(road => road.name === "奉利路");
  const middle = approach?.at(223);
  const forest = streamTiles(phys, jobs, SIZE, ctx.daylight.quality, "forest", (u, v, lod) => {
    const rng = random(tileSeed(u, v, 930137));
    if (tier !== ctx.daylight.quality.tier) {
      tier = ctx.daylight.quality.tier;
      shapes = forestShapes(tier);
    }
    const contacts = new NearbyContacts();
    const crowns: Crown[] = [];
    const g = new Grove(shapes[lod]);
    const x0 = u * SIZE, z0 = v * SIZE;
    function plant(x: number, y: number, z: number, h: number, type: number, angle: number) {
      if (map.nearTown(x,z) && insideHome(map,x,z)) return;
      g.plant(x - x0, y, z - z0, h, type, angle);
      if (!lod) {
        contacts.add(x, z, bodies => bodies.trunk(x, y - .5, z, .024 * h, .57 * h + .5));
        crowns.push({ x,z,h,r: h*crownRadius(type) });
      }
    }
    // The ordinary forest pass excludes town cells. Restore tree cover
    // in Taibai Park and on steep banks, keeping the playing fields open.
    if (x0<200 && x0+SIZE> -240 && z0< -80 && z0+SIZE> -620) {
      const trees = random(tileSeed(u,v,71151));
      for (let i=0;i<20;i++) for (let j=0;j<20;j++) {
        const x = x0+(i+.14+.72*trees())*SIZE/20;
        const z = z0+(j+.14+.72*trees())*SIZE/20;
        const ridge = ((x+114)/91)**2 + ((z+137)/58)**2 < 1;
        // The hall reserves a whole block for the plaza on its south
        // side. On the north side the office wall ends at depth 14 m.
        const behindHall = ridge && map.behindHall(x,z);
        if (!behindHall && (!park(x,z) || map.reserved(x,z,4))) continue;
        const road = map.nearest(x,z,38);
        if (road && road.distance<road.road.half+(ridge ? 18 : 9)) continue;
        const h = 6.8+trees()*5.5;
        plant(x,map.ground(x,z,road),z,h,trees()<.27 ? 9 : trees()<.5 ? 1 : 0,trees()*6.28);
      }
    }
    // Plant the inner green strips in pairs beside each stair court.
    // The parent lot owns both crowns, including any over the tile edge.
    for (const home of apartmentLots(map,u,v,SIZE)) {
      if (home.floors<=4) continue;
      const garden = random(tileSeed(Math.round(home.x),Math.round(home.z),362));
      for (const side of [-1,1]) {
        const offset = home.tall ? 10.6 : 8.2;
        const { x,z } = move(home,side*home.w*.29,-home.d/2-offset);
        if (map.reserved(x,z,4) || openSpace(x,z) || !map.allows(x,z,3,20) ||
          insideHome(map,x,z) || courtPaving(map,x,z)>.2) continue;
        const y = map.elevation(x,z);
        const h = (home.tall ? 6.8 : 4.6) + garden()*1.9;
        plant(x,y,z,h,garden()<.63 ? 0 : 1,garden()*6.28);
        g.plant(x-x0,y-.09,z-z0,1.32+garden()*.49,5+home.style%3,garden()*6.28);
      }
    }
    orchards(map, u, v, plant);
    for (let i = 0; i < 16; i++) {
      const cx = x0 + (i%4 + rng()) * SIZE/4, cz = z0 + (Math.floor(i/4) + rng()) * SIZE/4;
      if (map.shore(cx, cz) < -18 || map.reserved(cx, cz, 16)) continue;
      // Clear a whole 36 m group when even its furthest corner is
      // more than 61 m from the road.
      const nearTown = map.nearTown(cx,cz);
      const closest = map.nearest(cx,cz,nearTown ? 232 : 112);
      const roadside = closest && closest.distance <= 112;
      // Leave the shopfronts, internal lanes and rural props clear.
      const town = nearTown && closest && closest.road.zone !== "hill";
      // In gaps between shop rows let the steep cut banks show through
      // as wooded slopes. Keep the level ground behind each entrance open.
      const village = town && baimaBank(cx,cz);
      if (town && (village || (closest.road.zone === "city" && closest.distance<80))) {
        const trees = random(tileSeed(u,v,3180+i));
        for (let j=0;j<16;j++) {
          const x = x0+(i%4*4+j%4+.14+.72*trees())*9;
          const z = z0+(Math.floor(i/4)*4+Math.floor(j/4)+.14+.72*trees())*9;
          const road = map.nearest(x,z,52,"land");
          // The Baima slopes have no continuous rear row of apartment
          // blocks. Carry the mixed woodland down to the back of the shops.
          if (village) {
            if (road && (road.distance<road.road.half+19 || road.road.zone==="bridge")) continue;
            if (onRiverSide(road ?? closest,x,z) || map.shore(x,z)<23 || map.reserved(x,z,5) || insideHome(map,x,z) ||
              courtPaving(map,x,z)>.2 || trees()<.28) continue;
            const h = 5.6+trees()*5.7;
            plant(x,map.ground(x,z,road),z,h,trees()<.34 ? 1 : trees()<.5 ? 2 : 3,trees()*6.28);
            continue;
          }
          if (!road || road.road.zone!=="city") continue;
          const edge = road.distance-road.road.half;
          if (edge<18 || edge>42 || openSpace(x,z) || map.reserved(x,z,4)) continue;
          const y = map.ground(x,z,road);
          if (y-road.y<Math.max(3,(edge-9)*.29) || !map.allows(x,z,3,15) ||
              insideHome(map,x,z) || courtPaving(map,x,z)>.2) continue;
          plant(x,y,z,5+trees()*3,trees()<.5 ? 0 : 1,trees()*6.28);
        }
      }
      if (village) continue;
      if (town && (closest.distance > 60 || closest.road.zone !== "bank")) continue;
      const type = Math.floor(rng() * (town ? 2 : 4));
      const count = nearTown ? 5 + Math.floor(rng() * 9) : 9;
      const understorey = (tileSeed(u,v,i+241)>>>0)%count;
      const size = (town ? 3.2 : 6.8) + rng() * (type >= 2 ? 6.9 : 4);
      for (let j = 0; j < count; j++) {
        // Jitter a 3 x 3 stand in its own 36 m cell. Species and age
        // vary by stand, but the crowns meet across cell boundaries.
        const a = j * 2.4 + rng() * .68;
        const offset = Math.sqrt(j) * (4 + 2 * rng());
        const x = nearTown ? cx + Math.sin(a) * offset : x0+(i%4*3+j%3+.156+.688*rng())*12;
        const z = nearTown ? cz + Math.cos(a) * offset :
          z0+(Math.floor(i/4)*3+Math.floor(j/3)+.156+.688*rng())*12;
        const shore = map.shore(x,z);
        if (shore < 6 || map.reserved(x, z, 6)) continue;
        const road = roadside ? map.nearest(x,z,61) : undefined;
        if (town) {
          if (!road || road.road.zone !== "bank" || road.distance < 35 || road.distance > 51) continue;
        } else if (road && road.road.zone !== "hill") {
          continue;
        } else if (road && road.distance < 35) {
          // A lower fringe beyond the farm yards. Leave the first river
          // panorama open and the existing windbreak by the bridge intact.
          if (road.distance < 26 || shore < 42 || (road.road === approach && road.s < 520)) continue;
          const fringe = random(tileSeed(Math.round(x), Math.round(z), 187));
          const h = 5.2 + fringe()*4.8;
          plant(x,map.ground(x,z,road),z,h,fringe()<.5 ? 0 : 1,fringe()*Math.PI*2);
          continue;
        }
        const y = map.ground(x, z, road), age = rng(), angle = rng()*6.28;
        // Step the forest down towards open water. A low fringe keeps
        // isolated hill-sized crowns out of the view across the river.
        if (!nearTown && shore<46) {
          plant(x,y,z,4.52+.072*shore+2.22*age,riverTree,angle);
          continue;
        }
        const upland = !nearTown && !map.reserved(x,z,16) && !map.nearTown(x,z);
        const h = upland ? (9.93+(size-6.8)*.665)*(.867+.304*age) : Math.min(shore*1.23,size*(.78+.45*age));
        const tone = tileSeed(Math.round(x),Math.round(z),141)&15;
        const species = upland ? (tone<3 ? 9 : tone+type<9 ? 2 : 3) : type%2;
        plant(x,y,z,h,species,angle);
        // Reuse surveyed roots for the understory within a grove. The
        // extra bushes need neither new terrain lookups nor colliders.
        if (!town && shore >= 46 && j === understorey && !map.nearTown(x,z)) {
          g.plant(x-x0,y,z-z0,Math.min(2.6,.275*h),5+j%3,angle+1.27);
        }
      }
    }
    // Open lawn west of Qingshui, a fringe of trees along the east parapet
    // and a continuous canopy across the wooded hillside beyond the ramps.
    if (x0 < -591 && x0 + SIZE > -1425 && z0 < -180 && z0 + SIZE > -711) {
      splitter(map,x0,z0,g);
      const rows = x0 >= -1200 ? 16 : z0 < -600 ? 30 : 24;
      const seed = random(tileSeed(u, v, 63475));
      for (let i = 0; i < rows; i++) for (let j = 0; j < rows; j++) {
        const x = x0 + (i + .15 + seed() * .7) * SIZE / rows;
        const z = z0 + (j + .15 + seed() * .7) * SIZE / rows;
        if (!planted(x, z) || fieldEdge(x, z) < 4) continue;
        const bed = qingshuiBed(x,z);
        if (bed === "island") continue;
        const p = map.nearest(x, z, 38);
        const salt = tileSeed(i+u*rows,j+v*rows,712) >>> 0;
        if (bed) {
          if (bed === "lawn" && salt%4 !== 0) continue;
          const age = (salt&255)/255, angle = ((salt>>>8)&255)*Math.PI/128;
          // Step the crown size down to the edge of the lane or the
          // 24 m deck. A full-size tree would empty the narrow east strip.
          const deck = bed === "loop" || bed === "lawn" ? map.nearest(x,z,27,"deck") : undefined;
          const space = Math.min(p ? p.distance-p.road.half-1.4 : Infinity, deck ? deck.distance-12.4 : Infinity);
          const width = bed === "wood" ? 1.16 : .81;
          const low = bed === "split" || bed === "lawn" || space < 3.6*width ||
            (bed === "loop" && x > -1318 && z > -642 && salt%5 !== 0);
          const height = bed === "wood" ? 7.6+4.1*age : 5.5+2.6*age;
          const h = low ? .74+.66*age : Math.min(height,space/width);
          const radius = h*(low ? 1.16 : width);
          if ((low && radius > space) || !map.allows(x,z,radius)) continue;
          const y = map.ground(x,z,p);
          if (low) g.plant(x-x0,y-.1,z-z0,h,5+salt%3,angle);
          else plant(x,y,z,h,bed === "wood" ? 2+salt%2 : salt%2,angle);
          continue;
        }
        if (p && p.distance < (p.road.zone === "bridge" ? 16 : p.road.half + 4.4)) continue;
        const y = map.ground(x,z,p), h = (x < -1200 ? 3.25 : 6.6) * (.72 + seed() * .75);
        plant(x, y, z, h, seed() < .68 ? 0 : 1, seed() * 6.28);
        if ((salt&1) && fieldEdge(x,z)>7 && (!p || p.distance>p.road.half+7)) {
          g.plant(x-x0,y,z-z0,Math.min(2.4,h*.39),5+(salt&2),(salt & 1023)*6.28/1024);
        }
      }
    }
    // Windbreak on the inland terrace along the south bridge approach.
    // Leave the water side open for the view across the Yangtze.
    if (approach && middle && Math.abs(x0+SIZE/2-middle.x)<SIZE/2+176 &&
        Math.abs(z0+SIZE/2-middle.z)<SIZE/2+176) {
      const seed = random(tileSeed(182,1,287));
      for (let i=0; i<62; i++) {
        const p = approach.at(83+(i+seed())*4.5);
        const offset = 29 + seed()*7;
        const x = p.x-Math.cos(p.yaw)*offset, z = p.z+Math.sin(p.yaw)*offset;
        const angle = seed()*6.28, height = 5.85+seed()*5.81, shrub = 5 + Math.floor(seed()*3);
        if (x<x0 || z<z0 || x>=x0+SIZE || z>=z0+SIZE) continue;
        if (map.reserved(x,z,6) || map.nearest(x,z,27)) continue;
        const y = map.elevation(x,z);
        plant(x,y,z,height,windbreakTree,angle);
        g.plant(x-x0,y,z-z0,1.4+height*.118,shrub,angle);
      }
    }
    banks(x0,z0,g,plant,lod ? undefined : crowns);
    undergrowth(map,u,v,g);
    fringe(map,g,x0,z0,SIZE);
    const stones = scree(map,rock,x0,z0,SIZE,lod,tier,crowns);
    const mesh = g.mesh(ctx.scene, material) ?? stones;
    if (!mesh) return;
    mesh.position.set(x0, 0, z0);
    mesh.freezeWorldMatrix();
    if (stones && mesh!==stones) {
      stones.parent = mesh;
      stones.freezeWorldMatrix();
    }
    if (crowns.length) shade.add(mesh, crowns);
    return { mesh, contacts };
  });
  return {
    get loaded() { return forest.loaded; },
    update: forest.update,
    dispose() {
      forest.dispose();
      material.dispose();
      rock.dispose();
      atlas.dispose();
    },
  };
}
