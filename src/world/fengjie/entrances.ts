import { Building } from "../county/signs";
import { cream, pane, slate, soot, step, tile, zinc } from "../county/palette";
import { Finish, type Tint } from "../sceneryMesh";

const ivory: Tint = [.864,.842,.793,Finish.enamel];
const burgundy: Tint = [.485,.191,.165];
const blue: Tint = [.084,.141,.293,Finish.enamel];
const glass: Tint = [.218,.361,.406,Finish.cloth];

// Both entrances fit their reserved 19 m radius, including the corners
// of the rear wall. Only the main solids take part in vehicle collisions.
function steps(g: Building, width: number) {
  for (let i=0;i<4;i++) g.box(i===3 ? tile : step,0,.41-.15*i,-.94-.43*i,width+i*.3,.19,.5);
}

/** South-bank teaching block. A tiled gate with a deep lintel and a
 * folding metal grille opens below the exterior classroom galleries. */
export function school(near: boolean) {
  const g = new Building();
  g.box(ivory,0,8.56,5.42,26,19.52,9);
  g.box(slate,0,1.13,5.41,26.15,4.39,9.14);
  for (const side of [-1,1]) {
    g.box(ivory,8.95*side,2.17,.05,8.1,5.36,1.8);
    g.box(slate,4.78*side,1.71,-.56,.88,5.8,2.98);
  }
  g.box(burgundy,0,4.79,-.82,10.81,1.35,3.57);
  g.box(tile,0,18.43,4.86,26.62,.36,11.08);
  g.box(burgundy,-10.87,11.58,-.04,3.95,16.46,2.18);
  const collision = g.collisionData();
  for (let i=0;i<4;i++) {
    const h = 5.04+i*3.31;
    g.box(pane,2.15,h+1.53,.88,21.12,2.41,.24);
    g.box(ivory,2.15,h+.42,-.42,21.71,1.04,.31);
    g.box(burgundy,2.15,h-.06,.32,21.73,.22,1.98);
    if (!near) continue;
    g.box(zinc,2.15,h+1.07,-.42,21.68,.072,.073);
    for (let k=0;k<=6;k++) g.box(tile,-8.43+3.525*k,h+1.69,.19,.28,3.24,1.4);
    for (let k=0;k<12;k++) g.box(zinc,-7.59+1.76*k,h+1.95,.73,.068,1.48,.12);
    g.panel("window",glass,-10.86,h+1.63,-1.15,2.18,2.32);
  }
  if (near) {
    steps(g,8.57);
    g.box(soot,0,2.22,.86,9.45,4.16,.27);
    g.box(step,0,.02,.12,8.77,.97,1.77);
    g.sign(36,0,4.81,-2.62,9.05,1.27);
    for (const side of [-1,1]) {
      const s = 13.02*side;
      g.bays(ivory,[s,3.86,5.43-4.3*side],[s,3.86,5.43+4.3*side],14.14,3,4);
      g.panel("barred",glass,8.92*side,2.52,-.87,6.93,2.26);
      for (let i=0;i<9;i++) g.box(zinc,side*(2.29+i*.237),1.97,-.93,.064,2.92,.084);
      for (let i=0;i<5;i++) g.box(zinc,3.23*side,.59+.7*i,-.97,2.05,.058,.09);
    }
    g.bays(ivory,[-12.7,3.47,9.94],[12.7,3.47,9.94],14.62,8,4);
  }
  return { model:g, collision };
}

/** A compact interpretation of the coach station's tourism centre.
 * Deep blue fascia, glazed entry, a red information pier and small shops. */
export function coachStation(near: boolean) {
  const g = new Building();
  g.box(tile,0,3.43,5.21,27.2,9.33,10.4);
  g.box(slate,0,1.61,5.09,27.38,5.54,10.53);
  g.box(blue,0,6.34,-.37,27.49,2.65,1.09);
  g.box(zinc,0,4.76,-1.51,27.76,.36,3.78);
  g.box(ivory,0,8.13,5.09,27.62,.4,10.93);
  for (const side of [-1,1]) {
    g.box(tile,side*5.86,1.88,-1.43,.62,5.47,3.11);
    g.box(zinc,side*12.7,1.99,-2.74,.32,5.29,.39);
  }
  const collision = g.collisionData();
  g.box(glass,0,2.28,-.23,11.11,4.11,.19);
  if (near) {
    steps(g,10.71);
    g.box(step,0,.017,-.49,10.93,.96,.8);
    g.sign(33,0,6.36,-.933,16.52,2.28,true);
    g.box(burgundy,5.39,2.29,-.42,.61,4.38,.25);
    g.box(blue,0,3.81,-.46,10.73,1.21,.17);
    g.sign(52,0,3.81,-.56,8.88,1.17);
    for (let i=-3;i<=3;i++) g.box(zinc,i*1.55,1.83,-.36,.092,2.74,.063);
    g.box(cream,0,1.68,-.373,10.19,.083,.08);
    for (const side of [-1,1]) {
      g.bays(tile,[13.7*side,3.9,5.15-4.9*side],[13.7*side,3.9,5.15+4.9*side],3.8,4,1);
      for (let i=0;i<2;i++) {
        const x = side*(7.83+i*3.58);
        g.panel(i ? "shutter" : "window",i ? zinc : pane,x,1.69,-.194,3.39,3.34);
        g.sign(side<0 ? (i ? 30 : 18) : (i ? 2 : 10),x,3.94,-.24,3.53,.91);
      }
    }
  }
  return { model:g, collision };
}
