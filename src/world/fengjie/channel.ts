import { catmullRomClosed, resampleClosedByArcLength } from "../../track/spline";

// Scenic shipping circuit through the main span. Both directions have
// separate lanes, with a turning basin at each end, clear of the banks.
// Points are in game metres and aren't surveyed navigation marks.
const bends = [
  [470,1160],[630,1055],[1080,794],[1540,457],[1830,202],[2060,16],
  [2410,-198],[2810,-452],[3270,-781],[3900,-1108],[4840,-1430],
  [5670,-1660],[6510,-1930],[7170,-2090],[7600,-2160],
  [7770,-2210],[7830,-2320],[7790,-2430],[7660,-2470],
  [7170,-2390],[6480,-2220],[5570,-1940],[4760,-1710],[3750,-1350],
  [3130,-991],[2700,-642],[2290,-346],[1920,-142],[1640,52],
  [1370,285],[895,634],[537,822],[322,955],[279,1070],[333,1163],
];
export function shippingLane() {
  const points = resampleClosedByArcLength(catmullRomClosed(bends.map(([x,z])=>({x,z})),28),4);
  const count = points.length;
  function at(distance:number) {
    const t = distance/4, i=Math.floor(t)%count, f=t-Math.floor(t);
    const a=points[i], b=points[(i+1)%count];
    return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f};
  }
  return {
    length:count*4,
    position(distance: number) {
      // A long hull turns about its centre, following the mean heading
      // over its own length instead of snapping at each sample.
      const p=at(distance), a=at(distance+count*4-27), b=at(distance+27);
      return {...p, yaw: Math.atan2(b.x-a.x,b.z-a.z)};
    },
  };
}
