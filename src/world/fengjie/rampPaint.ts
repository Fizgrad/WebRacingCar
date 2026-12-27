import type { Network, RoadPoint } from "./network";
import type { Paving } from "./paving";
import type { Asphalt } from "./roads";

type Point = Pick<RoadPoint,"x" | "y" | "z">;
export const white = -2, yellow = -3, brokenWhite = -4, brokenYellow = -5, etcBlue = -6;
type Tile = (p: RoadPoint) => Asphalt;

// Signed IDs point away from the junction. Hand off the two edge lines
// to the curved splitter at this distance from the end of each ramp.
const mouths = new Map([[-201,16], [-202,14], [-204,14], [-205,15], [207,10], [208,9]]);

export function rampMouth(id: number, s: number, length: number) {
  return Math.max((mouths.get(id) ?? 0)-s, (mouths.get(-id) ?? 0)+s-length);
}

function between(a: Point, b: Point, t: number) {
  return { x: a.x+(b.x-a.x)*t, y: a.y+(b.y-a.y)*t, z: a.z+(b.z-a.z)*t };
}

/** Offsets are in road metres, positive to the left when moving away
 * from the junction. Reuse the asphalt batch and its clipping pass so
 * paint adds neither colliders nor material draws. */
export function paintBrush(map: Network, paving: Paving, batch: Asphalt) {
  function at(id: number, d: number, w = 0) {
    const r = map.roads[Math.abs(id)], sign = id < 0 ? -1 : 1;
    const s = sign > 0 ? d : r.length-d;
    const p = r.at(s), a = r.at(s-2), b = r.at(s+2);
    const k = w*sign/Math.hypot(b.z-a.z,b.x-a.x);
    return { x: p.x + k*(b.z-a.z), z: p.z - k*(b.x-a.x), y: p.y };
  }
  function edge(id: number, d: number, side: number) {
    return at(id,d,side*(map.roads[Math.abs(id)].half-.22));
  }

  function stroke(n: number, sample: (i: number) => Point, paint: number, width: number, bend?: Point) {
    let prev = sample(0), distance = 0;
    for (let k = 0; k <= n; ++k) {
      const p = sample(k), next = sample(Math.min(n,k+1));
      // Use the exact end tangent where two short curves meet.
      const lo = bend && k === n ? bend : prev, hi = bend && k === 0 ? bend : next;
      const dx = hi.x-lo.x, dz = hi.z-lo.z;
      const len = Math.hypot(dx,dz);
      distance += Math.hypot(p.x-prev.x,p.z-prev.z);
      const i = batch.vertices.length/3;
      for (const w of [-width,width]) {
        const x = p.x+dz*w/len, z = p.z-dx*w/len;
        const y = map.nearest(x,z,10,p.y)?.y ?? p.y;
        batch.point(x,y+.032,z,w,distance,5,paint,-1,-1,0,width);
      }
      if (k) {
        batch.indices.push(i-2,i-1,i,i,i-1,i+1);
        paving.guide(batch,i-2);
      }
      prev = p;
    }
  }
  function line(a: Point, b: Point, paint = white, bend?: Point, width = .1) {
    const n = Math.max(bend ? 4 : 1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/1.2));
    const sample = (i: number) => {
      const t = i/n;
      return bend ? between(between(a,bend,t),between(bend,b,t),t) : between(a,b,t);
    };
    stroke(n,sample,paint,width,bend);
  }
  return { at, edge, line, stroke };
}

/** The three Y junctions and five merge/turn areas at Qingshui. */
export function paintRamps(map: Network, paving: Paving, tile: Tile) {
  if (map.roads[198]?.name !== "清水桥") return;
  const { at, edge, line } = paintBrush(map, paving, tile(map.roads[198].points[0]));

  // Split the two-way centre into a tapered, striped median. Keep
  // the wide end open: it joins the two inside edges of the ramps.
  function split(stem: number, a: number, b: number, throat: number) {
    const tip = at(stem,4.7);
    const left = at(a,throat,-1.87), right = at(b,throat,1.87);
    line(tip,left,yellow);
    line(tip,right,yellow);
    for (let t = .29; t <= .98; t += .12) {
      line(between(tip,left,t-.05),between(tip,right,t+.035),yellow,undefined,.145);
    }
    for (const [id, side, nose] of [[a,1,left], [b,-1,right]] as const) {
      const d = mouths.get(id)!;
      line(nose,edge(id,d+.1,-side));
      line(edge(stem,4.7,-side),edge(id,d+.1,side),white,at(stem,0,-side*2.8));
    }
  }
  split(203,-201,-202,11.5);
  split(206,-205,-204,11.5);
  split(-206,208,207,7);

  // The priority street continues round the outside of each junction.
  // Guide traffic across only the opening, leaving room for a left turn.
  function through(incoming: number, outgoing: number, to: number) {
    const centre = at(incoming,0);
    line(at(incoming,6.2),at(outgoing,to),brokenYellow,centre);
    line(edge(incoming,6.2,1),edge(outgoing,to,-1),white,at(incoming,0,4.6));
    line(edge(incoming,6.2,-1),edge(outgoing,to,1),brokenWhite,at(incoming,0,-4.6));
  }
  through(35,199,6.2);
  through(-199,34,6.2);
  through(-34,200,4.45);

  // On a shallow merge the shoulder is shared for many metres.
  // Stripe only the wedge between the last dash and the ramp edge.
  function wedge(main: number, side: number, arm: number, from: number, to: number, ramp: number,
    resume = ramp+1.3) {
    const tip = edge(main,from,side), end = edge(main,to,side);
    const flank = at(arm,ramp,-side*1.55);
    line(tip,end,white,edge(main,(from+to)/2,side));
    line(tip,flank);
    for (let t = .35; t < .99; t += .21) {
      line(between(tip,end,t-.08),between(tip,flank,t+.05),white,undefined,.15);
    }
    line(flank,edge(arm,resume,-side));
  }
  wedge(196,-1,201,14.5,23,22);
  wedge(196,1,204,14.5,26.5,25.8,30);
  wedge(-196,1,202,5,12,12,15);
  wedge(34,1,-207,6.5,16,15);
  wedge(-34,-1,-208,6,13,12.3,15.5);
  // Round the outside of the yield lines into the adjoining road.
  line(edge(204,13,1),edge(204,30,1),white,edge(204,21,1));
  line(edge(202,8.5,1),edge(202,15,1),white,edge(202,11,1));
  line(edge(-208,6,-1),edge(-208,15.5,-1),white,edge(-208,10,-1));
}
