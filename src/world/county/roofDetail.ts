import { Finish, type Tint } from "../sceneryMesh";
import { slate, soot, step, tile, tint, zinc } from "./palette";
import type { House } from "./rowhouses";
import type { Building } from "./signs";

const collector: Tint = [.088,.179,.29,Finish.cloth];
const aluminium = tint(zinc,1.28);
const oxide: Tint = [.372,.237,.171,Finish.metal];

/** Horizontal storage tank and sloped evacuated tubes, in roof-local
 * coordinates. Both steel feet sit on a low concrete runner. */
function solarWater(g: Building, x: number, y: number, z: number) {
  g.disc(aluminium,[x,y+1.292,z+.472],.233,1.951,"x",12);
  for (const side of [-1,1]) {
    g.disc(slate,[x+side*.89,y+1.292,z+.472],.239,.061,"x",10);
    const u=x+side*.701;
    g.box(step,u,y+.062,z,.202,.124,1.45);
    g.box(slate,u,y+.618,z+.48,.054,1.037,.051);
    g.beam(slate,[u,y+.211,z-.619],[u,y+1.094,z+.419],.06);
  }
  g.box(zinc,x,y+.214,z-.621,1.788,.107,.124);
  for (let i=-8;i<=8;i++) {
    const u=x+i*.097;
    g.beam(collector,[u,y+.251,z-.629],[u,y+1.182,z+.363],.079,.077);
  }
  g.pipe(zinc,[[x+.957,y+1.302,z+.491],[x+1.05,y+1.302,z+.499],
    [x+1.05,y+.151,z+.498],[x+.748,y+.13,z+.49]],.042,6);
}

export function parapet(g: Building, w: number, d: number, y: number, wall: Tint) {
  for (const side of [-1,1]) {
    g.box(wall,side*w*.5,y+.272,0,.166,.562,d+.17);
    g.box(wall,0,y+.269,side*d*.5,w,.562,.168);
    g.box(zinc,side*w*.5,y+.57,0,.224,.066,d+.22);
    g.box(zinc,0,y+.57,side*d*.5,w-.216,.066,.214);
  }
}

function stairDoor(g: Building,x: number,y: number,z: number) {
  g.box(soot,x,y+.994,z,1.134,2.032,.067);
  g.box(tint(slate,1.15),x,y+.969,z-.047,1.021,1.938,.046);
  g.box(zinc,x+.37,y+.917,z-.107,.17,.058,.077);
  for (let k=0;k<5;k++) g.box(aluminium,x,y+1.418+k*.082,z-.086,.8,.044,.065);
  g.box(step,x,y+.072,z-.214,1.322,.151,.492);
}

export function shopRoof(g: Building, house: House) {
  const { height:h,front,id,wall } = house;
  if (front==="gallery" || (front==="walkup" && id%3!==0)) {
    // Gutter, folded standing seams and capped verge of the blue roofs.
    for (const end of [-1.38,9.31]) {
      g.box(slate,0,h-.041,end,12.44,.142,.167);
      for (let i=-12;i<=12;i++) {
        const x=i*.509;
        g.beam(zinc,[x,h+.021,end],[x,h+1.288,4.18],.034,.043);
      }
    }
    return;
  }
  if (front==="tile") {
    const y=h+.558;
    g.place(0,y,4.15,0,()=>parapet(g,11.875,9.695,0,wall));
    const stair=id%2 ? -2.22 : 2.22;
    stairDoor(g,stair,y,1.549+id%4*.81);
    solarWater(g,-stair,y,.844);
    if (id%3!==0) solarWater(g,-stair*1.879,y,3.016);
    for (let i=0;i<3;i++) {
      const x=(i-1)*1.43;
      g.box(slate,x,y+.281,7.993,.617,.562,.61);
      g.box(soot,x,y+.64,7.993,.528,.16,.526);
      g.box(tile,x,y+.774,7.993,.787,.118,.771);
    }
    return;
  }
  if (front==="walkup") {
    g.place(0,h+.354,4.02,0,()=>parapet(g,11.86,10.158,0,wall));
    stairDoor(g,0,h+.35,2.043);
    solarWater(g,-3.55,h+.35,1.87);
    solarWater(g,3.55,h+.35,1.87);
    return;
  }
  // Mechanical grilles interrupt the two raised glazed attic masses.
  const atrium=front==="atrium";
  const stations=atrium ? [(id%2 ? 1 : -1)*1.51] : [-3.67,3.67];
  for (const x of stations) {
    const z=atrium ? -.238 : -.349;
    for (const side of [-1,1]) {
      const u=x+side*(atrium ? 1.98 : 1.016);
      g.box(soot,u,h+.884,z,1.59,.791,.123);
      for (let i=0;i<5;i++) g.box(aluminium,u,h+.552+i*.163,z-.076,1.603,.063,.116);
    }
  }
  for (const side of [-1,1]) {
    const x=side*4.9;
    g.box(step,x,h+.413,7.695,.791,.298,.781);
    g.disc(oxide,[x,h+.826,7.695],.14,.655,"y",8);
    g.disc(slate,[x,h+1.147,7.695],.196,.086,"y",8);
  }
}
