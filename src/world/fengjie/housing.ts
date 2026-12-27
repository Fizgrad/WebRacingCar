import { random } from "../county/palette";
import type { Fengjie } from "./land";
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

// Parallel rows follow Kuizhou Road, roughly ten degrees north of east.
// Generate in the rotated frame, then assign each centre to exactly one
// streaming tile. Neither quality nor visit order can move a house.
const yaw = .18, c = Math.cos(yaw), s = Math.sin(yaw);
const pitch = 24.6, spacing = 22.4;

export function apartmentLots(map: Fengjie, i: number, j: number, size: number) {
  return lots(map,(i+.5)*size,(j+.5)*size,size);
}

// A terrace behind the shops may reach into a neighbouring apartment
// tile. Look up just the nearby grid cells, even before that tile streams.
export function roomForTerrace(map: Fengjie, x: number, z: number) {
  for (const p of lots(map,x,z,48)) {
    if ((p.x-x)**2+(p.z-z)**2 < 24**2) return false;
  }
  return true;
}

// Forest tiles and apartment tiles use different origins and sizes.
export function insideHome(map: Fengjie, x: number, z: number) {
  for (const p of lots(map,x,z,32)) {
    const dx=x-p.x, dz=z-p.z;
    if (Math.abs(dx*c-dz*s)<p.w/2+1.5 && Math.abs(dx*s+dz*c)<p.d/2+1.5) return true;
  }
  return false;
}

function* lots(map: Fengjie, cx: number, cz: number, size: number) {
  const across = cx*c-cz*s, along = cx*s+cz*c;
  const pad = (c+s)*size*.5+12;
  for (let b=Math.ceil((along-pad)/spacing); b<=(along+pad)/spacing; b++) {
    const row = random(tileSeed(0,b,716));
    const shift = (row()-.5)*18;
    const v = b*spacing+(row()-.5)*2;
    for (let a=Math.ceil((across-pad)/pitch); a<=(across+pad)/pitch; a++) {
      const rng = random(tileSeed(a,b,31204));
      const u = a*pitch+shift+(rng()-.5)*1.04;
      const x = u*c+v*s, z = v*c-u*s;
      if (x<cx-size/2 || x>=cx+size/2 || z<cz-size/2 || z>=cz+size/2) continue;
      if (!map.nearTown(x,z) || map.shore(x,z)<28 || map.reserved(x,z,14) || openSpace(x,z)) continue;
      const road = map.nearest(x,z,224,"land");
      if (!road || road.road.zone === "hill" || road.road.zone === "bridge") continue;
      // Leave the expressway cutting behind the toll canopy wooded.
      if (road.road === map.toll && road.s >= road.road.length - 1) continue;
      if (road.road.zone === "bank" && z>road.z) continue;
      const core = x > -920 && x < 2190 && z < 435-.29*x && z > -975-.21*x;
      const west = x < -1450 && z > -1400;
      const bank = road.road.zone === "bank" || west;
      const cluster = random(tileSeed(Math.floor(a/4),Math.floor(b/3),815));
      const estate = Math.floor(cluster()*12);
      // Dense, low Yongan walk-ups contrast with the gaps between the
      // larger estates in Zhuyi. Thin the last rows on the upper slope.
      const probability = core ? .94 : bank ? .66 : x>6300 ? .42 : .49;
      if (rng() > probability * (road.distance>150 ? .62 : 1)) continue;
      const w = 17.9+cluster()*3.29, d = 12.1+cluster()*2.9;
      // Shop-house backs are 15.5 m from the curb. Keep a service alley
      // and allow for the projected depth of the new row on diagonal roads.
      const angle = road.yaw-yaw;
      const reach = .5*(w*Math.abs(Math.cos(angle))+d*Math.abs(Math.sin(angle)));
      if (road.distance < road.road.half+18+reach || !map.allows(x,z,13,16.5)) continue;
      const y = map.ground(x,z,road);
      let low=y, high=y;
      for (const dx of [-w/2,w/2]) for (const dz of [-d/2,d/2]) {
        const h = map.elevation(x+dx*c+dz*s,z-dx*s+dz*c);
        low=Math.min(low,h);
        high=Math.max(high,h);
      }
      if (high-low > (core ? 16 : 12) || low<1) continue;
      const base = .68*y + .32*high;
      const tall = y < 147 && x < 3490 && (bank || estate%4!==0) && rng() > (bank ? .1 : core ? .57 : .37);
      const style = x>6900 ? estate%2*4 : !tall ? estate
        : west ? [2,5,6,4,10,8][estate%6]
        : x<1060 ? [0,1,4,5,8,2][estate%6] : [3,7,8,11,5,4][estate%6];
      const floors = tall ? (bank ? 19 : 14) + Math.floor(cluster()*7 + rng()*3)
        : 5 + Math.floor(cluster()*4 + rng()*2);
      yield { x,z,w,d,yaw,base,footing:base-low+2.8,tall,style,floors,brightness:.94+rng()*.079 };
    }
  }
}
