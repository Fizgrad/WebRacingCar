import type { Vec2 } from "../../track/spline";
import type { hillFork, Markings } from "./junctions";
import type { Network, Road } from "./network";
import type { Paving } from "./paving";
import { brokenWhite, brokenYellow, paintBrush, white } from "./rampPaint";
import type { Asphalt } from "./roads";

/** One piece of asphalt between the three trimmed cross-sections. Coordinates
 * are in the level part of the hill road, before the two grades diverge. */
export function paveHillFork(map: Network, fork: NonNullable<ReturnType<typeof hillFork>>,
  plans: ReadonlyMap<Road, Markings>, paving: Paving, batch: Asphalt,
  vertices: number[], indices: number[]) {
  const { entry, through, branch, node } = fork;
  const half = entry.half;
  const { at, edge, line, stroke } = paintBrush(map,paving,batch);
  function point({x,z}: Vec2, lateral = 0) {
    const i = batch.vertices.length/3, wheel = vertices.length/3;
    batch.point(x,node.y,z,lateral,0,-half,0);
    if (lateral <= half) vertices.push(x,batch.vertices[i*3+1],z);
    return { x,z,i,wheel };
  }
  type Vertex = ReturnType<typeof point>;
  function face(a: Vertex, b: Vertex, c: Vertex, gravel = false) {
    if ((b.x-a.x)*(c.z-a.z) < (b.z-a.z)*(c.x-a.x)) [b,c] = [c,b];
    batch.indices.push(a.i,b.i,c.i);
    if (!gravel) indices.push(a.wheel,b.wheel,c.wheel);
  }
  const centre = point(node);
  function arm(r: Road, start: boolean) {
    const plan = plans.get(r)![start ? "start" : "end"];
    const id = start ? r.id : -r.id, cut = plan.cut!;
    // Stop ordinary edge paint at the tangent to the grass. The yield
    // bars are set back another two metres, on the straight approach.
    const handoff = plan.inset + (plan.paint >= 24 ? 1.45 : .25);
    for (const side of [-1,1]) {
      line(edge(id,cut,side),edge(id,handoff,side),white,undefined,.084);
    }
    const end = point(at(id,cut)), normal = at(id,cut,1);
    const nx = normal.x-end.x, nz = normal.z-end.z;
    const rim = (sign: number, back = 0) => ({
      x: end.x+sign*r.half*nx+back*nz, z: end.z+sign*r.half*nz-back*nx,
    });
    return { id, cut, handoff, end, rim, hub: point(at(id,cut*.62)) };
  }
  type Arm = ReturnType<typeof arm>;
  const stem = arm(entry,false), main = arm(through,false), spur = arm(branch,true);

  // Each corner joins two edges on their own tangents. The verge uses
  // the same curve, offset one metre along its outward normal. Keep the
  // inside bend wide enough that the gravel never folds back on itself.
  function corner(a: Arm, b: Arm, sign: number, reachA: number, reachB: number, grass = false) {
    const p = a.rim(sign), q = a.rim(sign,reachA);
    const r = b.rim(-sign,reachB), s = b.rim(-sign);
    const count = 32;
    const stripe: (Vec2 & { y: number })[] = [];
    let previous: Vertex | undefined, shoulder: Vertex | undefined;
    for (let j = 0; j <= count; j++) {
      const t = j/count, u = 1-t;
      const x = u**3*p.x + 3*t*u*u*q.x + 3*t*t*u*r.x + t**3*s.x;
      const z = u**3*p.z + 3*t*u*u*q.z + 3*t*t*u*r.z + t**3*s.z;
      const dx = u*u*(q.x-p.x) + 2*t*u*(r.x-q.x) + t*t*(s.x-r.x);
      const dz = u*u*(q.z-p.z) + 2*t*u*(r.z-q.z) + t*t*(s.z-r.z);
      const k = sign/Math.hypot(dx,dz);
      const rim = point({x,z},half), outer = point({x:x-k*dz,z:z+k*dx},half+1);
      if (!grass) stripe.push({ x:x+.22*k*dz, y:node.y, z:z-.22*k*dx });
      if (previous && shoulder) {
        face(j <= count/2 ? a.hub : b.hub,previous,rim);
        face(previous,shoulder,rim,true);
        face(rim,shoulder,outer,true);
      }
      if (j === 0) face(a.end,a.hub,rim);
      if (j === count) face(b.end,b.hub,rim);
      if (j === count/2) {
        face(centre,a.hub,rim);
        face(centre,rim,b.hub);
      }
      previous = rim;
      shoulder = outer;
    }
    if (!grass) stroke(count,i => stripe[i],white,.084);
  }
  corner(stem,main,-1,6,14);
  corner(stem,spur,1,4.5,14);
  // Round only the grass, with separate edge lines on each road.
  corner(main,spur,-1,1.55,1.55,true);
  line(at(stem.id,stem.handoff),at(main.id,main.handoff),brokenYellow,node,.078);
  line(edge(stem.id,1.3,1),edge(main.id,main.cut,-1),brokenWhite,edge(main.id,6,-1),.084);
}
