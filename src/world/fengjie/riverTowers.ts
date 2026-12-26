import { Building } from "../county/signs";
import { amber, jade, pane, red, slate, soot, step, tint } from "../county/palette";
import { brass, type Props, tau, walnut } from "../props";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";

const masonry: Tint = [.53, .486, .417];
const indigo: Tint = [.12, .19, .238];

/** Kuimen Square. Echo the gorge in a pair of stone reliefs and the
 * riverfront light installation on the ventilation tower at one end. */
export function promenade(g: Props) {
  const sand: Tint = [.742,.683,.587];
  for (const [color,inside,outside] of [
    [jade,0,5],[brass,5,5.29],[sand,5.29,16.77],[step,16.77,17.39],
    [sand,17.39,19.3],[amber,19.3,19.52],[step,19.52,20.8],
  ] as const) g.turn(color,[0,.031,0],[[0,inside],[0,outside]],"y",48);
  for (let i=0; i<16; i++) {
    const a=tau*i/16;
    g.place(0,.053,0,a,()=>{
      g.triangle(i%2 ? step : brass,[-1.02,0,6.06],[1.02,0,6.06],[0,0,i%2 ? 12 : 15]);
    });
  }
  for (const side of [-1,1]) {
    for (let j=0;j<5;j++) {
      const h=(side>0 ? 9.4 : 11.2)-1.25*j, x=side*(8.94+1.38*j);
      g.box(tint(side>0 ? sand : red,.79+.05*j),x,h*.5,27,1.38,h,1.43);
      g.quad(amber,[x-.69, h-.5,26.24],[x+.69,h-.5,26.24],[x+.69,h-.34,26.24],[x-.69,h-.34,26.24]);
      g.box(indigo,x,1.37,26.24,1.32,2.74,.18);
    }
  }
  g.turn(slate,[-42,0,22],[[0,2.72],[1.1,2.72],[1.91,2],[21.1,2],[23.71,2.62],[23.71,0]],"y",12);
  for (let i=0;i<12;i++) {
    const a=i*tau/12;
    g.place(-42,0,22,a,()=>{
      g.box(i%3===0 ? amber : jade,0,11.38,2.03,.31,18.9,.12);
      g.beam(brass,[0,20.83,2.03],[0,23.78,2.71],.22);
    });
  }
  g.turn(amber,[-42,0,22],[[23.35,2.62],[23.68,2.69]],"y",12);
}

// Turn up the corners of a tiled roof, keeping the hip and the eave
// continuous between adjacent faces.
function roof(g: Building, y: number, w: number, d: number, ridge: number, rise: number) {
  for (const side of [-1,1]) {
    const peak: Vertex = [side*ridge, y+rise, 0];
    for (let i=-3; i<3; i++) {
      const point = (j: number, end: boolean, h: number): Vertex => {
        const u = j/3, lift = .86*u**4;
        return [end ? side*w : w*u, y+lift+h, end ? d*u : side*d];
      };
      for (const end of [false,true]) {
        const a = point(i,end,0), b = point(i+1,end,0);
        g.quad(slate, a, b, point(i+1,end,-.21), point(i,end,-.21));
        if (end) g.triangle(indigo, a, b, peak);
        else g.quad(indigo,a,b,[(i+1)*ridge/3,y+rise,0],[i*ridge/3,y+rise,0]);
      }
    }
    for (const sign of [-1,1]) g.beam(slate,[w*side,y+.92,d*sign],peak,.207);
  }
  g.box(slate,0,y+rise,0,ridge*2+.8,.32,.37);
}

/** Yidou Gate. The ground falls rapidly towards the wharf. The two
 * towers sit on a deep retaining wall with a closed, vaulted passage. */
export function yidouGate(near: boolean) {
  const g = new Building();
  const stone = tint(masonry,.85);
  g.box(stone,0,-2.14,0,23.8,21.2,9.8);
  for (const side of [-1,1]) {
    g.box(stone,side*7,0,-5.4,9.8,16.92,1);
    g.box(masonry,side*20.5,-1.65,2.7,17.2,19.6,3.2);
  }
  g.box(masonry,0,7.23,-5.4,4.2,2.46,1);
  g.box(walnut,0,5.87,-4.955,4.2,11.74,.1);
  g.box(walnut,0,10.39,0,19.5,3.86,8.26);
  g.box(walnut,0,13.89,0,15.72,3.14,7.22);
  const collision = g.collisionData();
  roof(g,12.33,11.16,5.63,7,1.87);
  roof(g,15.48,9.63,5.24,5.92,2.43);
  if (!near) return { model:g, collision };

  // The ring follows the semicircle of the entry; the jambs stand on
  // the upper bank, so they stay above the river without a floating step.
  const arch = (i: number, r: number, z: number): Vertex =>
    [r*Math.cos(i*Math.PI/14),3.84+r*Math.sin(i*Math.PI/14),z];
  for (let i=0; i<14; i++) {
    const a=arch(i,2.1,-5.9), b=arch(i+1,2.1,-5.9);
    g.quad(masonry,a,b,[b[0],6.1,b[2]],[a[0],6.1,a[2]]);
    g.quad(soot,a,b,arch(i+1,2.1,-5),arch(i,2.1,-5));
    g.quad(tint(masonry,1.15+.11*(i%2)),arch(i,2.1,-6),arch(i+1,2.1,-6),
      arch(i+1,2.54,-6),arch(i,2.54,-6));
  }
  for (const side of [-1,1]) {
    g.box(masonry,side*2.32,-.1,-5.94,.44,7.88,.23);
    for(let j=0;j<8;j++) {
      const x=side*(12.8+2.15*j);
      g.box(stone,x,8.51,3.95,1.18,.78,.55);
      g.box(slate,x,8.98,3.95,1.25,.16,.66);
    }
    for (let i=0;i<13;i++) {
      const y=.66*i;
      g.box(masonry,side*7.27,y+.045,-5.925,9.39,.057,.12);
      for (let j=0;j<4;j++) {
        g.box(masonry,side*(3.1+j*2.27+i%2),y+.36,-5.94,.07,.64,.08);
      }
    }
    for(const h of [2.35,3.77,4.89]) g.box(soot,side*1.04,h,-5.05,1.91,.16,.086);
  }
  g.box(soot,0,1.48,-5.035,.09,8.22,.13);
  g.box(slate,0,8.51,0,24.25,.29,12.06);
  for(const [level,w,d,base,h,n] of [[0,9.75,4.13,8.61,3.7,5],[1,7.86,3.61,13.49,1.95,5]]) {
    for(const face of [-1,1]) {
      const z=face*(d+.18);
      for(let i=0;i<=n;i++) {
        const x=w*(2*i/n-1);
        g.box(red,x,base+h/2,z,.24,h,.35);
        if(i===n) continue;
        const c=x+w/n;
        g.box(pane,c,base+h*.48,z,.4+w*.27,h*.55,.057);
        for (const u of [-1,0,1]) g.box(walnut,c+u*w/(2*n),base+h*.48,z*1.02,.105,h*.58,.094);
      }
      g.box(indigo,0,base+h-.34,z,w*2+.37,.68,.48);
      g.box(brass,0,base+h-.68,z,w*2+.39,.086,.52);
      if (!level) for (const x of [-8,8]) g.soft(amber,x,base+2.44,z*1.21,.61,.81,.61,.84,7,4);
    }
  }
  return { model:g, collision };
}

/** The seven-storey white pagoda at Baotaping. Arched openings alternate
 * around the hexagon. In the game the inscription faces the approach. */
export function pagoda(near: boolean) {
  const g = new Building();
  g.disc(step,[0,-1.42,0],4.65,3.54,"y",6);
  const spacing = 3.4;
  const stone: Tint = [.938,.915,.846,Finish.enamel];
  for (let j=0; j<7; j++) {
    const y=.34+spacing*j, r=3.71-.33*j;
    const point = (i: number,h: number,radius=r): Vertex =>
      [radius*Math.cos(tau*i/6), y+h, radius*Math.sin(tau*i/6)];
    for (let i=0; i<6; i++) {
      g.quad(stone,point(i,0),point(i+1,0),point(i+1,spacing),point(i,spacing));
      if (near) {
        // Pick up a little height only at the turned-up corners.
        const face = (u: number,h: number): Vertex => {
          const a=tau*(i+.5)/6;
          return [Math.cos(a)*(r*.866+.05)-u*Math.sin(a),y+h,Math.sin(a)*(r*.866+.05)+u*Math.cos(a)];
        };
        if (j%2 === 0 ? i === 4 || i === 1 : i === 3 || i === 5) {
          const half = j ? .36 : .74, base = j ? .34 : .04, top = j ? 1.74 : 2.03;
          g.quad(soot,face(-half,base),face(half,base),face(half,top),face(-half,top));
          for(let k=0;k<8;k++) {
            const arc=(n:number)=>face(half*Math.cos(n*Math.PI/8),top+half*Math.sin(n*Math.PI/8));
            g.triangle(soot,face(0,top),arc(k),arc(k+1));
          }
        }
      }
      const n = near ? 4 : 2;
      for (let k=0;k<n;k++) {
        const eave = (slot: number,h: number): Vertex => {
          const u=slot/n;
          const a=point(i,h,r+.53), b=point(i+1,h,r+.53);
          return [a[0]+(b[0]-a[0])*u,a[1]+.37*(2*u-1)**4,a[2]+(b[2]-a[2])*u];
        };
        g.quad(slate,eave(k,3.16),eave(k+1,3.16),eave(k+1,3.02),eave(k,3.02));
        const hip = point(i,3.5,r-.28), edge = point(i+1,3.5,r-.28);
        const at = (t: number): Vertex => [hip[0]+(edge[0]-hip[0])*t,hip[1],hip[2]+(edge[2]-hip[2])*t];
        g.quad(indigo,eave(k,3.16),eave(k+1,3.16),at((k+1)/n),at(k/n));
      }
    }
    if (j===1 && near) {
      g.box(brass,0,y+1.52,-r*.866-.034,.88,2.06,.09);
      g.tablet("tower",0,y+1.52,-r*.866-.089,.78,1.98);
    }
    g.turn(walnut,[0,y+2.84,0],[[0,r],[.1,r+.23],[.25,r+.4]],"y",6);
  }
  g.turn(slate,[0,23.9,0],[[0,2.19],[.45,1.38],[1.2,.4],[1.45,.16]],"y",6);
  g.soft(brass,0,25.58,0,.84,.84,.84,1,10,6);
  return g;
}
