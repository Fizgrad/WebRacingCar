import type { CarSpec } from "./cars";
import { alloy, carbon, Coachwork, composite, grille, mix, recess, type Finish, type Point } from "./coachwork";

const sides = [-1, 1];
const satin: Finish = [.244,.26,.284,3];
type Deck = (x:number,z:number)=>Point;

/** The fixed rear aero assembly shares the paint, shadow and damage mesh. */
export function addAero(body: Coachwork, car: CarSpec, paint: Finish, top: Deck) {
  const apex = car.id === "apex-rs", retro = car.id === "retro-wedge";
  const length = car.chassisHalf.z;
  const h = apex ? .842 : retro ? .766 : .667;
  const span = apex ? 1.03 : retro ? .869 : .961;
  const z = -length+.17;
  const foil = retro ? paint : composite;
  const deck = (x:number, depth:number, height:number) => {
    const p = top(x, -length + depth);
    p[1] += height;
    return p;
  };
  for (const s of sides) {
    const gap = apex ? .013 : retro ? .04 : .079;
    const depth = apex ? .427 : retro ? .378 : .575;
    const width = apex ? .392 : retro ? .681 : .471;
    const duct = (u:number,v:number,d:number)=>deck(s*(gap+(width-gap)*u),
      .097+depth*v + (apex || retro ? 0 : .128*(1-u)), d);
    body.patch(recess,10,8,(u,v)=>duct(u,v,.006));
    body.patch(grille,10,6,(u,v)=>duct(.023+.954*u,.046+.908*v,.011));
    const count = apex ? 8 : retro ? 3 : 4;
    for (let i=0;i<count;i++) {
      const slat = (u:number,v:number,d:number) => {
        const t = (i+.22+.5*v)/count;
        return apex ? duct(t,.04+.92*u,d) : duct(.03+.94*u,t,d);
      };
      body.patch(carbon,8,1,(u,v)=>slat(u,v,.016+.017*v));
      body.patch(satin,8,1,(u,v)=>slat(u,1,.033-.014*v));
    }
    body.patch(carbon,1,14,(u,v)=>deck(s*(.698+.119*v+.009*u),.042+.681*v,.006));
  }

  // Elliptical leading edge and a shallow concave upper surface. Both
  // planes terminate inside the end plates instead of overhanging them.
  function blade(level:number, chord:number, offset:number, thickness:number) {
    const section = (x:number,v:number,t:number):Point => {
      const sweep = apex ? .062*x*x : retro ? .022*x*x : .18*Math.abs(x);
      const rise = (apex ? .032 : retro ? .017 : .073)*x**4;
      const y = level + rise + chord*(.188*v*v-.064*v);
      const lower = thickness*(.34+.66*Math.sin(Math.PI*(.29+.62*v)));
      return [x*span, y-lower*t, z+offset+sweep-chord*v];
    };
    for (const edge of [0,1]) {
      body.patch(foil,28,6,(u,v)=>section(2*u-1,v,edge));
      body.patch(edge && !retro ? satin : foil,28,1,(u,v)=>section(2*u-1,edge,v));
    }
    if (!retro) {
      // Radiused trailing edge with a bright, narrow milled lip.
      body.patch(satin,28,4,(u,v)=>{
        const p = section(2*u-1,1,.24*v);
        p[2] -= .002+.003*Math.sin(Math.PI*v);
        return p;
      });
    }
    if (!retro) for (const s of sides) {
      body.patch(paint,2,6,(u,v)=>{
        const p=section(s*(.917+.039*u),v,0);
        p[1]+=.003;
        return p;
      });
    }
  }

  if (retro) {
    // The painted hoop grows out of the top of each rear quarter. The
    // entire foot follows the rolled shoulder rather than a flat base.
    blade(h,.331,.166,.064);
    for (const s of sides) {
      const pier = (u:number,v:number,t:number):Point=>{
        const a = deck(s*(.793+.171*t),.093+.593*u,-.021);
        const curve = (1-v)**3;
        return [mix(a[0],s*(.811+.073*t),v),mix(a[1],h+.059-.017*u,v),
          mix(a[2],z-.157+.352*u,v)-.042*u*Math.sin(Math.PI*v)+.012*t*curve];
      };
      for (const e of [0,1]) {
        body.patch(paint,8,6,(u,v)=>pier(u,v,e));
        body.patch(paint,3,6,(u,v)=>pier(e,v,u));
      }
      body.patch(paint,8,2,(u,v)=>pier(u,1,v));
    }
    return;
  }

  if (apex) {
    blade(h-.119,.244,.17,.03);
    blade(h,.289,.063,.041);
  } else blade(h,.317,.079,.05);

  // Swan-neck pylons on the GT. The lower V10 wing has raked, triangulated stays.
  for (const s of sides) {
    const x=s*(apex ? .434 : .523);
    body.fin(carbon,x,.098,[[.456,z+.012],[.537,z+.038],[.541,z+.317],[.464,z+.35]]);
    if (apex) {
      body.fin(carbon,x,.041,[[.51,z+.067],[.776,z+.196],[.87,z+.155],[.891,z+.222],[.811,z+.284],[.509,z+.24]]);
      body.fin(carbon,x,.041,[[.862,z+.207],[.875,z-.006],[.84,z-.04],[.822,z+.095],[.828,z+.209]]);
      body.fin(satin,x,.044,[[.533,z+.084],[.769,z+.2],[.778,z+.225],[.531,z+.129]]);
    } else {
      body.fin(carbon,x,.062,[[.516,z+.056],[h,z-.071],[h,z+.02],[.523,z+.171]]);
      body.fin(satin,x,.032,[[.519,z+.273],[h,z+.026],[h,z+.082],[.519,z+.32]]);
    }
    for (const t of [-1,1]) {
      body.ring(alloy,x+t*.028,.516,z+.018,0,.009,.006);
    }

    const end: [number,number][] = apex ?
      [[h-.166,z-.145],[h+.136,z-.192],[h+.113,z+.148],[h+.024,z+.266],[h-.109,z+.189]] :
      [[h-.029,z-.129],[h+.162,z-.103],[h+.092,z+.338],[h+.013,z+.228]];
    body.fin(composite,s*span,.026,end);
    // Recessed adjuster bolts and washers in each end plate.
    for (const [dy,dz] of apex ? [[.042,-.074],[-.092,.047],[.048,.086]] : [[.064,.07],[.063,.157]]) {
      for (const washer of [true,false]) {
        body.patch(washer ? satin : alloy,washer ? 16 : 6,1,(u,v)=>{
          const radius = washer ? .016-.008*v : .008*v;
          const angle = u*Math.PI*2;
          return [s*(span+(washer ? .014 : .016)),h+dy+radius*Math.sin(angle),z+dz+radius*Math.cos(angle)];
        });
      }
    }
    body.fin(paint,s*(span+.014),.005,apex ?
      [[h+.071,z-.164],[h+.094,z-.165],[h+.068,z+.132],[h+.061,z+.146]] :
      [[h+.094,z-.076],[h+.121,z-.084],[h+.088,z+.243],[h+.074,z+.2]]);
  }
}
