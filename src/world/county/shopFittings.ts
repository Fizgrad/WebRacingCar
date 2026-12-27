import { Finish, type Tint } from "../sceneryMesh";
import { amber, cream, jade, pane, red, shadow, slate, soot, step, tile, tint, zinc } from "./palette";
import type { Building } from "./signs";

const brass: Tint = [.741,.555,.316,Finish.metal];
const stainless = tint(zinc,1.24);
const post: Tint = [.187,.186,.173,Finish.metal];
const fabric: Tint[] = [[.156,.302,.418],[.522,.217,.135],[.148,.354,.314],[.731,.548,.294]];
const dining = new Set([7,12,26,29,30]);

/** The recessed doors have an open transom above them. Shop fronts face -Z.
 * Keep the handles and cabinets inside the projecting granite doorstep. */
export function glazedEntry(g: Building, x: number, base: number, z: number, width: number, sign: number) {
  const r=width*.5, frame=sign%3===1 ? brass : stainless;
  g.box(shadow,x,base+1.149,z+.067,width+.14,2.325,.135);
  g.bays(tint(pane,.83),[x-r,base,z-.043],[x+r,base,z-.043],2.23,1,1,"display");
  g.box(post,x,base+.012,z-.142,width+.18,.048,.31);
  g.box(frame,x,base+.051,z-.204,width+.094,.038,.142);
  g.box(post,x,base+2.271,z-.085,width+.218,.139,.221);
  g.box(frame,x,base+2.201,z-.116,width,.057,.141);
  for (const side of [-1,1]) {
    const jamb=x+side*r, latch=x+side*.136;
    g.box(post,jamb,base+1.132,z-.119,.112,2.296,.228);
    g.box(frame,jamb,base+1.14,z-.235,.067,2.221,.024);
    g.box(frame,x+side*.024,base+1.132,z-.084,.037,2.138,.078);
    g.box(post,x+side*r*.5,base+.155,z-.078,r-.043,.182,.078);
    // Paired bent tubular handles with round escutcheons.
    g.pipe(frame,[[latch,base+.805,z-.046],[latch,base+.805,z-.137],
      [latch,base+.839,z-.173],[latch,base+1.425,z-.173],
      [latch,base+1.463,z-.137],[latch,base+1.463,z-.046]],.027,7);
    for (const y of [.805,1.463]) g.disc(post,[latch,base+y,z-.075],.052,.057,"z",6);
    for (let i=0;i<2;i++) g.box(frame,jamb-side*.07,base+.37+i*1.39,z-.113,.122,.164,.053);
    const trim=sign%3===0 ? brass : red;
    g.box(trim,x+side*r*.5,base+1.183,z-.099,r-.069,.076,.018);
    g.box(cream,x+side*r*.5,base+1.135,z-.099,r-.069,.013,.018);
  }
  // A small hand-written notice hangs off-centre on several doors.
  if(sign%3) {
    const u=x-.255;
    g.box(cream,u,base+1.718,z-.086,.318,.379,.019);
    g.box(red,u,base+1.847,z-.104,.276,.053,.011);
    for (let j=0;j<3;j++) g.box(slate,u,base+1.772-.069*j,z-.105,.22-j*.025,.017,.009);
  }
}

function lantern(g: Building,x: number,z: number,y: number) {
  g.box(soot,x,y+.41,z,.032,.314,.032);
  g.turn(red,[x,y,z],[[-.279,.104],[-.224,.216],[-.12,.271],[.12,.271],[.224,.216],[.279,.104]],"y",12);
  for (const s of [-1,1]) g.disc(brass,[x,y+s*.276,z],.135,.071,"y",8);
  for (let i=0;i<10;i++) {
    const a=i*Math.PI/5;
    g.box(tint(red,.65),x+.265*Math.sin(a),y,z+.265*Math.cos(a),.016,.271,.016);
  }
  g.disc(amber,[x,y-.321,z],.054,.067,"y",7);
  g.box(red,x,y-.424,z,.044,.17,.052);
}

/** A fabric cover stretched across hinged steel stays. The outer valance
 * is cut in half-round scallops. The awning clears the glazed doorway. */
function canopy(g: Building,x: number,w: number,sign: number) {
  const count=Math.round(w/.38), color=fabric[sign%4];
  const edge=-1.55, y=2.789;
  for (let i=0;i<count;i++) {
    const a=x+(i/count-.5)*w,b=a+w/count;
    const c=sign%3===0 && i%2===0 ? tint(cream,.89) : color;
    g.quad(c,[a,3.162,-.277],[b,3.162,-.277],[b,y,edge],[a,y,edge]);
    for (let j=0;j<4;j++) {
      const u=a+(b-a)*j*.25,v=u+(b-a)*.25;
      const hem=(k: number) => y-.116-.089*Math.sin(Math.PI*k*.25);
      g.quad(c,[u,y,edge],[v,y,edge],[v,hem(j+1),edge],[u,hem(j),edge],.84);
      g.quad(cream,[u,hem(j),edge],[v,hem(j+1),edge],[v,hem(j+1)-.03,edge],[u,hem(j)-.03,edge],.78);
    }
  }
  g.box(post,x,y-.047,edge+.073,w,.081,.085);
  g.disc(zinc,[x,3.157,-.374],.064,w+.08,"x",7);
  for (const side of [-1,1]) {
    const u=x+side*(w*.5-.139);
    g.box(slate,u,2.516,-.394,.113,.694,.106);
    g.beam(zinc,[u,2.237,-.427],[u,y-.068,edge+.095],.052);
    g.beam(post,[u,3.093,-.362],[u,y-.066,edge+.093],.056);
    g.disc(soot,[u,2.237,-.434],.055,.132,"x",7);
  }
}

// Three bays of glazing continue along the side street. Keep the drip
// edge inside the gap between the neighbouring shop's and our own wall.
export function returnShade(g: Building,w: number,sign: number) {
  const r=w*.5, color=fabric[sign%4];
  g.box(slate,0,.202,-.047,w,.403,.119);
  g.box(zinc,0,.418,-.079,w,.042,.159);
  g.box(post,0,2.531,-.052,w,.048,.092);
  for (let j=0;j<=3;j++) {
    const x=w*(j/3-.5);
    g.box(post,x,1.753,-.05,.078,2.728,.164);
    g.box(stainless,x,1.753,-.138,.036,2.729,.025);
    g.beam(zinc,[x,2.564,-.105],[x,2.896,-.596],.045);
  }
  g.quad(color,[-r,3.138,-.117],[r,3.138,-.117],[r,2.928,-.656],[-r,2.928,-.656]);
  g.box(color,0,2.849,-.649,w,.158,.037);
  g.box(cream,0,2.799,-.669,w,.025,.012);
}

export function shopFittings(g: Building,x: number,width: number,sign: number,lane: boolean,closed: boolean) {
  const top=lane ? 4.128 : 4.411, bottom=lane ? 3.174 : 3.296;
  const depth=lane ? -.379 : -.519;
  // Folded aluminium lightbox returns and a lip over the rain channel.
  for (const y of [top,bottom]) g.box(zinc,x,y,depth+.043,width,.041,.185);
  for (const side of [-1,1]) {
    const u=x+side*(width*.5-.031);
    g.box(post,u,(top+bottom)/2,depth+.058,.071,top-bottom,.214);
  }
  if (closed) {
    const z=lane ? -.231 : -.347;
    for (const side of [-1,1]) {
      const u=x+side*(width*.5-(lane ? .056 : .278));
      g.box(slate,u,1.66,z,.128,2.914,.124);
      g.box(stainless,u,1.66,z-.066,.068,2.89,.017);
    }
    g.box(post,x,.51,z-.077,.185,.272,.103);
    g.box(brass,x,.478,z-.149,.113,.113,.051);
    return;
  }
  const base=lane ? .166 : .26;
  const z=lane ? -.27 : -.303;
  glazedEntry(g,x,base,z,1.625,sign);
  const paint=[jade,slate,red,tint(step,1.07)][sign%4];
  for (const s of [-1,1]) {
    const w=(width-1.795)*.5-(lane ? .025 : .288);
    const u=x+s*(.897+w*.5);
    g.box(paint,u,base+.24,z-.083,w,.472,.16);
    g.box(tint(paint,.55),u,base+.067,z-.166,w,.126,.058);
    g.box(tile,u,base+.482,z-.133,w+.012,.079,.16);
  }
  if (!lane && (sign%4!==0 || dining.has(sign))) canopy(g,x,width-.17,sign);
  if(dining.has(sign)) {
    for (const s of [-1,1]) lantern(g,x+s*(width*.5-.53),-1.016,2.406);
  }
}
