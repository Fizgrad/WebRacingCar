import type { Network, Road } from "./network";

interface Arm {
  road: Road;
  x: number;
  z: number;
  atStart: boolean;
}

interface Approach {
  /** Distance from the node to the first clear cross-section. */
  inset: number;
  /** Five bits per approach. The low three are straight, left and right.
   * Above them: 0 arrows only, 1 stop, 2 roundabout, 3 yield without zebra. */
  paint: number;
  /** Use a shallow branch arrow where two exits lead almost straight ahead. */
  fork?: boolean;
  /** Keep the two-way centre visible through unusually long forks. */
  guide?: boolean;
}

export interface Markings { start: Approach; end: Approach }

const ahead = 1, left = 2, right = 4;

// The tangent intersection underestimates the length of a curved fork.
// At the three narrowest splits one kerb still runs through its neighbour
// for more than 24 m. Check the actual width before starting the paint.
function clearFork(network: Network, { road, atStart }: Arm, inset: number) {
  const limit = Math.min(60,road.length);
  for (; inset < limit; inset += .5) {
    const s = atStart ? inset : road.length-inset;
    const p = road.at(s), a = road.at(s-2), b = road.at(s+2);
    const k = road.half / Math.hypot(b.x-a.x,b.z-a.z);
    const clear = (side: number) => {
      const x = p.x + side*(b.z-a.z)*k, z = p.z - side*(b.x-a.x)*k;
      const near = network.nearest(x,z,12,p.y,{road,s});
      return !near || Math.abs(near.y-p.y)>3 || near.distance >= near.road.half + 1;
    };
    if (clear(1) && clear(-1)) break;
  }
  return inset;
}

function treatment(network: Network, a: Arm, arms: Arm[]): Approach {
  const { road } = a;
  const free = { inset: -80, paint: 0 };
  // Neither an abutment nor a crossing at a different elevation is a stop.
  if (arms.some(b => b.road.crossing || b.road.viaduct)) return free;
  if (road.zone === "roundabout") return { inset: road.length + 1, paint: 0 };
  if (arms.length < 3) return { inset: road.half + 1, paint: 0 };
  const circle = arms.some(b => b.road.zone === "roundabout");
  const slip = arms.some(b => b.road.name.endsWith("匝道"));
  let turns = 0, inset = road.half, narrow = false;
  const forward: Arm[] = [];
  for (const b of arms) {
    if (b === a) continue;
    // Both unit vectors point OUT of the node. The driver approaches along
    // -a. In the right-handed (+Z south) scene, their right is (a.z,-a.x).
    const across = a.z*b.x - a.x*b.z;
    const along = a.x*b.x + a.z*b.z;
    if (along > -.78) {
      const width = b.road.half + Math.max(0, along) * road.half;
      inset = Math.max(inset, width / Math.max(.3, Math.abs(across)));
      if (along > .5) narrow = true;
    }
    if (along > .89) continue;
    if (along <= -.78) forward.push(b);
    turns |= along <= -.78 ? ahead : across < 0 ? left : right;
  }
  if (circle) return { inset: 6.15, paint: 16 + right };
  // Keep a through lane continuous where a ramp peels off. Give the
  // smaller arm a yield line, without a pedestrian crossing on the ramp.
  if (slip && !road.name.endsWith("匝道") && (turns & ahead)) return { inset: road.half + 1, paint: turns };
  inset = Math.min(24, inset + 1);
  if (narrow && !slip) inset = clearFork(network,a,inset);
  const fork = !slip && forward.length === 2 && arms.length === 3;
  if (fork) {
    // Compare the two branches to one another, even on a bending main road.
    const main = forward.find(b => b.road.name === road.name && road.name) ?? forward[0];
    const branch = main === forward[0] ? forward[1] : forward[0];
    const side = (b: Arm) => a.z*b.x-a.x*b.z;
    // At a symmetric Y (including the south bridgehead) neither prong
    // continues the incoming road. Point to both sides of the fork.
    if (road.name !== main.road.name && side(main)*side(branch)<-.035) turns = left | right;
    else turns |= main.x*branch.z - main.z*branch.x < 0 ? left : right;
  }
  if (road.zone === "hill") {
    // No pedestrian crossing out in the mountains. Give way on the
    // narrower branch and on the approach from a trail into town.
    const minor = arms.some(b => b.road.zone !== "hill" || b.road.half > road.half);
    return { inset, paint: (minor ? 24 : 0) + turns, fork };
  }
  return { inset, paint: (slip ? 24 : 8) + turns, fork };
}

/** Executed once per network. Shader inputs stay constant over each
 * section so paint bends and climbs with the exact drivable triangles. */
export function planMarkings(network: Network) {
  const nodes = new Map<string, Arm[]>();
  const plans = new Map<Road, Markings>();
  for (const road of network.roads) {
    plans.set(road, { start: { inset: 0, paint: 0 }, end: { inset: 0, paint: 0 } });
    for (const atStart of [true, false]) {
      const p = atStart ? road.points[0] : road.points.at(-1)!;
      const id = p.x + "," + p.z;
      let arms = nodes.get(id);
      if (!arms) nodes.set(id, arms = []);
      const d = Math.min(12, road.length * .42);
      const q = road.at(atStart ? d : road.length - d);
      const len = Math.hypot(q.x-p.x, q.z-p.z);
      arms.push({ road, x: (q.x-p.x)/len, z: (q.z-p.z)/len, atStart });
    }
  }
  for (const arms of nodes.values()) {
    const approaches = arms.map(arm => treatment(network, arm, arms));
    const guide = approaches.some(a => a.fork) &&
      (approaches.some(a => a.inset > 24) || arms.some(a => a.road.zone === "bridge"));
    arms.forEach((arm,i) => {
      const plan = plans.get(arm.road)!;
      const approach = approaches[i];
      if (guide) approach.guide = true;
      plan[arm.atStart ? "start" : "end"] = approach;
    });
  }
  for (const [road, { start, end }] of plans) {
    const length = road.length - Math.max(0, start.inset) - Math.max(0, end.inset);
    const room = length / (start.paint && end.paint ? 2 : 1);
    for (const a of [start, end]) {
      if (room < 14.8) a.paint &= ~7;
      if (room < (a.paint >= 24 ? 4.65 : 5.25)) a.paint = 0;
    }
  }
  return plans;
}
