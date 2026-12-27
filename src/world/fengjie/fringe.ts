import { bankScrub, riverGrass, type Grove } from "./grove";
import type { Fengjie } from "./land";
import { tileSeed } from "./stream";

/** Short willow scrub along the drawdown line and on steep, unfarmed
 * contours. Restrict the tallest grasses to clusters on shallow shelves.
 * The 3 m lattice is shared with the road bed and the terrain collider. */
export function fringe(map: Fengjie, grove: Grove, x0: number, z0: number, size: number) {
  for (let x=x0; x<x0+size; x+=6) for (let z=z0; z<z0+size; z+=6) {
    const shore = map.shore(x,z);
    if (shore<1.45) continue;
    const seed = tileSeed(x,z,20117)>>>0;
    const roll = (seed>>>16)/65536;
    const damp = .5+.24*Math.sin(.094*x+.174*z)+.26*Math.sin(.159*x-.107*z);
    const bank = shore<47;
    if (roll>(bank ? .092+.836*damp : .046+.225*damp)) continue;
    const street = map.nearest(x,z,42);
    if (!bank && street?.road.zone!=="hill") continue;
    if (street && street.distance<street.road.half+(bank ? 9 : 12)) continue;
    if (map.reserved(x,z,5) || map.nearTown(x,z)) continue;
    const y = map.ground(x,z,street);
    if (y<.11) continue;
    const dx = map.elevation(x+3,z)-map.elevation(x-3,z);
    const dz = map.elevation(x,z+3)-map.elevation(x,z-3);
    const slope = Math.hypot(dx,dz)/6;
    const yaw = Math.atan2(dx,dz);
    const age = (seed&255)/255;
    if (bank && y<3.9 && slope<.88) {
      for (const [u,v] of [[0,0],[3,0],[0,3],[3,3]]) {
        const h = map.elevation(x+u,z+v);
        if (h<.12 || h>4.25 || map.shore(x+u,z+v)<1.65) continue;
        const salt = tileSeed(x+u,z+v,5407)>>>0;
        if (salt/4294967296>.26+.74*damp) continue;
        grove.plant(x+u-x0,h-.07,z+v-z0,.72+.49*damp+.54*(salt&255)/255,
          riverGrass,yaw+.18*Math.sin(salt),Math.min(.47,slope));
      }
    } else if (y>3.5 && slope>(bank ? .19 : .48) && slope<1.93 && shore>6) {
      const h = (.97+1.18*age+1.13*damp)*Math.min(1,y*.174);
      grove.plant(x-x0,y-.15,z-z0,h,bankScrub,yaw,Math.min(.93,slope));
    }
  }
}
