import { move } from "../county/street";
import type { Road, Network } from "./network";
import type { Paving } from "./paving";
import type { Asphalt } from "./roads";
import { brokenYellow, etcBlue, paintBrush, white, yellow } from "./rampPaint";

// The public road ends at the stop line, four metres before the barricade.
// The remaining pavement continues underneath and just behind the booths.
export const BOOTH_OFFSET = 12.72;
export const PLAZA_HALF = 22;
export const FLARE = 23;

export function plazaWidth(road: Road, s: number) {
  const t = Math.min(1, Math.max(0, (s-FLARE)/(road.length-6-FLARE)));
  return road.half + (PLAZA_HALF-road.half)*t*t*(3-2*t);
}

export function tollSite(road: Road) {
  const end = road.at(road.length);
  const site = move(end, 0, BOOTH_OFFSET);
  const sin = Math.sin(site.yaw), cos = Math.cos(site.yaw);
  return {
    ...site, y: end.y, kind: "toll" as const, radius: 32,
    // Keep the embankment beyond both edges of the widening carriageway.
    edge(x: number, z: number) {
      const u = x-end.x, v = z-end.z;
      if (Math.abs(u) > 78 || Math.abs(v) > 78) return Infinity;
      const d = u*sin+v*cos;
      return Math.max(Math.abs(u*cos-v*sin)-plazaWidth(road, road.length+d), -d-36, d-28);
    },
  };
}

export function paintPlaza(map: Network, road: Road, paving: Paving, batch: Asphalt) {
  const { line, edge, at } = paintBrush(map, paving, batch);
  // Carry the city road around the tight bend. The third arm meets this
  // curve at a yield line, with no centre guide leading into the closure.
  const west = map.roads[0], ziyun = map.roads[1];
  if (west.name === "夔州西路" && ziyun.name === "紫云街") {
    line(at(1,9.2),at(0,4),brokenYellow,at(1,0));
    line(at(0,4),at(0,16.2),brokenYellow,at(0,10,1.85));
    line(edge(1,9.2,1),edge(0,16.2,-1),white,edge(1,0,1));
    line(edge(1,9.2,-1),edge(road.id,10.2,1),white,edge(1,1,-1));
    line(edge(road.id,10.2,-1),edge(0,8,1),white,at(0,6,7.06));
    line(edge(0,8,1),edge(0,16.2,1),white,at(0,12,8.66));
  }
  const end = road.at(road.length);
  const point = (x: number, d: number) => ({ ...move(end,x,d), y: end.y });
  for (const side of [-1,1]) {
    const rim = (s: number) => point(side*(plazaWidth(road,s)-.22), s-road.length);
    for (let s = FLARE; s < road.length; s += 2) {
      line(rim(s),rim(Math.min(road.length,s+2)));
    }
    line(rim(road.length),point(side*(PLAZA_HALF-.22),4));
    // Tapered lead-ins to the islands, with a stop bar across each lane.
    for (const x of [3,9,15]) {
      const a = point(x*side, -12+(x-3)*.43);
      for (const shift of [-1,1]) line(a,point(x*side+shift*.76,3.8),yellow);
    }
  }
  for (let x = -18; x <= 18; x+=6) {
    line(point(x-2,0),point(x+2,0),white,undefined,.21);
    if (Math.abs(x)%12 === 6) {
      line(point(x,-5),point(x,-.45),etcBlue,undefined,1.84);
    }
    for (const d of [-6,-6.65,-7.3]) line(point(x-1.45,d),point(x+1.45,d),white,undefined,.095);
  }
  // One large return arrow in the common turning area, outside the booths.
  const p = (x: number, s: number) => point(x, s-road.length);
  line(p(-3,28),p(-3,34),yellow,undefined,.23);
  line(p(-3,34),p(0,37),yellow,p(-3,37),.23);
  line(p(0,37),p(3,34),yellow,p(3,37),.23);
  line(p(3,34),p(3,31),yellow,undefined,.23);
  for (const side of [-1,1]) line(p(3,31),p(3+side*1.23,33.4),yellow,undefined,.25);
}
