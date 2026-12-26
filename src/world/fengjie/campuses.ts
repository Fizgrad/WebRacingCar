import { Building } from "../county/signs";
import { amber, cream, jade, pane, red, slate, step, tile, zinc } from "../county/palette";
import type { Tint } from "../sceneryMesh";

const clay: Tint = [.64,.298,.192];
const porcelain: Tint = [.921,.899,.818];
const blue: Tint = [.236,.396,.51];
const stone: Tint = [.367,.326,.302];

// Both Shaoling Road schools sit on terraces. The entrance datum is the
// centre of the pavement. Carry the plinth below the downhill end of the block.
function terrace(g: Building, near: boolean) {
  g.box(stone,0,-2.17,8.35,41.8,5.26,16.7);
  g.box(step,0,-.87,-.38,12,2.42,.86);
  for (const s of [-1,1]) {
    g.box(cream,s*13.1,.72,.56,15.6,.92,.83);
    g.box(step,s*13.1,1.21,.56,15.61,.12,.94);
    for (let i=0;i<4;i++) {
      const x = s*(5.42+5.02*i);
      g.box(stone,x,1.61,.53,.47,2.21,.74);
      g.box(tile,x,2.76,.53,.57,.14,.79);
    }
    g.box(slate,s*13,2.48,.48,15.2,.085,.085);
    if (near) for (let i=0;i<42;i++) {
      const x = s*(5.54+i*.36);
      g.quad(slate,[x,1.23,.48],[x+.057,1.23,.48],[x+.057,2.49,.48],[x,2.49,.48]);
    }
  }
  // Accordion gate. The cross braces are narrow ribbons, all in one draw.
  g.box(slate,0,.58,.39,10.82,.22,.29);
  g.box(zinc,0,1.85,.39,10.82,.11,.18);
  if (!near) return;
  for (let i=0;i<3;i++) g.box(step,0,.25-.15*i,-.93-.35*i,10.24,.17,.37);
  for (let i=0;i<15;i++) {
    const x = (i-7)*.7;
    g.box(zinc,x,1.19,.39,.074,1.53,.11);
    for (const s of [-1,1]) {
      const z = .39+.04*s;
      g.quad(zinc,[x-.31*s,.65,z],[x-.4*s,.65,z],[x+.31*s,1.79,z],[x+.4*s,1.79,z]);
    }
  }
}

// Recessed classrooms behind a continuous gallery. The floor bands survive
// the distance switch, but small mullions and window panes drop out.
function gallery(g: Building, near: boolean, accent: Tint, floors: number) {
  const top = .5+3.45*floors;
  g.box(porcelain,0,top*.5,12.45,40,top,8.5);
  g.box(tile,0,top+.17,11.51,40.7,.44,10.82);
  for (let i=0;i<floors;i++) {
    const y = .5+3.45*i;
    g.box(pane,0,y+1.87,8.14,39.5,2.08,.14);
    g.box(accent,0,y,7.23,40,.26,2.22);
    g.box(porcelain,0,y+.52,6.31,40,.84,.22);
    if (!near) continue;
    g.box(zinc,0,y+1.07,6.31,40,.073,.078);
    for (let j=-9;j<=9;j++) g.box(tile,j*2,y+1.87,8.01,.086,2.09,.14);
  }
  for (let i=-5;i<=5;i++) g.box(tile,i*3.94,top*.5,7.29,.38,top,1.99);
  if (near) {
    for (const s of [-1,1]) {
      g.bays(porcelain,[s*20.04,.5,8.5],[s*20.04,.5,16.3],top-.5,3,floors);
      g.bays(porcelain,[s*19.7,.5,16.74],[0,.5,16.74],top-.5,6,floors);
    }
  }
  return top;
}

/** A compact street-side interpretation of the primary school. The court
 * and long teaching block run parallel to the diagonal stretch of road. */
export function primarySchool(near: boolean) {
  const g = new Building();
  const solid = new Building();
  solid.box(stone,0,-1.23,8.35,41.8,8.32,16.7);
  solid.box(tile,0,9.27,11.46,40,17.63,10.55);
  terrace(g,near);
  const top = gallery(g,near,clay,5);
  for (const s of [-1,1]) {
    const x = s*15.88;
    g.box(clay,x,top*.5,6.45,4.26,top,3.77);
    solid.box(tile,x,top*.5,5.37,4.26,top,1.6);
    g.box(porcelain,x,top+.43,6.41,4.57,1.06,4.05);
    g.box(jade,x,top+.98,6.41,4.94,.19,4.31);
    g.box(pane,x,top*.48,4.52,2.68,top-.66,.19);
    g.box(clay,6.33*s,2.03,.83,1.23,6.12,2.06);
    g.box(cream,6.33*s,5.12,.84,1.62,.62,2.28);
    g.box(jade,6.33*s,5.5,.84,1.82,.19,2.48);
    if (near) {
      g.box(tile,x,top*.48,4.38,.16,top-.66,.19);
      for (let i=0;i<5;i++) g.box(cream,x,1.14+3.45*i,4.37,2.83,.67,.21);
      g.box(amber,6.33*s,3.75,-.24,.28,1.47,.14);
      // Painted backboards visible above the rail from the road.
      g.box(jade,11.31*s,2.31,3.14,.13,3.84,.15);
      g.box(tile,11.31*s,3.85,2.95,1.82,1.12,.14);
      g.box(jade,11.31*s,3.68,2.86,.72,.52,.053);
      g.box(tile,11.31*s,3.68,2.82,.61,.41,.053);
      g.box(red,11.31*s,3.42,2.58,.48,.068,.46);
    }
  }
  g.box(porcelain,0,4.4,.58,13.98,1.43,2.26);
  g.box(jade,0,5.19,.54,14.16,.22,2.54);
  if (near) g.tablet("primary",0,4.4,-.594,11.21,1.33);
  solid.box(tile,0,4.42,.59,14,1.68,2.27);
  return { model:g, collision:solid.collisionData() };
}

/** Experimental junior school. A lower entrance and porter’s booth in
 * front of a larger block, with projecting stair towers around the court. */
export function experimentalSchool(near: boolean) {
  const g = new Building();
  const solid = new Building();
  solid.box(stone,0,-1.23,8.35,41.8,8.32,16.7);
  solid.box(tile,0,11.02,11.46,40,21.1,10.55);
  terrace(g,near);
  const top = gallery(g,near,blue,6);
  for (const s of [-1,1]) {
    const x = s*17;
    g.box(tile,x,top*.5+1,6.09,6.15,top+1.5,4.46);
    solid.box(tile,x,top*.5+1,4.95,6.15,top+1.5,2.46);
    g.box(blue,x,top+.52,5.99,6.63,.44,4.71);
    g.box(step,x,top+1.91,6.08,6.48,.4,4.71);
    g.box(pane,x,top*.5,3.79,4.43,top-.18,.18);
    for (let i=0;i<6;i++) g.box(blue,x,.92+3.45*i,3.67,4.58,.89,.19);
    if (near) for (let i=-1;i<=1;i++) g.box(zinc,x+1.15*i,top*.5,3.52,.086,top,.13);
    g.box(stone,6.11*s,2.37,.37,1.01,6.44,1.48);
    g.box(tile,6.11*s,4.02,.36,1.26,.35,1.69);
  }
  g.box(tile,-10.11,1.93,1.88,6.54,3.14,3.67);
  g.box(pane,-10.11,2.25,-.047,6.29,1.39,.19);
  g.box(blue,-10.11,3.57,1.78,7.17,.38,4.31);
  g.box(blue,0,5.22,.39,15.13,1.97,2.22);
  g.box(tile,0,6.3,.39,15.75,.29,2.66);
  g.box(slate,0,4.17,.31,15.59,.16,2.72);
  solid.box(tile,0,5.23,.4,15.65,2.31,2.63);
  solid.box(tile,-10.11,1.92,1.88,6.54,3.14,3.67);
  if (near) {
    g.tablet("experimental",0,5.23,-.757,12.09,1.61);
    for (let i=-2;i<=2;i++) g.box(zinc,-10.11+1.19*i,2.22,-.19,.086,1.46,.12);
    for (let i=-3;i<=3;i++) g.box(amber,i*2.04,4.05,-.79,1.07,.11,.17);
  }
  return { model:g, collision:solid.collisionData() };
}
