import type { SceneryBodies } from "../../physics/scenery";
import { Props, tau } from "../props";
import type { Tint, Vertex } from "../sceneryMesh";

const paint: Tint = [.97, .945, .822];
const dark: Tint = [.17, .20, .22];
const leaf: Tint = [.20, .37, .24];
const blue: Tint = [.075, .34, .76];

/** A circular blue sign faces each approach. The white arrows and the
 * tangent arrows on the road both circulate anticlockwise. */
function direction(g: Props, a: number, radius: number) {
  const x = Math.sin(a), z = Math.cos(a);
  const at = (u: number, v: number, r = radius): Vertex => [r*x + u*z, v, r*z - u*x];
  const disc = (u: number, v: number, t: number): Vertex =>
    at(u * Math.cos(t), 2.32 + u * Math.sin(t), radius + v);
  g.beam(dark, at(0,.24), at(0,2.4), .102);
  for (let i = 0; i < 24; ++i) {
    const t = tau*i/24, end = tau*(i+1)/24;
    g.quad(paint, disc(.81,0,t), disc(.81,0,end), disc(.745,0,end), disc(.745,0,t));
    g.triangle(blue, at(0,2.32), disc(.748,0,t), disc(.748,0,end));
  }
  for (let i = 0; i < 3; i++) {
    const t = tau * i / 3;
    for (let j = 0; j < 6; j++) {
      const u = t + j * .218, v = u + .218;
      g.quad(paint, disc(.415,.018,u), disc(.536,.018,u), disc(.536,.018,v), disc(.415,.018,v));
    }
    g.triangle(paint, disc(.29,.02,t+1.3), disc(.659,.02,t+1.3), disc(.453,.02,t+1.89));
  }
}

export function trafficIsland(
  island: { x: number; y: number; z: number; radius: number }, entries: number[], bodies: SceneryBodies,
) {
  const { x, y, z, radius: r } = island;
  const g = new Props(), markings = new Props();
  // The outer kerb is solid. Its collider leaves the entire ring clear,
  // including the innermost lane of each approach.
  bodies.trunk(x, y - .3, z, r, .94);
  g.disc(dark, [0,.04,0], r, .44, "y", 64);
  g.disc(paint, [0,.27,0], r, .2, "y", 64);
  g.disc(leaf, [0,.34,0], r-.52, .22, "y", 56);
  for (let i = 0; i < 48; ++i) {
    const a = i*tau/48;
    const band = (radius: number, t: number, h: number): Vertex =>
      [Math.sin(t)*radius, h, Math.cos(t)*radius];
    const b = a + tau/48;
    const color = i % 2 === 0 ? [.96,.69,.19] as const : dark;
    g.quad(color, band(r+.02,a,.09), band(r+.02,a,.31), band(r+.02,b,.31), band(r+.02,b,.09));
    if (i % 2 === 0) {
      markings.quad(paint, band(r+5.87,a,.08), band(r+6.03,a,.08), band(r+6.03,b,.08), band(r+5.87,b,.08));
    }
    g.soft(i % 4 < 2 ? [.40,.54,.20] : [.85,.39,.28],
      ...band(r-2.32,a,.55), 1.91, .72, 1.92, .72, 7, 3);
  }
  entries.sort((a,b) => a-b);
  // Trace the kerb and leave open throats at the feeder roads.
  for (let i = 0; i < 96; i++) {
    const a = tau*i/96, b = tau*(i+1)/96;
    const edge = (d: number, t: number): Vertex => [Math.sin(t)*d, .08, Math.cos(t)*d];
    for (const radius of [r+.96, r+10.95]) {
      if (radius > r+6 && entries.some(t => Math.cos((a+b)/2-t) > Math.cos(8.8/radius))) continue;
      markings.quad(paint, edge(radius-.078,a), edge(radius+.078,a), edge(radius+.078,b), edge(radius-.078,b));
    }
  }
  for (const [i, entry] of entries.entries()) {
    direction(g, entry, r-.7);
    const a = (entry + (entries[i+1] ?? entries[0]+tau)) / 2;
    for (const radius of [r+3.45, r+8.48]) {
      const at = (u: number, v: number): Vertex =>
        [(radius+v)*Math.sin(a) + u*Math.cos(a), .085, (radius+v)*Math.cos(a) - u*Math.sin(a)];
      markings.quad(paint, at(-1.82,-.18), at(-1.82,.18), at(.5,.18), at(.5,-.18));
      markings.triangle(paint, at(.48,-.69), at(1.82,0), at(.48,.69));
    }
  }
  const count = r > 10 ? 5 : 2;
  for (let i = 0; i < count; ++i) {
    const a = tau * i/count, h = 3.35 + (i%3)*.64;
    const dx = Math.sin(a)*r*.42, dz = Math.cos(a)*r*.42;
    g.disc([.34,.26,.21], [dx,h*.5,dz], .22, h, "y", 7);
    g.soft([.12,.30,.21], dx,h+.4,dz, 5.3,3.28,5.1,.76,9,4);
    g.soft([.24,.42,.24], dx+.43,h+1.56,dz-.44, 4.07,2.62,4.24,.8,8,4);
  }
  return { island: g, markings };
}
