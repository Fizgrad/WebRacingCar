import { pane, slate, tile, tint, zinc } from "../county/palette";
import type { Building } from "../county/signs";
import { Finish, type Tint } from "../sceneryMesh";

const rail: Tint = [.276,.305,.323];
const shade: Tint = [.224,.251,.267];
const planter: Tint = [.523,.298,.195];
const leaves: Tint = [.156,.338,.123];
const linen: Tint[] = [[.617,.232,.224],[.79,.743,.632],[.217,.386,.523],[.727,.483,.212]];
const porch: Tint = [1,.795,.471,Finish.lamp];
const storey = 3.04;

// The downhill side of a stepped site exposes a retaining wall. Carry
// the same stone courses round the corners and vent the upper basement.
export function hillsidePlinth(g: Building, w: number, d: number, h: number, tier: number) {
  for (let y=-.21;y> -h+.3;y-=1.56) g.box(slate,0,y,0,w+.76,.082,d+.76);
  if (tier<2) return;
  for (let i=0;i<4;i++) {
    g.place(0,0,0,i*Math.PI/2,()=>{
      const width = i%2 ? d : w, face = -(i%2 ? w : d)/2-.36;
      for (let j=-1;j<=1;j++) {
        const x = j*width*.31;
        g.box(shade,x,-.96,face,1.67,.57,.085);
        for (const y of [-1.1,-.96,-.82]) g.box(zinc,x,y,face-.065,1.58,.039,.07);
      }
    });
  }
}

// Draw the outdoor unit as a projecting case, circular fan and compressor
// cover. The darker face behind it is the shadow inside the mounting cage.
function condenser(g: Building, x: number, y: number, z: number) {
  g.quad(shade,[x-.59,y-.49,z+.07],[x+.57,y-.49,z+.07],[x+.57,y+.36,z+.07],[x-.59,y+.36,z+.07]);
  g.box(tile,x,y,z-.17,.97,.67,.49);
  const cover = z-.444;
  g.quad(zinc,[x+.25,y-.28,cover],[x+.32,y-.28,cover],[x+.32,y+.28,cover],[x+.25,y+.28,cover]);
  const point = (i: number): [number,number,number] =>
    [x-.104+.257*Math.cos(i*Math.PI/4),y+.257*Math.sin(i*Math.PI/4),cover];
  g.quad(rail,point(0),point(1),point(2),point(3));
  g.quad(rail,point(3),point(4),point(5),point(6));
  g.quad(rail,point(6),point(7),point(0),point(3));
}

// In a local elevation, the wall sits at Z=0 and the street is on -Z.
// Keep the same projecting bays and shadowed returns at both visible LODs.
function loggia(g: Building, center: number, span: number, count: number, wall: Tint, trim: Tint,
  enclosed: boolean, detail: boolean, high: boolean, seed: number) {
  const a = center-span/2, b = center+span/2;
  const top = storey*count, front = enclosed ? -.81 : -1.08;
  const band = (c: Tint, y: number, h: number, z: number, from = a, to = b) =>
    g.quad(c,[from,y,z],[to,y,z],[to,y+h,z],[from,y+h,z]);
  const soffit = (c: Tint, y: number) =>
    g.quad(c,[a,y,front],[b,y,front],[b,y,0],[a,y,0]);
  for (const x of [a,b]) {
    g.quad(trim,[x,storey,0],[x,storey,front],[x,top,front],[x,top,0],.81);
    band(wall,storey,top-storey,front-.06,x-.092,x+.092);
  }
  soffit(shade,storey);
  soffit(wall,top);
  if (enclosed) {
    // Projecting glazed dining rooms. Reuse the floor coordinates so a
    // lit room doesn't move when the balcony geometry is simplified.
    g.bays(tint(wall,.84),[a,storey,front],[b,storey,front],top-storey,1,count,true,1);
    if (detail) for (const u of [.25,.75]) {
      const x = a+span*u;
      band(rail,storey,top-storey,front-.027,x-.035,x+.035);
    }
  }
  // Retain the glazed stack in silhouette. Its shader already draws the
  // floor lines, so distant rooms need no individual projecting slabs.
  if (!detail && enclosed) return;
  for (let j=1; j<count; j++) {
    const y = storey*j;
    band(enclosed ? trim : wall,y,enclosed ? .32 : .68,front-.034);
    if (!detail) continue;
    band(shade,y+.02,.084,front-.043);
    if (enclosed) {
      if (high) band(zinc,y+2.51,.078,front-.043);
      continue;
    }
    // Overhead shade, recessed walkable slab and metal balustrade.
    if (j>1) soffit(shade,y);
    band(rail,y+1.12,.093,front-.041);
    if (!high) continue;
    soffit(trim,y+.17);
    for (let k=1;k<4;k++) {
      const x = a+span*k/4;
      band(rail,y+.63,.56,front-.052,x-.029,x+.029);
    }
    const room = (seed+j*31)%53;
    if (room<10) {
      // Laundry hangs over a few rails, in groups of two.
      const x = center+span*(room/20-.25);
      band(linen[room%4],y+.51,.72,front-.077,x-.49,x+.15);
      band(linen[(room+1)%4],y+.74,.49,front-.081,x+.21,x+.58);
    } else if (room<17) {
      const x = center+span*(room%2 ? .21 : -.21);
      g.box(planter,x,y+.78,front-.12,1.13,.26,.38);
      for (let k=-1;k<=1;k++) {
        const u = x+k*.331, v = y+1.16+.17*Math.sin(k+room);
        g.triangle(leaves,[u-.24,y+.88,front-.24],[u+.25,y+.88,front-.24],[u,v,front-.33],.74,1.54);
        g.triangle(leaves,[u-.23,y+.93,front-.33],[u+.16,y+.93,front-.33],[u+.11,v-.63,front-.42],1.24,.66);
      }
    }
  }
  band(wall,top-.16,.25,front-.075,a-.13,b+.13);
}

/** A pale frame around dark balcony stacks on the tall riverside estates.
 * Older walk-ups have shallower bays, patched awnings and external cooling.
 * Geometry starts above the ground storey, leaving the collision plan alone. */
export function balconies(g: Building, w: number, depth: number, floors: number, style: number,
  wall: Tint, trim: Tint, lod: number, tier: number) {
  const tall = floors>=15, detail = lod===0, high = detail && tier===2;
  const height = storey*floors, cap = style%4;
  const count = tall && cap===0 ? floors-2 : floors;
  const seed = Math.round((w+depth+wall[0])*1037);
  const width = Math.min(w*(tall ? .242 : .214),5.36);
  for (let side=0;side<2;side++) g.place(0,0,side ? depth/2 : -depth/2,side*Math.PI,()=>{
    for (const s of [-1,1]) {
      const enclosed = tall ? cap===2 || (style+side)%3!==1 : (style+side)%3===1;
      loggia(g,w*.278*s,width,count,wall,trim,enclosed,detail,high,seed+13*side+8*s);
      if (!detail) continue;
      const x = s*w*.433;
      // Continuous downpipe beside the window reveals.
      g.box(trim,x,height*.5,-.166,.17,height,.362);
      if (!high) continue;
      for (let j=1;j<Math.min(11,count);j++) {
        const room = (seed+side*31+s*19+j*37)%61;
        if (room < (tall ? 13 : 21)) condenser(g,x,storey*j+.71,-.34);
        if (!tall && room>=22 && room<34) {
          const y = storey*j+2.68;
          const c = linen[room%4], u = s*w*.085;
          g.quad(c,[u-1.04,y,0],[u+1.04,y,0],[u+1.04,y-.31,-.82],[u-1.04,y-.31,-.82]);
          g.quad(c,[u-1.04,y-.31,-.82],[u+1.04,y-.31,-.82],[u+1.04,y-.48,-.82],[u-1.04,y-.48,-.82]);
        }
      }
    }
    if (high && !tall) {
      // Units hung on the side wall sit between the kitchen windows.
      g.place(w/2,0,0,-Math.PI/2,()=>{
        for (let j=1;j<count;j++) {
          const column = (seed+side*19+j*47)%13;
          if (column<6) condenser(g,column<3 ? -.24*depth : .24*depth,j*storey+.63,-.117);
        }
      });
    }
    if (detail) {
      const d = tall && cap!==2 ? -.74 : -.11;
      g.box(pane,0,1.49,d,2.41,2.69,.17);
      g.box(trim,0,2.99,d-.36,3.04,.29,.98);
      if (high) {
        g.box(porch,0,2.81,d-.58,1.36,.088,.21);
        g.box(zinc,0,1.47,d-.13,.092,2.64,.085);
        g.box(tile,0,2.26,d-.13,2.39,.093,.085);
      }
    }
  });
  // Paired recessed grilles on the rooftop service housing. The roof
  // silhouette is identical while changing distance or quality.
  if (!detail || (tall ? cap===1 || cap===3 : cap===0)) return;
  const x = cap===2 ? .21*w : cap===3 ? -.146*w : 0;
  for (const s of [-1,1]) for (const u of [-1,1]) {
    const p = x+u*w*.115, z = s*(depth*.285+.03);
    g.box(slate,p,height+1.55,z,w*.177,1.56,.069);
    if (high) for (let k=0;k<4;k++) {
      const a = p-w*.089, b = p+w*.089, y = height+1.03+.36*k, v=z+s*.082;
      g.quad(trim,[a,y,v],[b,y,v],[b,y+.127,v],[a,y+.127,v],.81);
    }
  }
}
