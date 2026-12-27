import type { Network, Road } from "./network";

interface Arm {
  road: Road;
  x: number;
  z: number;
  atStart: boolean;
}

interface Approach {
  /** Length replaced by a single, fitted intersection surface. */
  cut?: number;
  /** Distance from the node to the first clear cross-section. */
  inset: number;
  /** Five bits per approach. The low three are straight, left and right.
   * Above them: 0 arrows only, 1 stop, 2 roundabout, 3 yield without zebra. */
  paint: number;
  /** Use a shallow branch arrow where two exits lead almost straight ahead. */
  fork?: boolean;
  /** Keep the two-way centre visible through unusually long forks. */
  guide?: boolean;
  /** Length of the broken edge beside a ramp on this mainline arm. */
  merge?: number;
  /** Both roads use this same cross-section at a continuous bend. */
  seam?: { nx: number; nz: number; half: number };
}

export interface Markings { start: Approach; end: Approach }

/** The westbound hill road bends by 8 degrees, the uphill spur by 35.
 * All three have equal widths and no street names in the map data. */
export function hillFork(map: Network) {
  const entry = map.roads[171], through = map.roads[120], branch = map.roads[172];
  const node = entry?.points.at(-1);
  if (!node || !through || !branch || entry.half !== through.half || entry.half !== branch.half) return;
  const meets = (p: typeof node) => p.x === node.x && p.z === node.z;
  if (meets(through.points.at(-1)!) && meets(branch.points[0])) return { entry, through, branch, node };
}

const ahead = 1, left = 2, right = 4;
const outgoing = (a: Arm) => a.road.oneWay === (a.atStart ? 1 : -1);

// The tangent intersection underestimates the length of a curved fork.
// At the three narrowest splits one kerb still runs through its neighbour
// for more than 24 m. Check the actual width before starting the paint.
function clearFork(network: Network, { road, atStart }: Arm, inset: number, merge = false) {
  // A ramp starts inside a wide main road. Its first few metres can
  // clear BOTH edge lines before the ramp reaches the outer lane.
  const limit = merge ? Math.min(35,road.length/2) : Math.min(80,road.length);
  let edge = inset;
  for (let d = inset; d < limit; d += .5) {
    const s = atStart ? d : road.length-d;
    const p = road.at(s), a = road.at(s-2), b = road.at(s+2);
    const k = road.half / Math.hypot(b.x-a.x,b.z-a.z);
    const clear = (side: number) => {
      const x = p.x + side*(b.z-a.z)*k, z = p.z - side*(b.x-a.x)*k;
      const near = network.nearest(x,z,12,p.y,{road,s});
      return !near || Math.abs(near.y-p.y)>3 || near.distance >= near.road.half + 1;
    };
    if (clear(1) && clear(-1)) {
      if (!merge) break;
    } else edge = d+.5;
  }
  return edge;
}

function treatment(network: Network, a: Arm, arms: Arm[]): Approach {
  const { road } = a;
  const free = { inset: -80, paint: 0 };
  if (outgoing(a)) return { inset: road.half+1, paint: 0 };
  // Neither an abutment nor a crossing at a different elevation is a stop.
  if (arms.some(b => b.road.crossing || b.road.viaduct)) return free;
  if (road.zone === "roundabout") return { inset: road.length + 1, paint: 0 };
  if (arms.length < 3) return { inset: road.half + 1, paint: 0 };
  if (network.toll && arms.some(b => b.road === network.toll)) {
    // The closed spur isn't a through route. Direct traffic around the
    // bend between Kuizhou West and Ziyun, yielding from the forecourt.
    if (road === network.toll) return { inset: 10, paint: 24 + left + right };
    return road.name === "紫云街" ? { inset: 9, paint: right } : { inset: 16, paint: left };
  }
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
    // At a ramp split the adjacent prong can be a legal exit for the
    // opposite flow. Do not point drivers back around the splitter.
    if (along > (slip ? .5 : .89)) continue;
    if (b.road.oneWay && !outgoing(b)) continue;
    if (along <= -.78) forward.push(b);
    turns |= along <= -.78 ? ahead : across < 0 ? left : right;
  }
  if (circle) return { inset: 6.15, paint: 16 + right };
  if (road.oneWay) {
    // Find the first clear cross-section on the actual curve. The tangent
    // overestimates the inset on the short ramp beside the planted island.
    return { inset: clearFork(network,a,road.half+1), paint: 24+(turns || ahead) };
  }
  const fork = forward.length === 2 && arms.length === 3;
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
  // On a two-way ramp splitting into two one-way arms, only traffic
  // merging in yields. The outbound lane follows its own arrow.
  if (slip && (turns & ahead)) return { inset: road.half + 1, paint: turns, fork };
  inset = Math.min(24, inset + 1);
  if (narrow && !slip) inset = clearFork(network,a,inset);
  if (road.zone === "hill") {
    // No pedestrian crossing out in the mountains. Give way on the
    // narrower branch and on the approach from a trail into town.
    const minor = arms.some(b => b.road.zone !== "hill" || b.road.half > road.half);
    return { inset, paint: (minor ? 24 : 0) + turns, fork };
  }
  return { inset, paint: (slip ? 24 : 8) + turns, fork };
}

// A two-way bend is a single ribbon. Use the local tangent at
// the join, not the 12 m lookahead used to classify intersection arrows.
function bendSeam(arms: Arm[]) {
  if (arms.length !== 2 || arms.some(({road}) => road.viaduct || road.crossing || road.zone === "roundabout")) return;
  const [a,b] = arms;
  const heading = ({road, atStart}: Arm) => road.at(atStart ? 0 : road.length).yaw + (atStart ? 0 : Math.PI);
  const u = heading(a), v = heading(b);
  if (Math.cos(u-v) > -.94) return;
  // Keep the cross-section perpendicular to a straight bridge and its rails.
  const yaw = a.road.zone === "bridge" ? u : b.road.zone === "bridge" ? v + Math.PI :
    Math.atan2(Math.sin(u)-Math.sin(v), Math.cos(u)-Math.cos(v));
  const half = arms.find(r => r.road.zone === "bridge")?.road.half ?? (a.road.half+b.road.half)/2;
  return { nx: Math.cos(yaw), nz: -Math.sin(yaw), half };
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
    // Each pair of one-way branches at Qingshui serves its own side
    // of the divided road. Weld the through lanes as a continuous bend.
    const main = arms.filter(a => !a.road.oneWay);
    const paired = arms.length === 4 && main.length === 2 && main[0].road.name === main[1].road.name &&
      arms.filter(outgoing).length === 1;
    const through = paired ? main : arms;
    const seam = bendSeam(through);
    const approaches = arms.map(arm => treatment(network, arm, arms));
    const guide = approaches.some(a => a.fork) &&
      (approaches.some(a => a.inset > 24) || arms.some(a => a.road.zone === "bridge"));
    arms.forEach((arm,i) => {
      const plan = plans.get(arm.road)!;
      const approach = approaches[i];
      if (paired && arm.road.oneWay && !outgoing(arm)) {
        // A driver yielding to the trunk can only join the adjacent lane.
        approach.paint = 24 + ahead;
      }
      if (seam && through.includes(arm)) {
        const sign = arm.atStart === (arm === through[0]) ? 1 : -1;
        approach.seam = { nx: sign*seam.nx, nz: sign*seam.nz, half: seam.half };
        if (paired) {
          const exit = arms.find(outgoing)!;
          const rightExit = arm.z*exit.x-arm.x*exit.z > 0;
          approach.inset = 0;
          approach.paint = rightExit ? ahead | right : ahead;
          approach.fork = rightExit;
          approach.merge = clearFork(network,arm,3,true);
        } else approach.inset = -80;
      }
      // Some winding side roads run parallel long after a T-junction.
      if (guide || (arm.road.zone === "hill" && approach.inset > 32)) approach.guide = true;
      plan[arm.atStart ? "start" : "end"] = approach;
    });
  }
  const hill = hillFork(network);
  if (hill) {
    // Keep the split arrow on the stem. A sharp turn between the two
    // upper arms would be a U-turn, so don't advertise it on either arm.
    plans.get(hill.entry)!.end = { cut: 8, inset: 9, paint: ahead | right, fork: true };
    plans.get(hill.through)!.end = { cut: 23, inset: 24, paint: ahead };
    plans.get(hill.branch)!.start = { cut: 23, inset: 25, paint: 24 };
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
