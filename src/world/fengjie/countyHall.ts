import { Building } from "../county/signs";
import { amber, pane, slate, step, tile, tint, zinc } from "../county/palette";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";

const porcelain: Tint = [.925,.891,.83,Finish.enamel];
const sandstone: Tint = [.712,.604,.497];
const coping: Tint = [.67,.653,.615];
const granite: Tint = [.433,.257,.226];
const hedge: Tint = [.147,.334,.164];

/** Former county offices on the ridge. The long block faces downhill
 * across the raised court. Street level is five metres below the terrace. */
export function countyHall(near: boolean) {
  const g = new Building(), solid = new Building();
  const block = (color: Tint, x: number, y: number, z: number, w: number, h: number, d: number) => {
    g.box(color,x,y,z,w,h,d);
    solid.box(color,x,y,z,w,h,d);
  };
  block(step,0,-4.36,-5.6,68,9,40);
  g.box(coping,0,.14,-5.6,68.38,.17,40.45);
  block(porcelain,0,10.72,7,63,21.22,13.8);
  g.box(slate,0,21.39,7,64.38,.55,15);
  g.box(porcelain,0,21.83,7,64.04,.42,14.82);
  block(sandstone,0,12.27,5.22,15.74,24.2,15.36);
  g.box(slate,0,24.47,5.22,16.6,.47,16.23);
  g.box(porcelain,0,24.91,5.22,16.2,.47,15.9);
  g.box(pane,0,12.06,-2.57,13.86,21.8,.31);
  g.box(granite,0,1.16,-3.01,16.3,1.89,2.34);
  g.box(granite,0,6.83,-3.41,17.7,.65,4.42);
  g.box(porcelain,0,7.32,-3.41,17.83,.35,4.55);
  for (const side of [-1,1]) {
    for (let j=0;j<3;j++) {
      const x = side*(1.47+2.86*j);
      g.box(porcelain,x,14.83,-2.84,.49,15.62,.52);
      g.turn(porcelain,[x,0,-4.64],[[1.3,.48],[2.7,.48],[2.9,.36],[6.09,.36],[6.55,.51]],"y",near ? 12 : 6);
    }
    const mid = 19.72*side;
    g.box(granite,mid,1.14,0,23.57,2.04,.55);
    for (let row=0;row<6;row++) {
      const h = 2.99+3.27*row;
      g.box(pane,mid,h,.021,22.31,2.04,.18);
      g.box(tile,mid,h-1.16,-.07,22.82,.28,.52);
      if (!near) continue;
      g.box(zinc,mid,h+.54,-.105,22.36,.084,.08);
      for (let i=-3;i<=3;i++) g.box(zinc,mid+3.16*i,h,-.093,.105,2.05,.09);
      g.box(tile,0,h+.95,-2.758,13.43,.44,.14);
    }
    for (let i=-3;i<=3;i++) g.box(porcelain,mid+3.16*i+1.58*side,11.11,-.14,.64,18.84,.52);
    if (near) {
      g.bays(tile,[31.55*side,1.34,.54],[31.55*side,1.34,13.55],19.45,4,6);
      g.bays(tile,[31*side,1.34,13.94],[0,1.34,13.94],19.45,9,6);
    }
  }

  // Broad stone stairs, two landings and paired masonry railings.
  solid.box(step,0,-4.31,-30.9,17,5.9,10.6);
  solid.box(step,0,-5.92,-37.67,17,2.86,3.21);
  const steps = near ? 30 : 12;
  for (let i=0;i<steps;i++) {
    const t = i/steps, z = -25.47-11.4*t-Math.floor(3*t)*1.16;
    const h = .22-5.25*t, d = 11.4/steps+((i+1)%(steps/3) ? 0 : 1.16);
    g.box(i%2 ? coping : tint(coping,.92),0,h-.41,z-d/2,16.7,.82,d+.02);
  }
  for (const side of [-1,1]) {
    const x = side*8.23;
    g.beam(sandstone,[x,.42,-25.42],[x,-4.91,-39.82],.65,1.66);
    for (let i=0;i<=3;i++) {
      const z = -25.58-i*4.67, y = .36-i*1.72;
      g.box(granite,x,y,z,.91,2.18,.91);
      g.box(coping,x,y+1.19,z,1.1,.21,1.1);
      g.disc(amber,[x,y+1.51,z],.29,.47,"y",8);
    }
    for (const z of [-10,-21]) {
      g.box(sandstone,side*19,.54,z,13.45,.71,6.48);
      g.box(hedge,side*19,1.03,z,13.22,.53,6.25);
      if (near) for (let k=-3;k<=3;k++) {
        g.soft(k%2 ? [.418,.546,.211] : hedge,side*19+k*1.71,1.37,z,2.32,1.61,3.71,.73,8,4);
      }
    }
    // Gatehouse piers stand just inside the pavement.
    const u = side*10.65;
    block(granite,u,-3.17,-36.64,2.45,8.23,2.38);
    g.box(coping,u,1.03,-36.64,2.83,.33,2.69);
    g.box(slate,u,1.36,-36.64,3.21,.32,2.96);
    block(sandstone,side*22,-4.24,-32.36,20.3,5.43,1.17);
    g.box(coping,side*22,-1.49,-32.36,20.52,.24,1.37);
    if (near) {
      if (side === 1) g.tablet("countyHall",u,-1.86,-37.87,1.04,4.68);
      g.box(slate,side*22,-.26,-32.38,20.36,.12,.14);
      for (let i=0;i<=44;i++) g.box(slate,side*(12.08+i*.45),-.82,-32.38,.059,1.4,.069);
    }
  }
  if (near) {
    for (let i=0;i<11;i++) g.box(coping,0,1.94-.16*i,-4.36-i*.34,15.4,.28,.38);
    g.tablet("countyRoad",-18.14,-2.46,-32.99,4.68,1.31);
    // Cut the emblem into the same folded cloth coordinates as the flag.
    g.disc(zinc,[0,28.54,3],.079,7.26,"y",8);
    const flag = (i: number,h: number): Vertex => [-.55*i,32.12-.05*i+h,3+.26*Math.sin(i*1.51)];
    for (let i=0;i<6;i++) g.quad([.845,.066,.04],flag(i,0),flag(i+1,0),flag(i+1,-2.2),flag(i,-2.2));
    const emblem: Tint = [.99,.837,.105];
    const star = (x: number, y: number, r: number, angle: number) => {
      const onFold = (u: number, v: number): Vertex => {
        const i = Math.floor(u), t = u-i;
        const a = flag(i,v), b = flag(i+1,v);
        return [-.55*u,32.12-.05*u+v,a[2]+t*(b[2]-a[2])-.026];
      };
      const point = (j: number) => {
        const t = angle+j*Math.PI/5, size = j%2 ? .382*r : r;
        return onFold(x+Math.sin(t)*size/.55,y+Math.cos(t)*size);
      };
      for (let i=0;i<10;i++) g.triangle(emblem,onFold(x,y),point(i),point(i+1));
    };
    star(1,-.55,.33,0);
    for (const [x,y] of [[2,-.22],[2.4,-.44],[2.4,-.77],[2,-.99]]) {
      star(x,y,.11,Math.atan2((1-x)*.55,-.55-y));
    }
  }
  return { model:g, collision:solid.collisionData() };
}
