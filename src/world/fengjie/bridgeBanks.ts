import type { Crown } from "./canopy";
import { bankScrub, type Grove } from "./grove";
import type { Fengjie } from "./land";
import { tileSeed } from "./stream";

type Plant = (x: number, y: number, z: number, height: number, type: number, angle: number) => void;

/** The cut continues past the start of a deck. Hill strips stop at that
 * point and the water exclusion would otherwise clear the entire bank.
 * Only inspect tiles at the ends of straight, non-urban river crossings. */
export function bridgeBanks(map: Fengjie, size: number) {
  const ends = map.roads.filter(road => road.zone === "bridge" &&
    road !== map.bridge && !road.viaduct && !road.crossing).flatMap(road =>
    [0,road.length].map(s => {
      const p = road.at(s), sign = s ? -1 : 1;
      return { road, x:p.x, z:p.z, tx:Math.sin(p.yaw)*sign, tz:Math.cos(p.yaw)*sign };
    }));

  return (x0: number, z0: number, grove: Grove, plant: Plant, shade?: Crown[]) => {
    for (const end of ends) {
      const { road, tx, tz } = end;
      const meixi = road.name === "梅溪河大桥";
      const reach = Math.min(meixi ? 186 : 154,road.length*.5);
      const width = meixi ? 112 : 61, margin = width+2;
      const x1 = end.x - tx*84, x2 = end.x + tx*reach;
      const z1 = end.z - tz*84, z2 = end.z + tz*reach;
      const left = Math.max(x0, Math.ceil((Math.min(x1,x2)-margin)/3)*3);
      const top = Math.max(z0, Math.ceil((Math.min(z1,z2)-margin)/3)*3);
      const right = Math.min(x0+size, Math.max(x1,x2)+margin);
      const bottom = Math.min(z0+size, Math.max(z1,z2)+margin);
      if (left >= right || top >= bottom) continue;
      // These are the same 3 m vertices that support the near heightfield.
      // Even on steep exposed cuts no interpolation can float a root.
      for (let z=top; z<bottom; z+=3) for (let x=left; x<right; x+=3) {
        const along = (x-end.x)*tx+(z-end.z)*tz;
        if (along < -84 || along >= reach) continue;
        const across = (x-end.x)*tz-(z-end.z)*tx;
        if (Math.abs(across)>width) continue;
        // Outside the 61 m road exclusion the regular forest already
        // fills the rural slope, but town cells still have bare shoulders.
        if (Math.abs(across)>61 && (along<0 || !map.nearTown(x,z))) continue;
        const street = map.nearest(x,z,width);
        if (!street) continue;
        const deck = street.road === road;
        if (!deck && (street.road.zone !== "hill" || along > 0)) continue;
        const edge = street.distance-street.road.half;
        if (edge < 2.9 || (!deck && edge > 18)) continue;
        const salt = tileSeed(x,z,3307) >>> 0;
        const age = (salt & 255)/255;
        const turn = ((salt>>>8)&255)*Math.PI/128;
        const roll = (salt>>>16)/65536;
        const patch = .5+.26*Math.sin(.21*x+.14*z)+.24*Math.sin(.19*z-.091*x);
        const bank = meixi && deck && along>0;
        const high = edge > 9 && roll < (bank ? .085+.21*patch : deck ? .15+.23*patch : .153);
        if (!high && (edge > 25 || roll > .34+.54*patch)) continue;
        const radius = high ? 10 : 7;
        if (map.shore(x,z)<radius+1 || map.reserved(x,z,radius)) continue;
        const y = map.ground(x,z,street);
        // Keep the water visible down the channel and leave level yards alone.
        if (!bank && (y < street.y-5 || (!deck && edge > 6 && y < street.y+1.5))) continue;
        // Below the red arch keep the springs and pier bases in view.
        if (bank && (y<3 || (y<street.y-5 && edge<8))) continue;
        if (high) {
          const h = Math.min((edge-1)*.85, 5.2+age*5.4+patch*1.4);
          plant(x,y,z,h,age>.73 ? 3 : salt%3,turn);
        } else {
          const height = Math.min(edge*.43, (.74+1.47*age+patch)*Math.min(1.3,edge/6));
          const uphill = Math.atan2(tx,tz)+(across<0 ? -1 : 1)*Math.PI/2;
          const slope = Math.min(.93,Math.max(0,(y-street.y)/Math.max(1,edge-2.6)));
          grove.plant(x-x0,y-.11,z-z0,height,bankScrub,uphill+.39*Math.sin(turn),false,slope);
          shade?.push({x,z,h:height,r:height*.84});
        }
      }
    }
  };
}
