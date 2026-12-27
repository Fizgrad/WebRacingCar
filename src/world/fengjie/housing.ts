import { move, type Frame, type Lot } from "../county/street";
import { random } from "../county/palette";
import type { Fengjie } from "./land";
import type { Projection } from "./network";
import { tileSeed } from "./stream";

// The valley narrows east of Yongan. Distances here use the same local
// metre grid as the pedestrian bridge, schools and riverside square.
export function park(x: number, z: number) {
  return ((x+34)/75)**2 + ((z+457)/151)**2 < 1 ||
    ((x-147)/42)**2 + ((z+179)/81)**2 < 1;
}

export function openSpace(x: number, z: number) {
  if (x < -920 || x > 1000 || z < -790 || z > 345) return false;
  // Taibai Park, the strip by the Renhe roundabout, and the playing
  // fields south of Shaoling Road. Leave the school frontage on the road.
  return park(x,z) ||
    ((x+532)/72)**2 + ((z-200)/62)**2 < 1 ||
    ((x+415)/92)**2 + ((z-193)/75)**2 < 1 ||
    ((x+749)/100)**2 + ((z+275)/63)**2 < 1;
}

// North shore between the hospital ridge and the west bank of the
// Meixi. The slanted boundary follows the end of the built-up town.
// Use the same cut on the upper (Kuizhou East) and lower (Binjiang)
// terraces so a line of towers cannot reappear behind the village.
export function baimaBank(x: number, z: number) {
  return x>1550 && x<6250 && z< -610 && z> -4540 && x-.54*z>2340;
}

// Binjiang bends north at the Meixi estuary. Follow the local tangent
// around it instead of assuming the water is always to the south.
export function onRiverSide(road: Projection, x: number, z: number) {
  return road.road.zone==="bank" && (x-road.x)*Math.cos(road.yaw) < (z-road.z)*Math.sin(road.yaw);
}

// A neighbourhood lives in its own metre grid, independent of the render
// tiles. Stagger the boundaries so service lanes do not run across town.
const span = 142, angle = .16, c = Math.cos(angle), s = Math.sin(angle);
const stagger = (row: number) => row & 1 ? span/2 : 0;
interface Home extends Lot {
  estate: number;
  floors: number;
  style: number;
  tall: boolean;
  brightness: number;
  base: number;
  footing: number;
}

function fits(map: Fengjie, lot: Lot) {
  // Three discs cover the slab, even on the inside of a bend. The first
  // 15.5 m behind the kerb belong to shops, then a service passage.
  const r = Math.hypot(lot.w/3,lot.d)/2;
  for (const offset of [0,-lot.w/3,lot.w/3]) {
    const { x,z } = move(lot,offset);
    if (!map.allows(x,z,r,18) || openSpace(x,z)) return false;
  }
  return true;
}

function foundation(map: Fengjie, lot: Lot, maxRise: number) {
  const { x,z,w,d } = lot;
  const radius = Math.hypot(w,d)/2;
  if (!map.nearTown(x,z) || map.shore(x,z)<radius+12 || map.reserved(x,z,radius+1) || !fits(map,lot)) return;
  const road = map.nearest(x,z,224,"land");
  if (!road || road.road.zone === "hill" || road.road.zone === "bridge") return;
  if (road.road === map.toll && road.s >= road.road.length-1) return;
  if (baimaBank(x,z) ? onRiverSide(road,x,z) : road.road.zone === "bank" && z>road.z) return;
  const turn = road.yaw-lot.yaw;
  const reach = (w*Math.abs(Math.cos(turn))+d*Math.abs(Math.sin(turn)))/2;
  if (road.distance-road.road.half < reach+18) return;
  const y = map.ground(x,z,road);
  let low=y, high=y;
  for (const dx of [-w/2,w/2]) for (const dz of [-d/2,d/2]) {
    const p = move(lot,dx,dz);
    if (openSpace(p.x,p.z)) return;
    const h = map.elevation(p.x,p.z);
    low=Math.min(low,h);
    high=Math.max(high,h);
  }
  if (high-low>maxRise || low<1) return;
  const base = .68*y + .32*high;
  return { base, footing:base-low+2.8 };
}

// Clip a row to the rotated estate boundary. The inset accounts for both
// the depth of the slab and a shared setback to the adjoining courtyard.
function rowLimits(v: number, d: number, turn: number) {
  let lo = -span, hi = span;
  const sn = Math.sin(turn), cs = Math.cos(turn);
  for (const [a,b] of [[cs,sn],[-sn,cs]]) {
    const reach = span/2-3.6-Math.abs(b)*d/2;
    if (Math.abs(a)<1e-6) continue;
    const centre = -b*v/a, half = reach/Math.abs(a);
    lo = Math.max(lo,centre-half);
    hi = Math.min(hi,centre+half);
  }
  return { lo,hi };
}

// Short rows of detached houses on benches in the hillside. Keep the
// long wall on a contour and the front door on the downhill side.
function village(map: Fengjie, frame: Frame, estate: number, rng: () => number) {
  const homes: Home[] = [];
  const shift = (rng()-.5)*13;
  for (let row=0;row<5;row++) {
    if (rng()<.22) continue;
    const depth = (row-2)*23+shift;
    const { lo,hi } = rowLimits(depth,10,frame.yaw-angle);
    const count = Math.min(2+Math.floor(rng()*3),1+Math.floor((hi-lo-18)/24));
    if (count<1) continue;
    const start = lo+9 + rng()*(hi-lo-18-(count-1)*24);
    for (let k=0;k<count;k++) {
      const p = move(frame,start+k*24,depth);
      if (!baimaBank(p.x,p.z)) continue;
      const plot = { ...p,w:12+6*rng(), d:8+2*rng() };
      const ground = foundation(map,plot,4.6);
      if (!ground) continue;
      const roll = rng(), floors = roll<.55 ? 2 : roll<.94 ? 3 : 4;
      homes.push({ ...plot,...ground,estate,tall:false,floors,style:Math.floor(rng()*12),brightness:.91+rng()*.09 });
    }
  }
  return homes;
}

function plan(map: Fengjie, i: number, j: number): Home[] {
  const u = i*span+stagger(j), v = j*span;
  const x = u*c+v*s, z = v*c-u*s;
  const street = map.nearest(x,z,322,"land");
  if (!street) return [];
  const estate = i+1024*j;
  const rng = random(tileSeed(i,j,815));
  if (baimaBank(x,z)) {
    const dx = map.elevation(x+22,z)-map.elevation(x-22,z);
    const dz = map.elevation(x,z+22)-map.elevation(x,z-22);
    const yaw = Math.hypot(dx,dz)>3 ? Math.atan2(dx,dz) : street.yaw+Math.PI/2;
    return village(map,{ x,z,yaw },estate,rng);
  }
  const core = x > -920 && x < 2190 && z < 435-.29*x && z > -975-.21*x;
  const west = x < -1450 && z > -1400;
  const bank = street.road.zone === "bank" || west;
  // A whole group shares its roofline, palette and orientation. Leave
  // occasional entire plots open in the foothills and at the river edge.
  if (rng() < (core ? 0 : bank ? .06 : .23)) return [];
  const tall = x < 3490 && map.elevation(x,z)<150 && rng() < (bank ? .79 : core ? .25 : .3);
  const variant = Math.floor(rng()*12);
  const style = x>6900 ? variant%2*4 : !tall ? variant
    : west ? [2,5,6,4,10,8][variant%6]
    : x<1060 ? [0,1,4,5,8,2][variant%6] : [3,7,8,11,5,4][variant%6];
  const floors = tall ? (bank ? 18 : 15)+Math.floor(rng()*7) : 6+Math.floor(rng()*4);
  const w = tall ? 24+rng()*3 : 31+rng()*5;
  const d = tall ? 15+rng()*2 : 12+rng()*1.5;
  // The long axis runs parallel to the local street. On higher ground
  // turn along the contour, keeping foundations short on the valley wall.
  const dx = map.elevation(x+28,z)-map.elevation(x-28,z);
  const dz = map.elevation(x,z+28)-map.elevation(x,z-28);
  const yaw = Math.hypot(dx,dz)>12 && street.distance>62
    ? Math.atan2(dx,dz) : street.yaw-Math.PI/2;
  const frame = { x,z,yaw };
  const homes: Home[] = [];
  const rows = tall ? [-43,0,43] :
    core && rng()<.76 ? [-53,-28,-3,28,53] : [-48,-18,18,48];
  const step = w + (tall ? 14 : 5.5);
  for (const depth of rows) {
    const { lo,hi } = rowLimits(depth,d,yaw-angle);
    const count = 1+Math.floor((hi-lo-w)/step);
    const spare = hi-lo-w-(count-1)*step;
    const left = lo+w/2+spare*.5 + (rng()-.5)*Math.min(spare,tall ? 9 : 4);
    for (let k=0;k<count;k++) {
      // The centre of a tower group stays open as its shared garden.
      if (depth===0 && Math.abs(left+k*step) < step*.76) continue;
      const p = move(frame,left+k*step,depth);
      if (depth<0) p.yaw += Math.PI;
      const plot = { ...p, w,d };
      if (baimaBank(p.x,p.z)) continue;
      const ground = foundation(map,plot,core ? 15 : 12);
      if (!ground) continue;
      const storeys = floors + (tall && depth<0 ? 2 : 0) + Number(rng()<.22);
      homes.push({ ...plot,...ground,estate,tall,style,floors:storeys,brightness:.947+rng()*.055 });
    }
  }
  return homes;
}

// The forest, the skyline and their colliders can ask for the same plan
// using different tile sizes. Retain only a bounded set of nearby plans.
const plans = new WeakMap<Fengjie, Map<number,Home[]>>();
function homesIn(map: Fengjie, i: number, j: number) {
  let cache = plans.get(map);
  if (!cache) plans.set(map,cache = new Map());
  const id = i+1024*j;
  let homes = cache.get(id);
  if (!homes) {
    homes = plan(map,i,j);
    if (cache.size>=96) cache.delete(cache.keys().next().value!);
    cache.set(id,homes);
  }
  return homes;
}

export function* apartmentLots(map: Fengjie, i: number, j: number, size: number) {
  yield* lots(map,(i+.5)*size,(j+.5)*size,size);
}

function* lots(map: Fengjie, x: number, z: number, size: number) {
  const u = x*c-z*s, v = x*s+z*c, pad = (c+s)*size/2+span/2;
  for (let b=Math.ceil((v-pad)/span); b<=(v+pad)/span; b++) {
    const mid = u-stagger(b);
    for (let a=Math.ceil((mid-pad)/span); a<=(mid+pad)/span; a++) {
      for (const p of homesIn(map,a,b)) {
        if (p.x>=x-size/2 && p.x<x+size/2 && p.z>=z-size/2 && p.z<z+size/2) yield p;
      }
    }
  }
}

// A flat gate is no use if the ground immediately behind it drops away.
// Check the approach and require a residence on this side of the street.
export function estateAccess(map: Fengjie, entry: Frame) {
  let y = map.elevation(entry.x,entry.z);
  for (let step=3;step<=24;step+=3) {
    const { x,z } = move(entry,0,step);
    if (insideHome(map,x,z)) return step>15;
    const next = map.elevation(x,z);
    if (Math.abs(next-y)>.69 || map.reserved(x,z,3) ||
      !map.allows(x,z,3,6) || map.shore(x,z)<6 || openSpace(x,z)) return false;
    y = next;
  }
  const { x,z } = move(entry,0,43);
  for (const p of lots(map,x,z,62)) {
    if ((p.x-x)**2+(p.z-z)**2 < 31**2 && Math.abs(p.base-y)<10) return true;
  }
  return false;
}

function localHomes(map: Fengjie, x: number, z: number) {
  const j = Math.round((x*s+z*c)/span);
  const i = Math.round((x*c-z*s-stagger(j))/span);
  return homesIn(map,i,j);
}

export function insideHome(map: Fengjie, x: number, z: number) {
  for (const p of localHomes(map,x,z)) {
    const dx=x-p.x, dz=z-p.z, cs=Math.cos(p.yaw), sn=Math.sin(p.yaw);
    if (Math.abs(dx*cs-dz*sn)<p.w/2+1.5 && Math.abs(dx*sn+dz*cs)<p.d/2+1.5) return true;
  }
  return false;
}

// Lay the entrance aprons and side lanes in the ground material itself.
// Their edges follow the three-metre terrain grid without floating or
// depth fighting, even where two adjacent blocks sit at different levels.
export function courtPaving(map: Fengjie, x: number, z: number) {
  let weight = 0;
  for (const p of localHomes(map,x,z)) {
    const dx = x-p.x, dz = z-p.z;
    if (Math.abs(dx)>33 || Math.abs(dz)>33) continue;
    const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw);
    const side = Math.abs(dx*cs-dz*sn)-p.w/2;
    const front = -(dx*sn+dz*cs)-p.d/2;
    if (p.floors<=4) {
      // A short entrance pad in front of a farmhouse, without urban lanes.
      weight = Math.max(weight, .5+Math.min(4-front,front+2,3.5-Math.abs(dx*cs-dz*sn))*.38);
      continue;
    }
    const apron = Math.min(6-front,front+4,(p.tall ? 8 : 5)-side);
    const lane = Math.min(2.25-Math.abs(side-(p.tall ? 6 : 2.7)),7-front,front+p.d+11);
    weight = Math.max(weight,.5+Math.max(apron,lane)*.32);
    if (weight>=1) return 1;
  }
  return weight;
}
