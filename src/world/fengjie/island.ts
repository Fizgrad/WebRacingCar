import type { SceneryBodies } from "../../physics/scenery";
import { tint } from "../county/palette";
import { Props, tau } from "../props";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";
import { footbridge, walkwayRadius } from "./footbridge";
import { plantIsland, radial } from "./islandGarden";
import type { Network } from "./network";

const paint: Tint = [.97, .945, .822];
const dark: Tint = [.152, .177, .19];
const stone: Tint = [.675,.659,.586];
const zinc: Tint = [.49,.536,.565];
const amber: Tint = [.919,.642,.18];
const blue: Tint = [.075, .29, .675, Finish.enamel];

/** A pressed steel disc, with the clamps and mast entirely behind it.
 * In local coordinates the face points toward the approaching car (+Z). */
function direction(g: Props, r: number, a: number, near: boolean) {
  g.place(...radial(r-.73,a,0),a,() => {
    const center = r < 9 ? 2.04 : 2.21, scale = r < 9 ? .71 : .83;
    const disc = (radius: number, angle: number, depth = .084): Vertex =>
      [scale*radius*Math.cos(angle),center+scale*radius*Math.sin(angle),depth];
    const count = near ? 36 : 20;
    const metal: Tint = [.745,.772,.765,Finish.enamel];
    g.turn(zinc,[0,0,-.084],[[.34,.074],[center+.35,.058]],"y",near ? 10 : 6);
    if (near) {
      g.turn(dark,[0,0,-.084],[[.33,.151],[.59,.151],[.66,.085]],"y",10);
      for (const h of [center-.26,center+.26]) {
        g.box(zinc,0,h,-.021,.91*scale,.063,.047);
        g.box(dark,0,h,-.108,.167,.095,.124);
      }
      for (const h of [.75,1.03]) g.disc(amber,[0,h,-.084],.077,.118,"y",10);
    }
    for (let i=0; i<count; i++) {
      const u = i*tau/count, v = (i+1)*tau/count;
      g.triangle(zinc,[0,center,0],disc(.784,v,0),disc(.784,u,0));
      g.quad(dark,disc(.784,u,0),disc(.784,v,0),disc(.784,v),disc(.784,u));
      g.quad(metal,disc(.784,u),disc(.784,v),disc(.722,v),disc(.722,u));
      g.triangle(blue,[0,center,.084],disc(.722,u),disc(.722,v));
    }
    for (let i=0; i<3; i++) {
      const t = tau*i/3+.21;
      const n = near ? 9 : 4;
      for (let j=0; j<n; j++) {
        const u = t+j*1.31/n, v = t+(j+1)*1.31/n;
        g.quad(metal,disc(.38,u,.1),disc(.51,u,.1),disc(.51,v,.1),disc(.38,v,.1));
      }
      g.triangle(metal,disc(.241,t+1.309,.1),disc(.635,t+1.309,.1),disc(.46,t+1.91,.1));
    }
  });
}

/** The painted face and stone cap are strips of one cross-section.
 * Gaps between the blocks reveal a narrow grout joint, never the road. */
function kerb(g: Props, r: number, near: boolean) {
  const count = r < 9 ? 32 : 64, width = r < 9 ? .4 : .55;
  const mortar: Tint = [.325,.321,.294];
  for (let i=0; i<count; i++) {
    const start = i*tau/count, end = (i+1)*tau/count;
    const cap = tint(stone,.92+.14*Math.abs(Math.sin(11*i)));
    const face = i%2 ? amber : dark;
    const block = (a: number, b: number, joint: boolean) => {
      const band = (color: Tint, u: number, y: number, v: number, h: number) =>
        g.quad(joint ? mortar : color,radial(r-u,a,y),radial(r-u,b,y),radial(r-v,b,h),radial(r-v,a,h));
      if (near) {
        band(dark,.022,-.1,0,.126);
        band(face,0,.126,0,.307);
        band(cap,0,.307,.04,.367);
        band(cap,.04,.367,width-.04,.41);
        band(mortar,width-.04,.41,width,.385);
      } else {
        band(face,0,-.1,0,.345);
        band(cap,0,.345,width,.385);
      }
    };
    const split = end-(near ? .022/r : 0);
    block(start,split,false);
    if (near) block(split,end,true);
  }
}

export function trafficIsland(
  island: Network["islands"][number], entries: number[], bodies: SceneryBodies,
) {
  const { x, y, z, radius: r, name } = island;
  const markings = new Props();
  const collision = name === "人和街转盘" ? new Props() : undefined;
  bodies.trunk(x, y - .3, z, r, .94);
  entries.sort((a,b) => a-b);
  for (let i=0; i<48; i+=2) {
    const a = i*tau/48, b = (i+1)*tau/48;
    markings.quad(paint,radial(r+5.87,a,.08),radial(r+6.03,a,.08),radial(r+6.03,b,.08),radial(r+5.87,b,.08));
  }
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
    const a = (entry + (entries[i+1] ?? entries[0]+tau)) / 2;
    if (collision) {
      // Project the four walks into the existing transparent paint batch.
      // The red channel stores coverage, tapering to zero on all sides.
      markings.place(0,0,0,a,() => {
        const corner = (i: number, j: number): Vertex => [
          (i<2 ? -1 : 1)*(j ? 1.05 : 2.45),.081,
          r+(i===0 || i===3 ? -.25+1.08*j : 13.85-1.3*j),
        ];
        markings.surface([1,0,0],4,1,corner,(_,j) => j);
        markings.quad([1,0,0],corner(0,1),corner(1,1),corner(2,1),corner(3,1));
      });
    }
    for (const radius of [r+3.45, r+8.48]) {
      const at = (u: number, v: number): Vertex =>
        [(radius+v)*Math.sin(a) + u*Math.cos(a), .085, (radius+v)*Math.cos(a) - u*Math.sin(a)];
      markings.quad(paint, at(-1.82,-.18), at(-1.82,.18), at(.5,.18), at(.5,-.18));
      markings.triangle(paint, at(.48,-.69), at(1.82,0), at(.48,.69));
    }
  }

  function build(near: boolean) {
    const g = new Props();
    // U distinguishes foliage from stone, V holds the overhead walkway radius.
    const overhead = collision ? walkwayRadius(r) : 0;
    kerb(g,r,near);
    g.groupUV(0,overhead);
    plantIsland(g,name,r,near);
    g.groupUV(1,overhead);
    for (const entry of entries) direction(g,r,entry,near);
    g.groupUV(0,0);
    if (collision) {
      footbridge(g,entries,r,near ? collision : undefined);
      g.groupUV(0,overhead);
    }
    return g;
  }
  return { island: build(true), silhouette: build(false), markings, collision };
}
