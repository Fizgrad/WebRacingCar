import type { SceneryBodies } from "../../physics/scenery";
import { Finish, type SceneryMesh, type Tint } from "../sceneryMesh";
import type { Road } from "./network";

const limestone: Tint = [.94, .93, .87];
const concrete: Tint = [.71, .71, .67];
const soffit: Tint = [.46, .49, .50];
const metal: Tint = [.19, .27, .29];
const light: Tint = [1,.88,.69,Finish.lamp];
const bronze: Tint = [.52, .42, .29];

/** ZhengTong Bridge over Lijiagou. Local Z follows Kuizhou Road.
 * The arch is open underneath, including for camera and body queries. */
export function zhengTong(g: SceneryMesh, road: Road, bodies: SceneryBodies) {
  const { length, half } = road;
  const { x, y, z, yaw } = road.at(length / 2);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const span = road.arch / 2;
  const curve = (t: number) => -5.9 - 22.5 * (t/span)**2;
  const top = (t: number) => curve(t) + 2.88 + 1.25 * (t/span)**2;

  // Sweep the arch in continuous strips. The darker underside and a
  // narrow projecting lip give the box girder depth from the lower road.
  for (let i = 0; i < 64; ++i) {
    const a = (i / 32 - 1) * span, b = ((i+1) / 32 - 1) * span;
    const lo = curve(a), hi = curve(b), u = top(a), v = top(b);
    for (const side of [-1, 1]) {
      const r = side * 7.68, edge = side * 7.85;
      g.quad(limestone, [r,lo,a], [r,hi,b], [r,v,b], [r,u,a]);
      g.quad(concrete, [edge,u-.26,a], [edge,v-.26,b], [edge,v,b], [edge,u,a]);
    }
    g.quad(soffit, [-7.68,lo,a], [-7.68,hi,b], [7.68,hi,b], [7.68,lo,a]);
    g.quad(concrete, [-7.85,u,a], [7.85,u,a], [7.85,v,b], [-7.85,v,b]);
  }
  for (const side of [-1, 1]) {
    const foot = side * span;
    g.box(concrete, 0, -27.84, foot, 16.3, 8, 6.4);
    for (let i = 1; i <= 10; ++i) {
      const t = i * span / 6;
      const base = t <= span ? top(t) - .31 : -29;
      g.box(concrete, 0, -1.92, side*t, 17.7, 1.18, 2.02);
      for (const lateral of [-6.55, 0, 6.55]) {
        const w = i <= 6 ? 1.23 : 1.54;
        g.box(limestone, lateral, (base-1.9)/2, side*t, w, -1.9-base, w);
      }
    }
  }
  // A single indexed collider follows the actual arch and pier openings.
  // The drivable surface already belongs to the road network.
  const structure = g.collisionData();
  g.box(soffit, 0, -1.29, 0, 16.1, 1.08, length);
  g.box(concrete, 0, -.6, 0, 20.73, 1.06, length);
  g.box(limestone, 0, -.25, 0, 20.8, .38, length);
  for (const side of [-1, 1]) {
    // Pale stone parapets, a slim crash barrier and forked bronze lamps.
    const rim = 10.06 * side, edge = (half+.35)*side;
    g.box(concrete, side*8.71, .068, 0, 3.27, .28, length);
    g.box(limestone, rim, .49, 0, .44, .62, length);
    g.box(limestone, rim, 1.28, 0, .47, .18, length);
    g.box(metal, edge, .72, 0, .15, .13, length);
    g.box(concrete, edge, .24, 0, .33, .47, length);
    bodies.box(x+edge*cos, y+.53, z-edge*sin, .34, 1.14, length, yaw);
    bodies.box(x+rim*cos, y+.61, z-rim*sin, .45, 1.51, length, yaw);
    for (let t = -length / 2; t < length / 2; t += 2.9) {
      g.box(limestone, rim, .95, t, .5, .95, .34);
      g.box(metal, edge, .53, t, .125, .44, .14);
      for (const k of [.72,1.45,2.18]) g.box(concrete, rim, .96, t+k, .19, .52, .124);
    }
    for (let t = -120; t <= 120; t += 30) {
      const a = side*9.48;
      g.box(metal, a, 3.68, t, .158, 7.25, .158);
      g.box(bronze, a, .78, t, .37, 1.18, .37);
      for (const arm of [-1,1]) {
        g.beam(bronze, [a,6.25,t], [a+arm*.86,7.68,t], .146);
        g.beam(metal, [a+arm*.16,7.28,t], [a+arm*1.25,7.91,t], .29, .43);
        g.beam(light, [a+arm*.3,7.18,t], [a+arm*1.15,7.67,t], .13, .32);
      }
    }
  }
  return structure;
}
