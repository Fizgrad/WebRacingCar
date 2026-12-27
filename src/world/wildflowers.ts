import { Finish, SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

/** A small stand of field daisies. The same heads, heights and lean
 * survive the change to the distant mesh. */
export function wildflowers(lod: number) {
  const close = lod<2;
  const g = new SceneryMesh();
  for (let i=1; i<=72; i++) {
    const angle = i*2.39, radius = Math.sqrt(i);
    const x = .204*radius*Math.cos(angle) + .18*Math.sin(i*3.52);
    const z = .131*radius*Math.sin(angle) + .194*Math.cos(4*x);
    const h = (.316+.138*Math.sin(i*4.13))*(1.253-.01*i+.22*Math.cos(x*5-z));
    const leaf: Tint = i%4 ? [.287,.431,.169] : [.462,.537,.237];
    const tip: Vertex = [x+.064,h,z+.017];
    for (let j=0;j<(close ? 5 : 3);j++) {
      const a = angle+j*2.4, s = Math.sin(a), c = Math.cos(a);
      const w = close ? .014 : .026;
      const rise = h*(.63+.23*Math.sin(i+j*3.51));
      const top: Vertex = [x+.16*c,rise,z+.16*s];
      const base: Vertex = [x,-.08,z];
      const u: Vertex = [x+.056*c-w*s,rise*.8,z+.056*s+w*c];
      const v: Vertex = [x+.056*c+w*s,rise*.8,z+.056*s-w*c];
      if (!lod) {
        // The lower third stays narrow at the root. The free end folds
        // over gently and can catch skylight even on the shaded side.
        const point = (t:number, side:number): Vertex => {
          const bend = (.083+.077*t)*t;
          const width = w*(.17+.94*Math.sin(Math.PI*t))*side;
          return [x+bend*c-width*s,-.058*(1-t)+rise*t*(1.91-.91*t),z+bend*s+width*c];
        };
        for (let k=0;k<4;k++) {
          const t = k/5;
          g.quad(leaf,point(t,-1),point(t,1),point(t+.2,1),point(t+.2,-1),.53+.64*t);
        }
        g.triangle(leaf,point(.8,-1),point(.8,1),top,1.04,1.24);
        continue;
      }
      g.triangle(leaf,base,u,v,.69,.98);
      g.triangle(leaf,v,u,top,.98,1.23);
    }
    if ((i%3 && i%11) || h<.154) continue;
    const petal: Tint = i%11===0 ? [.904,.535,.62,Finish.cloth]
      : i%2 ? [1,.82,.382,Finish.cloth] : [.98,.97,.9,Finish.cloth];
    const c = Math.cos(angle), s = Math.sin(angle);
    const center: Tint = [.944,.613,.109,Finish.cloth];
    const r = .048+.013*Math.cos(i*2.81);
    const tilt = .42+.35*Math.sin(i*.735);
    const point = (a:number, reach:number, width:number, lift:number): Vertex => {
      const dx = r*(Math.cos(a)*reach-Math.sin(a)*width);
      const dz = r*(Math.sin(a)*reach+Math.cos(a)*width);
      return [tip[0]+dx,h+r*lift+tilt*(c*dz-s*dx),tip[2]+dz];
    };
    if (!lod) {
      // Each capitulum shares its tilt with the disc and pollen grains.
      // The rays turn up at the outer lip and curl around their midrib.
      g.surface(leaf,5,5,(k,j)=>{
        const t = j/5, a = k*Math.PI*.4;
        const width = .0033-.00114*t;
        return [x+.064*t+.026*s*t*(1-t)+width*Math.cos(a),-.071+(h+.071)*t,
          z+.017*t-.064*c*t*(1-t)+width*Math.sin(a)];
      },(_,j)=>.53+.097*j);
      for (let j=0; j<13; j++) {
        const a = angle+j*Math.PI*2/13;
        const length = .951+.082*Math.sin(i+6.57*j);
        const slope = .147+.134*Math.cos(2.3*i+4.1*j);
        const edge = (k: number,side: number) => {
          const t = k/5;
          const width = .159*Math.sqrt(.119+Math.sin(t*2.99));
          const lift = .087+slope*t+.077*t*t+.052*side*side-.052*Math.sin(t*3.14);
          return point(a,.174+(length-.174)*t,side*width,lift);
        };
        for (let k=0; k<5; k++) for (const side of [-1,1]) {
          g.quad(petal,edge(k,0),edge(k,side),edge(k+1,side),edge(k+1,0),
            .74+.083*k+.051*side+.066*Math.cos(a));
        }
      }
      g.ovoid(center,13,5,(k,j)=>{
        const a = j*Math.PI/5;
        return point(k*Math.PI*2/13,.304*Math.sin(a),0,.086-.153*Math.cos(a));
      },(_,j)=>.63+.106*j);
      for (let j=0; j<31; j++) {
        const a = j*2.4, d = Math.sqrt(j/31);
        const y = .093+.147*Math.sqrt(1.-d*d);
        g.triangle(center,point(a,.291*d,.029,y),point(a,.291*d,-.029,y),
          point(a,.318*d,0,y+.038),.93,1.39);
      }
    } else if (close) {
      g.beam(leaf,[x,-.057,z],tip,.006);
      const rim = (j:number) => point(angle+j*Math.PI/5,.28,0,.11);
      for (let j=0;j<10;j++) {
        const a = angle+(j+.5)*Math.PI/5;
        const lift = .33+.13*Math.cos(i*2.3+j*4.1);
        const l = point(a,.79,-.207,lift);
        const v = point(a,.79,.207,lift);
        g.quad(petal,rim(j),l,v,rim(j+1),.96+.071*Math.cos(a));
        g.triangle(petal,l,v,point(a,1,0,lift+.015),.992,1.07);
        g.triangle(center,rim(j),rim(j+1),point(a,0,0,.24),.85,1.2);
      }
    } else {
      g.triangle(leaf,[x-.011,-.037,z],[x+.011,-.037,z],tip,.59,1.07);
      for (let j=0;j<5;j++) {
        const a = j*Math.PI*.4;
        g.triangle(petal,point(a,.89,0,.31),point(a+Math.PI*.4,.89,0,.31),tip,1.02,.72);
      }
    }
  }
  return g;
}
