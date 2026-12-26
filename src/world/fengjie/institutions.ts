import { Building } from "../county/signs";
import { amber, jade, pane, soot, step, tile, tint, zinc } from "../county/palette";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";

const limestone: Tint = [.88, .84, .765, Finish.enamel];
const glass: Tint = [.204, .484, .57, Finish.cloth];

/** Kuizhou Museum at Baotaping. The two peaks and paired hexagonal
 * openings frame the recessed, rectangular entrance in the valley. */
export function museum(near: boolean) {
  const g = new Building();
  g.box(limestone, 0, 4.4, 8, 6.4, 8, 12);
  g.box(step, 0, -.62, 6.55, 36.6, 2.35, 15.1);
  g.box(limestone, 0, 10.17, 7, 7.4, 3.54, 14);
  g.box(limestone, 0, 8.12, 1, 6.4, .56, 2);
  g.box(soot, 0, 4.08, 1.93, 6.38, 7.58, .2);
  for (const side of [-1, 1]) {
    g.box(limestone, side*10.6, 4.36, 7, 14.8, 8.08, 14);
    const base = side*15.8;
    if (near) g.box(step, base, -.71, -5.65, 2.9, 2.44, 3.05);
    // A narrow cleft separates the two limestone ridges.
    const ridge = side*6.84;
    for (const z of [0, 14]) {
      g.quad(limestone, [side*3.7,8.4,z], [side*18,8.4,z],
        [ridge,13.72,z], [side*3.7,11.94,z]);
    }
    for (const [x, y] of [[side*18,8.4],[side*3.7,11.94]]) {
      g.quad(step, [x,y,0], [x,y,14], [ridge,13.72,14], [ridge,13.72,0]);
    }
  }
  const collision = g.collisionData();
  if (!near) return { model: g, collision };

  g.box(step, 0, .33, -.98, 8, .33, .92);
  g.box(step, 0, .09, -1.44, 8.44, .42, .76);
  // Recessed stone reveals and double doors underneath a glazed transom.
  for (let i=0; i<4; i++) {
    const x=3.14-i*.246, y=7.84-i*.278, z=.15+i*.386;
    g.box(step, 0, y, z, x*2+.16, .32, .38);
    g.box(limestone, 0, y, z-.18, x*2+.16, .24, .09);
    for (const side of [-1,1]) g.box(limestone, x*side, y/2, z, .216, y, .4);
  }
  g.box(pane, 0, 2.02, 1.77, 3.4, 2.97, .15);
  for (const x of [-1.69,0,1.69]) g.box(zinc, x, 2.02, 1.65, .094, 2.97, .08);
  g.box(limestone, 0, 5.06, 1.73, 3.24, 3, .21);
  g.box(amber, 0, 3.57, 1.59, 3.32, .068, .042);
  g.tablet("museum", 0, 9.23, -.065, 12.5, 1.76);
  for (const side of [-1,1]) {
    g.disc(soot, [side*7.62,10.33,-.03], .82, .12, "z", 6);
    g.disc(glass, [side*7.62,10.3,-.117], .605, .093, "z", 6);
    g.box(step, side*11, 2.09, -.04, 6.97, 3.34, .14);
    for (const x of [4.92, 8.26, 10.1, 11.74, 13.58]) {
      g.panel("window", glass, side*x, 5.38, -.069, 1.28, 1.62);
    }
    for (let i=0; i<5; i++) g.panel("window",pane,side*(8.6+i*1.2),1.96,-.134,1.09,2.56);
    for (const y of [1.48,3.46]) g.panel("window",pane,side*4.92,y,-.069,1.16,1.19);

    // The dark, forked sculptures stand on individual plinths.
    const x = side*15.8;
    g.beam(soot, [x,.45,-5.65], [x+side*.51,5.65,-5.4], 1.11, .93);
    g.beam(soot, [x+side*.46,5.43,-5.4], [x-side*.21,8.73,-5.94], .75, .64);
    g.beam(soot, [x+side*.52,5.5,-5.45], [x+side*2.01,7.66,-5.4], .46);
    g.beam(soot, [x+side*.29,6.1,-5.6], [x-side*1.46,7.82,-5.8], .38);
  }
  return { model: g, collision };
}

/** The county hospital's pale curved ward sits behind a lower, rounded
 * entrance. A single band of shader windows covers each full-height bay. */
export function hospital(near: boolean) {
  const g = new Building();
  const floors = 10, top = 43, base = 12;
  function block(xs: number[], front: (x: number) => number, depth: number, bottom: number, roof: number) {
    const left = xs[0], right = xs[xs.length-1];
    const point = (x: number, y: number, dz = 0): Vertex => [x,y,dz && bottom<0 ? depth : front(x)+dz];
    for (const edge of [left,right]) {
      g.quad(tile, point(edge,bottom), point(edge,roof), point(edge,roof,depth), point(edge,bottom,depth));
    }
    for (let i=1; i<xs.length; i++) {
      const x=xs[i-1], end=xs[i];
      g.quad(step,point(x,roof),point(end,roof),point(end,roof,depth),point(x,roof,depth));
      for (const dz of [0,depth]) {
        const wall = dz === 0 ? tile : tint(tile,.86);
        const y = Math.max(.4,bottom), h=roof-y;
        if (bottom<y) g.quad(step,point(x,bottom,dz),point(end,bottom,dz),point(end,y,dz),point(x,y,dz));
        if (near && bottom===base) {
          g.bays(wall, point(x,y,dz), point(end,y,dz), h, 4, floors);
        } else {
          g.quad(wall,point(x,y,dz),point(end,y,dz),point(end,roof,dz),point(x,roof,dz));
        }
      }
    }
  }
  const ward = (x: number) => 7 - (x/12)**2;
  const podium = (x: number) => -6 + (x/17)**2 - 5.7*Math.sqrt(Math.max(0,1-(x/7)**2));
  const wings = [-34,-25,-16,-7,-5,-2.7,0,2.7,5,7,16,25,34];
  block(wings, podium, 18, -5, base);
  block(Array.from({length:9},(_,i)=>8*(i-4)),ward,11,base,top);
  g.box(step, 0, -.32, -12.06, 9.1, 1.64, 3.54);
  const collision = g.collisionData();
  if (!near) return { model: g, collision };

  for (let i=1; i<wings.length; i++) {
    const x=wings[i-1], end=wings[i], z=podium(x), z2=podium(end);
    const a=(y:number):Vertex=>[x,y,z-.066], b=(y:number):Vertex=>[end,y,z2-.066];
    for (let j=0; j<4; j++) {
      const y=.82+2.86*j;
      g.quad(j ? glass : pane,a(y),b(y),b(y+1.88),a(y+1.88));
      g.beam(zinc, a(y+1.31), b(y+1.31), .076);
    }
    for (let u=0; u<1; u+=.25) {
      g.box(tile, x+(end-x)*u, 6, z+(z2-z)*u-.14, u ? .093 : .36, 12, .23);
    }
    g.beam(jade,a(11.86),b(11.86),.39);
  }
  for (let x=-32; x<32; x+=8) {
    const a=(y:number):Vertex=>[x,y,ward(x)-.128], b=(y:number):Vertex=>[x+8,y,ward(x+8)-.128];
    for(let j=0;j<=floors;j++) g.beam(tile,a(base+3.1*j),b(base+3.1*j),j===floors ? .61 : .211,.45);
    g.beam(zinc,a(top+1.2),b(top+1.2),.13);
    g.box(zinc,x,top+.64,ward(x)-.128,.16,1.28,.17);
  }
  g.box(tile, 0, 3.46, -12, 10.87, .49, 4.1);
  g.box(jade, 0, 3.46, -14, 10.91, .47, .35);
  g.box(tile,0,12.89,-11.66,14,2.05,.19);
  g.tablet("hospital",0,12.89,-11.79,13.84,1.94);
  g.place(-19,top,ward(-19)+.38,-.26,()=>{
    for (let x=-9; x<=9; x+=3) g.box(zinc,x,.88,0,.18,1.76,.19);
    g.box(tile,0,1.74,-.21,19.65,2.9,.19);
    g.tablet("hospital",0,1.74,-.34,19.51,2.79);
  });
  return { model: g, collision };
}
