import { pane, slate, tile, tint, zinc } from "../county/palette";
import { parapet } from "../county/roofDetail";
import { condenser, oriel } from "../county/casements";
import { downpipe, sills } from "../county/sills";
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
      // On a cut hillside the lower storeys are retained by regularly
      // spaced pilasters. Carry them into the slope, below the toe beam.
      const bays=Math.round(width/4.8);
      for (let j=0;j<=bays;j++) {
        const x=(j/bays-.5)*(width-.22);
        g.box(tint(slate,1.22),x,-h*.5-.23,face-.097,.43,h+.51,.409);
        g.box(slate,x,-h+.034,face-.122,.69,.715,.574);
      }
      g.box(tint(zinc,.75),0,-.25,face-.126,width+.325,.209,.476);
      for (let j=-1;j<=1;j++) {
        const x = (Math.floor(bays*(.5+j*.31))+.5-bays*.5)*(width-.22)/bays;
        g.box(shade,x,-.96,face,1.67,.57,.085);
        for (const y of [-1.1,-.96,-.82]) g.box(zinc,x,y,face-.065,1.58,.039,.07);
      }
    });
  }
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

// Long walk-ups share stairs between two flats. Centre the stair glazing
// and balcony stacks on the bays of the wall retained in the far mesh.
function walkUp(g: Building, w: number, floors: number, style: number, wall: Tint, trim: Tint,
  entrance: boolean, detail: boolean, high: boolean, seed: number, ground: (x: number) => number) {
  const columns = Math.round(w/3.33), bay = w/columns, units = columns >= 11 ? 3 : 2;
  const axis = (i: number, n: number) => (Math.floor((i+.5)*columns/n)+.5)*bay-w/2;
  if (!entrance) {
    for (let i=0;i<2*units;i++) {
      const enclosed = (style+i)%3 !== 0;
      loggia(g,axis(i,2*units),bay*.84,floors,wall,trim,enclosed,detail,high,seed+i*17);
    }
    return;
  }
  const height = floors*storey;
  for (let i=0;i<units;i++) {
    // Each stairwell meets its own terrace. Extend the stair facing over
    // exposed basement courses while the upper windows stay on half floors.
    const x = axis(i,units), landing = ground(x)+.18;
    const panel = (t: Tint, y: number, z: number, width: number, h: number) => {
      const a = x-width/2, b = x+width/2;
      y += landing;
      g.quad(t,[a,y,z],[b,y,z],[b,y+h,z],[a,y+h,z]);
    };
    const half = bay*.46, foot = landing-1;
    panel(trim,-1,-.47,2*half,height-foot);
    for (const u of [x-half,x+half]) {
      g.quad(trim,[u,foot,0],[u,foot,-.47],[u,height,-.47],[u,height,0],.82);
    }
    const first = Math.ceil((landing+3.64)/storey-.5), bottom = (first+.5)*storey;
    if (first<floors-1) g.bays(tint(wall,.84),[x-1.09,bottom,-.51],[x+1.09,bottom,-.51],
      storey*(floors-1-first),1,floors-1,"grille",first);
    panel(pane,.12,-.52,2.08,2.52);
    if (!detail) {
      panel(wall,2.68,-1.08,3.06,.26);
      const y = landing+2.94;
      g.quad(wall,[x-1.53,y,0],[x+1.53,y,0],[x+1.53,y,-1.08],[x-1.53,y,-1.08]);
      continue;
    }
    g.box(slate,x,landing-.49,-.81,2.69,.92,1.04);
    g.box(tile,x,landing+.045,-.71,2.39,.15,.63);
    g.box(wall,x,landing+2.81,-.67,3.06,.26,.82);
    panel(zinc,.12,-.56,.081,2.52);
    panel(zinc,2.16,-.58,2.08,.093);
    panel(porch,2.64,-.99,1.14,.069);
    // Blue enamel unit plates marked 一, 二, 三.
    panel([.075,.21,.39],3.24,-.54,.76,.64);
    for (let j=0;j<=i;j++) panel(tile,3.52+.15*(j-i/2),-.58,.48,.063);
    if (!high) continue;
    for (let j=1;j<floors;j++) {
      if ((seed+31*i+17*j)%13 < 4) condenser(g,x-bay,storey*j+.82,-.34);
    }
  }
}

/** A pale frame around dark balcony stacks on the tall riverside estates.
 * Older walk-ups have shallower bays, patched awnings and external cooling.
 * The entrance offsets affect the facade only, leaving the collision plan alone. */
export function balconies(g: Building, w: number, depth: number, floors: number, style: number,
  wall: Tint, trim: Tint, lod: number, tier: number, ground: (x: number) => number) {
  const tall = floors>=15, detail = lod===0, high = detail && tier===2;
  const height = storey*floors, cap = style%4;
  const count = tall && cap===0 ? floors-2 : floors;
  const seed = Math.round((w+depth+wall[0])*1037);
  const width = Math.min(w*(tall ? .242 : .214),5.36);
  const slab = !tall && w>=28;
  if (high) for (const side of [-1,1]) {
    g.place(side*w/2,0,0,-side*Math.PI/2,()=>{
      const columns=Math.round(depth/3.38), span=depth/columns;
      const projected=Math.floor((columns-1)/2);
      const elevation=tint(wall,.92);
      sills(g,depth,columns,floors,elevation,false,projected);
      oriel(g,(projected+.5)*span-depth*.5,span*.94,floors,elevation,1,.727);
      const utility=((projected+1)%columns+.5)*span-depth*.5;
      for (let j=1;j<Math.min(10,floors);j++) {
        if ((seed+j*31+side)%5<2) condenser(g,utility,storey*j+.49,-.16);
      }
      const x=depth*.5-(tall ? .62 : .43);
      downpipe(g,x,height);
    });
  }
  for (let side=0;side<2;side++) g.place(0,0,side ? depth/2 : -depth/2,side*Math.PI,()=>{
    if (slab) {
      walkUp(g,w,floors,style,wall,trim,side===0,detail,high,seed,ground);
      return;
    }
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
  // Recessed grilles on the rooftop service housing. The roof
  // silhouette is identical while changing distance or quality.
  if (!detail || (tall ? cap===1 || cap===3 : cap===0)) return;
  if (high) parapet(g,w+.19,depth+.16,height+.298,wall);
  const x = cap===2 ? .21*w : cap===3 ? -.146*w : 0;
  const vents = slab ? [-1,0,1] : [-1,1];
  const span = slab ? .11*w : .177*w;
  for (const s of [-1,1]) for (const u of vents) {
    const p = x+u*w*(slab ? .154 : .115), z = s*(depth*.285+.03);
    g.box(slate,p,height+1.55,z,span,1.56,.069);
    if (high) for (let k=0;k<4;k++) {
      const r = slab ? span/2 : w*.089;
      const a = p-r, b = p+r, y = height+1.03+.36*k, v=z+s*.082;
      g.quad(trim,[a,y,v],[b,y,v],[b,y+.127,v],[a,y+.127,v],.81);
    }
  }
}
