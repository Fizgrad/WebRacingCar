import type { Tint } from "../sceneryMesh";
import { jade, slate, soot, tile, tint, zinc } from "./palette";
import type { Building } from "./signs";

const shadow: Tint = [.176,.195,.201];
const trim = tint(zinc,1.14);
const glass: Tint = [.241,.342,.39];
const storey = 3.04;

/** One stack of projecting casements. A splayed cheek lets the side pane
 * catch a different part of the sky from the centre of the same window. */
export function oriel(g: Building, x: number, span: number, floors: number, wall: Tint,
  start = 0, projection = .56) {
  const y=start*storey, h=(floors-start)*storey, edge=.485*span;
  const z=-projection, a=edge-.24;
  const sill=tint(wall,.81);
  g.bays(wall,[x-a,y,z],[x+a,y,z],h,1,floors,true,start);
  for (const side of [-1,1]) {
    const u=x+side*edge, v=x+side*a;
    g.bays(glass,[u,y,0],[v,y,z],h,1,floors,true,start);
    g.box(trim,v,y+h*.5,z,.072,h,.084);
    g.box(sill,u,y+h*.5,-.067,.156,h,.155);
    g.quad(shadow,[u,y,0],[x,y,0],[x,y,z],[v,y,z]);
    g.quad(sill,[u,y+h,0],[x,y+h,0],[x,y+h,z],[v,y+h,z]);
  }
  // Dark underside to each projecting lip, with a chamfered drip cap.
  for (let j=start;j<=floors;j++) {
    const base=j*storey+(j===floors ? -.138 : .09);
    g.box(sill,x,base,z-.007,span-.13,.187,.178);
    g.box(shadow,x,base-.086,z-.04,span-.18,.044,.136);
    if (j===floors) continue;
    g.box(trim,x,base+1.538,z-.04,.069,2.758,.064);
    g.box(trim,x,base+2.36,z-.058,2*a,.059,.068);
  }
}

/** An old split system in a pair of steel angles. Use a short profile
 * around the fan so that its rim remains visible from the road below. */
export function condenser(g: Building, x: number, y: number, z: number) {
  for (const side of [-1,1]) {
    const u=x+side*.346;
    g.box(slate,u,y-.374,(z-.46)/2,.081,.064,.48-z);
    g.beam(slate,[u,y-.86,0],[u,y-.385,z-.254],.046);
  }
  g.box(shadow,x,y-.061,-.044,1.067,.749,.096);
  g.box(tile,x,y,z-.17,.984,.67,.487);
  g.box(trim,x,y+.337,z-.168,1.027,.055,.515);
  const face=z-.42, centre=x-.116;
  g.turn(slate,[centre,y,face],[[-.036,0],[-.036,.235],[-.05,.261],[0,.272]],"z",12);
  g.disc(trim,[centre,y,face-.057],.063,.038,"z",8);
  for (let i=-3;i<=3;i++) {
    const r=.252-.012*i*i, v=y+i*.063, w=face-.061;
    g.quad(zinc,[centre-r,v,w],[centre+r,v,w],[centre+r,v+.015,w],[centre-r,v+.015,w]);
  }
  g.box(jade,x+.34,y+.167,face,.209,.087,.028);
  for (let i=0;i<4;i++) g.box(slate,x+.34,y-.109+.048*i,face,.154,.016,.017);
  g.pipe(tint(tile,.83),[[x+.471,y-.16,z-.091],[x+.636,y-.203,z-.084],
    [x+.688,y-.359,z],[x+.688,y-.792,.009]],.043,5);
}

/** A short cantilevered rain visor, occasionally left over a kitchen
 * window when the rest of the elevation has been re-tiled. */
export function hood(g: Building, x: number, y: number, z: number, width: number, dye: Tint) {
  const a=x-width/2,b=x+width/2, front=z-.648;
  g.quad(dye,[a,y,z],[b,y,z],[b,y-.186,front],[a,y-.186,front]);
  g.box(dye,x,y-.246,front,width,.12,.047);
  g.box(soot,x,y-.311,front,width,.033,.046);
  for (const u of [a+.146,b-.146]) {
    g.beam(zinc,[u,y-.547,z],[u,y-.219,front+.076],.039);
  }
}
