import { Building } from "../county/signs";
import { amber, cream, pane, red, slate, step, tile, tint, zinc } from "../county/palette";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";

const pearl: Tint = [.871,.861,.826,Finish.enamel];
const bronze: Tint = [.74,.485,.209,Finish.metal];
const cobalt: Tint = [.163,.293,.417,Finish.enamel];
const ruby: Tint = [.638,.077,.133,Finish.enamel];

/** Local +X is on the viewer's left. These are street elevations, with the
 * foundations extended below the pavement to meet sloping side streets. */
function windows(g: Building, near: boolean, color: Tint, a: Vertex, b: Vertex, height: number,
  columns: number, floors: number, glazed = false) {
  if (near) g.bays(color,a,b,height,columns,floors,glazed ? "curtain" : false);
  else {
    g.quad(glazed ? cobalt : tint(color,.79),a,b,[b[0],b[1]+height,b[2]],[a[0],a[1]+height,a[2]]);
  }
}

/** The rounded tiled wing faces Renhe Street. The shorter bays descend
 * in two-storey steps from the central guest rooms to the shopping arcade. */
export function fengjieHotel(near: boolean) {
  const g = new Building(), solid = new Building();
  const rows = [
    // x, depth of facade, guest floors, bays up to the next corner
    [16.58,0,10,0],[10.1,0,10,1],[8.02,.58,10,1],[6.46,2.14,10,1],
    [5.94,4.4,9,5],[-5.84,4.4,7,1],[-8.69,3.6,5,1],[-11.48,2.58,3,1],
    [-14.56,1.59,3,1],[-16.6,2.11,3,0],
  ];
  const base = 7.54, height = (n: number) => base+2.82*n;
  for (let i=1; i<rows.length; i++) {
    const [x,z,n,bays] = rows[i-1], [end,d,next] = rows[i];
    const roof = height(n), width = x-end;
    const left = (y: number, dz=0): Vertex => [x,y,z+dz];
    const right = (y: number, dz=0): Vertex => [end,y,d+dz];
    const band = (color: Tint, a: number, b: number, dz=0) =>
      g.quad(color,left(a,dz),right(a,dz),right(b,dz),left(b,dz));
    solid.box(step,x-width/2,(roof-5)/2,(15+Math.min(z,d))/2,width,roof+5,15-Math.min(z,d));
    g.quad(step,left(roof),right(roof),[end,roof,15],[x,roof,15]);
    g.quad(step,[x,-5,15],[end,-5,15],[end,0,15],[x,0,15]);
    windows(g,near,pearl,[x,0,15],[end,0,15],roof,bays || 2,n+2);
    if (n>next) {
      g.quad(pearl,right(height(next)),right(roof),[end,roof,15],[end,height(next),15]);
    }
    band(step,-5,.46);
    band(i===5 ? pane : cobalt,.46,base);
    band(pearl,base-.65,base,-.1);
    if (bays) windows(g,near,pearl,left(base),right(base),roof-base,bays,n,true);
    else band(pearl,base,roof);
    band(cream,roof,roof+.33);
    band(amber,roof-.19,roof,-.09);
    if (!near) continue;
    g.beam(pearl,left(roof+.35),right(roof+.35),.29,.49);
    for (let j=0; j<Math.max(1,bays); j++) {
      const u = j/Math.max(1,bays), a = x-u*width, b = z+(d-z)*u;
      g.box(pearl,a,(base+roof)/2,b-.084,.31,roof-base,.27);
      g.box(amber,a,(base+roof)/2,b-.236,.064,roof-base,.055);
      g.box(i===5 ? bronze : pearl,a,3.62,b-.07,.18,6.57,.18);
    }
    if (i<5) g.beam(cream,left(base-.03),right(base-.03),.31,.52);
  }
  for (const [x,z,n] of [rows[0],rows[rows.length-1]]) {
    g.quad(step,[x,-5,z],[x,0,z],[x,0,15],[x,-5,15]);
    windows(g,near,tile,[x,0,z],[x,0,15],height(n),5,n+2);
  }
  // The arrival canopy projects in a shallow arc. Its columns sit within
  // the entrance plinth, which doubles as a simple, solid collision shape.
  solid.box(step,0,2.63,2,10.6,9.26,5);
  for (const x of [-3.56,3.56]) {
    g.turn(pearl,[x,0,.15],[[0,.62],[.66,.62],[.9,.43],[6.21,.43],[6.53,.6],[6.8,.6]],"y",12);
    if (near) for (const h of [1,2.42,3.84,5.26,6.18]) g.disc(bronze,[x,h,.15],.445,.076,"y",10);
  }
  const point = (i: number,y: number): Vertex => {
    const x = (i-6)*.88;
    return [x,y,-1.22+.06*x*x];
  };
  for (let i=0; i<12; i++) {
    for (const [a,b,color] of [[6.66,6.96,cream],[6.96,7.91,amber],[7.91,8.16,pearl]] as const) {
      g.quad(color,point(i,a),point(i+1,a),point(i+1,b),point(i,b));
    }
    for (const h of [6.66,8.16]) {
      const a=point(i,h), b=point(i+1,h);
      g.quad(h<7 ? slate : step,a,b,[b[0],h,4.4],[a[0],h,4.4]);
      if (near && h<7) g.beam(bronze,a,[a[0],h,4.4],.094);
    }
    if (near) g.beam(bronze,point(i,6.96),point(i,7.91),.072);
  }
  for (const x of [-5.28,5.28]) g.box(cream,x,7.41,2.42,.09,1.5,3.95);
  if (near) {
    for (const x of [-2.12,2.12]) {
      g.turn(red,[x,5.72,.54],[[-.49,.18],[-.32,.52],[0,.619],[.32,.52],[.49,.18]],"y",12);
      g.disc(bronze,[x,6.36,.54],.032,.49,"y",6);
      g.disc(amber,[x,5.21,.54],.205,.12,"y",8);
      g.disc(bronze,[x,5.03,.54],.062,.3,"y",6);
    }
    g.tablet("hotel",13.26,24.86,-.09,3.07,14.19);
    // The open ring above the vertical inscription.
    const arc = (i: number,r: number): Vertex =>
      [13.26+r*Math.cos(.27+i*.32),33.28+r*Math.sin(.27+i*.32),-.106];
    for (let i=0; i<18; i++) g.quad(amber,arc(i,.87),arc(i,1.29),arc(i+1,1.29),arc(i+1,.87));
    const top = height(9)+1.07;
    g.box(slate,0,top,4.75,11.54,1.41,.22);
    g.tablet("roofHotel",0,top,4.6,11.5,1.38);
    for (let j=0; j<4; j++) g.box(step,0,.076+.14*j,3.06+.16*j,6-.22*j,.17,2.68-.32*j);
    for (const side of [-1,1]) {
      g.box(cream,2.58*side,2.72,4.08,.32,4.5,.68);
      g.panel("window",cobalt,1.17*side,2.24,4.09,2.22,3.36);
      g.box(bronze,.19*side,2.07,3.99,.054,.81,.12);
    }
    g.box(cream,0,5.04,4.09,5.51,.29,.65);
    g.tablet("hotelEntry",0,4.39,4.015,4.72,.92);
    for (let i=0; i<3; i++) g.panel("window",pane,11.3+i*2.09,2.3,-.085,1.95,3.8);
    g.box(red,13.39,4.69,-.13,6.14,.73,.32);
    g.box(pearl,13.39,2.24,-.12,.17,4.39,.28);
  }
  return { model: g, collision: solid.collisionData() };
}

/** Shangmao Dasha at the Renhe footbridge. Keep the podium's rounded
 * corner in both detail levels. The old shop fronts are an interpretation. */
export function yangyang(near: boolean) {
  const g = new Building(), solid = new Building();
  const segments = 12, radius = 26;
  const edge = (i: number, y: number, overhang=0): Vertex => {
    const t = .68*(1-2*i/segments);
    return [(radius+overhang)*Math.sin(t),y,radius-(radius+overhang)*Math.cos(t)];
  };
  const [w,,z] = edge(0,0);
  const roof = 15.7;
  for (let i=0; i<segments; i++) {
    const a = (h: number,d=0) => edge(i,h,d);
    const b = (h: number,d=0) => edge(i+1,h,d);
    const strip = (color: Tint, low: number, high: number, d=0) =>
      g.quad(color,a(low,d),b(low,d),b(high,d),a(high,d));
    const [left,,front] = a(0), [right,,end] = b(0);
    const depth = 15-Math.min(front,end);
    solid.box(step,(left+right)/2,(roof-6)/2,15-depth/2,left-right,roof+6,depth);
    strip(step,-6,.24);
    strip(pane,.24,3.92);
    strip(ruby,3.92,6.14);
    windows(g,near,cream,a(6.14),b(6.14),8.98,1,2,true);
    strip(cream,15.12,roof);
    g.quad(slate,a(roof),b(roof),[right,roof,15],[left,roof,15]);
    for (const [level,extent,h,color] of [[3.92,1.06,.29,bronze],[10.41,.26,.42,cream],[15.52,.47,.31,ruby]] as const) {
      strip(color,level-h,level,extent);
      for (const y of [level-h,level]) g.quad(color,a(y),b(y),b(y,extent),a(y,extent));
      if (near) strip(amber,level-.083,level,extent+.025);
    }
    if (!near) continue;
    const middle = edge(i+.5,.25);
    const yaw = Math.atan2(end-front,left-right);
    g.place(middle[0],0,middle[2],yaw,()=>{
      g.panel("window",cobalt,0,1.96,-.04,2.64,3.32);
      g.box(zinc,0,1.96,-.078,.081,3.32,.13);
      g.box(bronze,0,3.04,-.109,2.74,.091,.12);
      if (i<4 || i>7) {
        g.box(i%2 ? cream : ruby,0,1.36,-.109,1.15,1.67,.067);
        g.disc(i%2 ? red : amber,[0,1.52,-.172],.412,.06,"z",8);
        g.box(i%2 ? red : cream,0,.769,-.16,.83,.095,.06);
      } else {
        for (const side of [-1,1]) {
          g.box(bronze,side*.18,1.65,-.164,.052,1.13,.13);
          g.box(zinc,side*1.32,1.69,-.079,.084,2.68,.13);
        }
        g.box(bronze,0,.42,-.103,2.72,.16,.18);
        g.box(amber,0,3.61,-.54,1.77,.06,.22);
      }
    });
    g.beam(cream,a(.07,.1),a(3.73,.1),.23,.34);
    g.beam(tile,a(6.14,.08),a(15.52,.08),.182,.26);
  }
  // A level apron between the curved shopfront and the footbridge.
  g.box(slate,0,-1.15,-.46,15.28,2.34,4.07);
  for (let i=0;i<3;i++) {
    g.box(step,0,.045+i*.094,-.38,14.85, .15,4.28-.76*i);
  }
  // The red fascia wraps both elevations of the commercial corner.
  for (const side of [-1,1]) {
    const x = side*w;
    g.quad(step,[x,-6,z],[x,-6,15],[x,0,15],[x,0,z]);
    windows(g,near,cream,[x,0,z],[x,0,15],roof,4,3,true);
    g.box(ruby,x,5.03,(z+15)/2,.23,2.22,15-z);
    if (near) g.place(x+side*.15,5.03,(z+15)/2,-side*Math.PI/2,()=>{
      g.tablet("yangyang",0,0,0,8.2,1.86);
    });
  }
  g.quad(step,[w,-6,15],[-w,-6,15],[-w,roof,15],[w,roof,15]);
  g.box(ruby,0,5.56,-.4,14.74,3.19,1.26);
  g.box(bronze,0,7.22,-.47,14.9,.17,1.27);
  if (near) g.tablet("yangyang",0,5.56,-1.073,13.86,2.89);
  // A stepped roof and tiled vertical bays above the retail levels.
  const top = 38.38;
  const tower = (x: number,d: number,w: number,h: number,bays: number) => {
    const y=(roof+h)/2;
    g.box(cream,x,y,(d+14.75)/2,w,h-roof,14.75-d);
    solid.box(step,x,y,(d+14.75)/2,w,h-roof,14.75-d);
    g.box(tile,x,h-.058,(d+14.75)/2,w+.32,.38,15.07-d);
    for (const z of [d-.052,14.802]) {
      windows(g,near,tile,[x-w/2,roof,z],[x+w/2,roof,z],h-roof-.35,bays,Math.round((h-roof)/3.24));
    }
    for (const side of [-1,1]) {
      const u=x+side*(w/2+.05);
      windows(g,near,cream,[u,roof,d],[u,roof,14.75],h-roof-.35,4,Math.round((h-roof)/3.24));
      g.box(bronze,x+side*(w/2-.17),y,d-.08,.21,h-roof,.24);
    }
  };
  tower(0,4.33,13.4,top,5);
  for (const s of [-1,1]) tower(s*10.54,6.38,7.63,top-3.24,3);
  return { model: g, collision: solid.collisionData() };
}
