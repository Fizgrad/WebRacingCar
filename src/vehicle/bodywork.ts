import type { CarSpec } from "./cars";
import { carbon, Coachwork, composite, grille, mix, recess, type Finish, type Point } from "./coachwork";
import { addCabin } from "./sportCabin";
import { addNose } from "./sportNoses";
import { addTail } from "./sportTails";
import { addAero } from "./sportAero";

const sides = [-1, 1];

function bump(x: number): number {
  return Math.exp(-x * x);
}

/** Loft the body from sill to shoulder to hood. The lower edge of each
 * quarter panel follows the swept wheel opening, not a painted-on arch. */
export function buildBody(car: CarSpec, glazing: Coachwork): Coachwork {
  const body = new Coachwork();
  const { x: width, z: length } = car.chassisHalf;
  const { frontZ, rearZ } = car.wheelLocalPos;
  const apex = car.id === "apex-rs";
  const retro = car.id === "retro-wedge";
  const paint: Finish = [car.bodyColor.r, car.bodyColor.g, car.bodyColor.b, 1];
  const bend = apex ? 0.205 : retro ? 0.076 : 0.15;
  const nose = (z: number) => Math.max(0, (z - frontZ) / (length - frontZ));
  const end = (z: number) => Math.max(0, (Math.abs(z) - 1.68) / (length - 1.68));
  const fenders = (z: number) => bump((z - frontZ) / 0.53) + bump((z + rearZ) / 0.66);
  const waist = (z: number) => bump((z + .15) / .61);
  const half = (z: number) => width - .067 + .091 * fenders(z) - .055 * end(z) ** 2
    - (apex ? .019 : retro ? .003 : .043) * waist(z);
  const belt = (z: number) => 0.307 - 0.052 * (z / length) + 0.065 * fenders(z)
    - (retro ? 0.11 : 0.14) * nose(z) ** 1.7;
  const deck = (z: number) => 0.426 - 0.078 * (z / length) - 0.17 * nose(z) ** 1.5;
  const sweep = (x: number, z: number) => z - Math.sign(z) * bend * x ** 4 * end(z) ** 2;
  const top = (x: number, z: number): Point => {
    const f = Math.abs(x);
    const rise = (apex ? 0.125 : 0.062) * fenders(z) * bump((f - 0.83) / 0.20);
    const roll = (retro ? 0.029 : 0.075) * end(z) ** 6;
    return [x * half(z), mix(deck(z) + rise, belt(z), f ** (retro ? 20 : 9)) - roll, sweep(x, z)];
  };
  const floor = (z: number) => {
    const dz = z > 0 ? z - frontZ : z + rearZ;
    const radius = (z > 0 ? car.wheelRadiusFront : car.wheelRadiusRear) + 0.067;
    const dy = radius * radius - dz * dz;
    return dy >= 0 ? -0.094 + Math.sqrt(dy) : -0.286;
  };
  const sidePoint = (s: number, z: number, f: number, offset = 0): Point => {
    const cover = 1 - Math.min(1, 1.7 * fenders(z));
    const crease = 0.024 * Math.sin(Math.PI * f) - 0.041 * (1 - f) ** 3 - 0.027 * bump((f - 0.274) / 0.185) * Math.sin(Math.PI * f);
    // The door tucks under the rear haunch. Follow the same section with
    // the shut lines, sill and scoop to keep them attached in profile.
    const flute = waist(z) * (retro ? .009 : apex ? .026 : .058) * Math.sin(Math.PI*f) *
      bump((f - (.41 - z*.29)) / .186);
    return [s * (half(z) + cover * crease - flute + offset), mix(floor(z), top(1, z)[1], f), sweep(1, z)];
  };
  body.quad(recess, [-0.74, -0.287, -length], [0.74, -0.287, -length], [0.74, -0.287, length], [-0.74, -0.287, length]);

  // More samples at the nearly vertical edges of the arch.
  const stations = [-length, -0.999 * length, -0.991 * length, 0.991 * length, 0.999 * length, length];
  for (let i = 1; i < 48; i++) stations.push(mix(-length, length, i / 48));
  for (const [z, r] of [[frontZ, car.wheelRadiusFront], [-rearZ, car.wheelRadiusRear]]) {
    const radius = r + 0.067;
    stations.push(z - radius - 0.008, z + radius + 0.008);
    for (let i = 0; i <= 26; i++) stations.push(z + (radius - 0.0001) * Math.cos(i * Math.PI / 26));
  }
  stations.sort((a, b) => a - b);
  const count = stations.length - 1;
  const station = (u: number) => stations[Math.round(u * count)];
  // Identical samples around the silhouette prevent hairline openings
  // between the hood and the arch on a close three-quarter view.
  body.patch(paint, 36, count, (u, v) => top(2 * u - 1, station(v)));
  for (const s of sides) {
    body.patch(paint, count, 12, (u, v) => sidePoint(s, station(u), v));
    body.patch(carbon, count, 1, (u, v) => sidePoint(s, station(u), 0, -v * 0.395));
    body.patch(recess, count, 1, (u, v) => {
      const p = sidePoint(s, station(u), 0, -0.395);
      p[1] = mix(-0.285, p[1], v);
      return p;
    });
    for (const z of [frontZ, -rearZ]) {
      // Rolled arch lip and a dark liner just inside the wheel opening.
      const radius = (z > 0 ? car.wheelRadiusFront : car.wheelRadiusRear) + 0.067;
      body.patch(carbon, 26, 2, (u, v) => {
        const a = u * Math.PI;
        const p = sidePoint(s, z + (radius - 0.0001) * Math.cos(a), 0, 0.004);
        p[1] += 0.014 * v;
        return p;
      });
      body.patch(recess, 26, 1, (u, v) => {
        const a = u * Math.PI;
        const p = sidePoint(s, z + (radius - 0.0001) * Math.cos(a), 0, -0.022);
        p[1] -= 0.035 * v;
        return p;
      });
      // Turn the painted lip out above the liner. Taper it into the
      // body at both ends, with clearance under the low front fender.
      body.patch(paint,26,4,(u,v)=>{
        const a = u*Math.PI;
        const z0 = z+(radius-.0001)*Math.cos(a);
        const p = sidePoint(s,z0,0,(.004+.012*Math.sin(Math.PI*v))*(1-v**3));
        const room = top(1,z0)[1] - p[1];
        p[1] += .009 + v*Math.min(.031,room*.39)*Math.sin(a);
        return p;
      });
    }
  }

  // Close the nose and tail using exactly the same outline as the upper loft.
  for (const s of sides) {
    body.patch(paint, 36, 12, (u, v) => {
      const [x, y, z] = top(u * 2 - 1, s * length);
      // Reuse the exact boundary coordinates. Even the small tail of the
      // bevel can put coincident vertices in different normal-weld bins.
      if (v === 1) return [x, y, z];
      if (u === 0 || u === 1) return sidePoint(2*u-1,s*length,v);
      const bevel = 0.056 * (1 - v) ** 4 - 0.012 * Math.sin(v * Math.PI) + 0.019 * bump((v - 0.34) / 0.139);
      const corner = sidePoint(1, s * length, v)[0];
      return [x * corner / half(s * length),
        mix(-0.286, y, v), z - s * bevel * (1 - (2 * u - 1) ** 4)];
    });
  }
  body.closeShell();
  for (const s of sides) {
    const flank = (z: number, t: number, d = 0) => sidePoint(s, z, t, d);
    const panel = (x: number, z: number, d: number) => {
      const p = top(s*x, z);
      p[1] += d;
      return p;
    };
    addSide(body, car, paint, flank, panel);
  }
  addCabin(body, car, paint, top, glazing);
  addNose(body, glazing, car, bend, half(length), top);
  addTail(body, glazing, car, bend, half(-length), top);
  addAero(body, car, paint, top);
  return body;
}

// Flank coordinates use longitudinal distance and the fraction of the
// section between sill and belt. The bonnet uses half-width and distance.
type Surface = (u: number, v: number, offset: number) => Point;
const graphite: Finish = [.188,.203,.218,3];
const signal: Finish = [.964,.322,.04,5];

function addSide(body: Coachwork, car: CarSpec, paint: Finish, side: Surface, top: Surface) {
  const apex = car.id === "apex-rs", retro = car.id === "retro-wedge";
  const { frontZ, rearZ } = car.wheelLocalPos;
  const length = car.chassisHalf.z;
  const aftClearance = car.wheelRadiusRear+.082, foreClearance = car.wheelRadiusFront+.082;
  const start = -rearZ+aftClearance, end = frontZ-foreClearance;

  // A folded, closed outer sill sweeps up in front of the rear tyre.
  const rocker: Surface = (u, v, offset) => {
    const kick = (1-u)**5;
    const z = mix(start, end, u);
    const p = side(z, 0, .086 + .028*kick + .012*u**5 + offset);
    p[1] += mix(-.051, (retro ? .105 : .074) + (apex ? .082 : retro ? .035 : .222)*kick, v);
    return p;
  };
  const fold = (m: Finish, a: number, b: number, da: number, db: number) =>
    body.patch(m, 24, 1, (u,v) => rocker(u, mix(a,b,v), mix(da,db,v)));
  fold(recess,0,0,-.174,0);
  fold(carbon,0,.24,0,.009);
  fold(graphite,.24,.31,.009,.007);
  fold(retro ? paint : composite,.31,1,.007,-.032);
  fold(retro ? paint : graphite,1,1,-.032,-.137);
  for (const t of [0,1]) body.patch(carbon,1,1,(u,v)=>rocker(t,v,mix(-.14,-.032*v,u)));

  // Inner mesh, bevel, and a rolled lip give the inlet real depth at a
  // grazing angle. The upper retro scoop feeds the engine above the belt.
  const scoop: Surface = (u,v,d) => {
    if (retro) return side(-.705 + u*.46 + .053*v, .619 + u*.133 + (.339-.281*u)*v, d);
    if (apex) return side(-.775 + u*.258 + .054*v, .233 + u*.156 + (.557-.381*u)*v, d);
    return side(-.703 + u*.732 + (.127+.144*u)*v + .054*Math.sin(v*Math.PI)*u,
      .251 - .039*u + (.663-.484*u)*v, d);
  };
  body.patch(grille,12,8,(u,v)=>scoop(u,v,.009));
  for (const edge of [0,1]) {
    const bevel = (mat: Finish, from: number, to: number, a: number, b: number) => {
      const point = (u: number,v: number,t: number) => {
        const inset = mix(from,to,t);
        return scoop(mix(u,.5,inset),mix(v,.5,inset),mix(a,b,t));
      };
      body.patch(mat,12,1,(u,v)=>point(u,edge,v));
      body.patch(mat,6,1,(u,v)=>point(edge,u,v));
    };
    bevel(apex ? carbon : paint,-.104,0,-.008,.049);
    bevel(graphite,0,.054,.049,.043);
    bevel(recess,.054,.198,.043,.008);
  }
  if (!retro) {
    for (let i=0;i<3;i++) body.patch(carbon,7,1,(u,v)=>scoop(.109+.766*u,.226+.229*i+.05*v,.018+.012*v));
    // The GT has horizontal flicks, the V10 carries a swept carbon blade.
    if (!apex) {
      body.patch(carbon,14,2,(u,v)=>scoop(.072+.9*u,.032+.12*v+.46*u,.053+.012*v));
      body.patch(graphite,14,1,(u,v)=>scoop(.072+.9*u,.152+.014*v+.46*u,.065-.009*v));
    } else {
      for (let i=0;i<3;i++) body.patch(paint,1,2,(u,v)=>rocker(.14+.042*i+.024*u+.043*v,.38+.539*v,.01-.022*v));
    }
  } else {
    // Split the rubbing strip and the rear cooling flutes at each tyre.
    for (const [z0,z1] of [[-length,-rearZ-aftClearance],[start,end],[frontZ+foreClearance,length]]) {
      body.patch(recess,24,2,(u,v)=>{
        const z = mix(z0,z1,u);
        const f = (.029+.032*v-side(z,0,0)[1])/(side(z,1,0)[1]-side(z,0,0)[1]);
        return side(z,f,.009);
      });
    }
    for (let i=0;i<4;i++) {
      const z = -1.639 - .064*i;
      body.patch(recess,1,4,(u,v)=>side(z+.03*u-.077*v,.59+.362*v,.006));
      body.patch(paint,1,4,(u,v)=>side(z+.03+.012*u-.077*v,.59+.362*v,.02-.021*u));
    }
  }
  const shut = (u: number,v: number) => {
    const z = u ? .665+.062*v : retro ? -.513+.021*v : apex ? -.447+.055*v : -.582+.114*v;
    return z + (u ? -.042 : .088)*(1-v)**6;
  };
  for (const edge of [0,1]) {
    // Follow the same sill-to-shoulder samples as the shell. A painted
    // rolled lip on each side of the seam catches a thin grazing highlight.
    const seam = (v:number,w:number,d:number) => side(shut(edge,v)+w,.139+.861*v,d);
    body.patch(recess,1,24,(u,v)=>seam(v,-.001+.008*u,.005));
    for (const sign of [-1,1]) {
      body.patch(paint,4,24,(u,v)=>seam(v,.003+sign*(.004+.009*u),
        .005+.003*Math.sin(Math.PI*u)-.006*u));
    }
    const cross = (u:number,v:number)=>top(1-.151*u,shut(edge,1)-.001+.008*v,.005);
    body.patch(recess,10,1,cross);
    body.patch(recess,1,1,(u,v)=>u ? cross(0,v) : seam(1,-.001+.008*v,.005));
  }
  body.patch(carbon,20,1,(u,v)=>side(mix(shut(0,0),shut(1,0),u),.137+.007*v,.004));
  // The filler is on one side only. The machined surround sits in a
  // painted recess on the shoulder, well outside the rear quarter light.
  if (side(0,0,0)[0] < 0) {
    const fuel = (a: number,r: number,d: number) => {
      const z = (apex ? 1.614 : retro ? -1.536 : -1.601)+.065*r*Math.sin(a);
      const p = side(z,0,d);
      p[1] = (apex ? .224 : .308)+.056*r*Math.cos(a);
      return p;
    };
    body.patch(carbon,24,1,(u,v)=>fuel(u*2*Math.PI,1-.104*v,.004+.003*v));
    body.patch(retro ? graphite : paint,24,4,(u,v)=>fuel(u*2*Math.PI,.896*v,.007));
    if (retro) body.patch(graphite,4,1,(u,v)=>{
      const p = side(-1.571+.07*u,.8,.014);
      p[1] = .295+.022*v;
      return p;
    });
  }
  const grip = apex ? -.359 : retro ? -.118 : -.36;
  // A recessed finger pocket with rounded corners. The hooked latch
  // has a painted face and a black underside rather than a flat stripe.
  const pocket = (u:number,v:number,d:number) => {
    const k = 1-.17*(2*v-1)**4;
    return side(grip+.093+(u-.5)*.201*k,.823+.102*v,d);
  };
  body.patch(recess,12,12,(u,v)=>pocket(u,v,.008));
  for (const e of [0,1]) {
    body.patch(graphite,12,1,(u,v)=>pocket(u,e+(.5-e)*.115*v,.009+.003*v));
    body.patch(carbon,10,1,(u,v)=>pocket(e+(.5-e)*.051*v,u,.009+.003*v));
  }
  const latch = (u:number,v:number,d:number)=>pocket(.054+.892*u,.447+.412*v,
    d+.023*(1-(2*u-1)**4)+.005*Math.sin(Math.PI*v));
  body.patch(retro ? carbon : paint,16,5,(u,v)=>latch(u,v,.012));
  for (const e of [0,1]) body.patch(e ? graphite : carbon,16,1,(u,v)=>{
    const p = latch(u,e,.012);
    const q = pocket(.054+.892*u,.447+.412*e,.011);
    p[0] = mix(p[0],q[0],v);
    return p;
  });
  body.patch(graphite,6,1,(u,v)=>latch(.763+.114*u,.41+.139*v,.014));

  // The hood perimeter threads between each lamp and the pair of extractors.
  body.patch(carbon,1,24,(u,v)=>top(.454+.009*u+(apex ? .204 : .149)*v**3,
    mix(length-.055,apex ? 1.036 : retro ? 1.174 : 1.353,v),.005));
  body.patch(carbon,10,1,(u,v)=>top(.455*u,length-.055-.009*v,.005));
  const marker = frontZ+.47;
  const indicator = retro ? .798 : .56;
  body.patch(carbon,7,2,(u,v)=>side(marker+.152*u,indicator+.077*v-.05*u,.006));
  body.patch(graphite,8,2,(u,v)=>side(marker+.004+.144*u,indicator+.012+.054*v-.05*u,.01));
  for (let i=0;i<8;i++) body.patch(signal,2,3,(u,v)=>{
    const t=(i+.85*u)/8;
    return side(marker+.009+.132*t,indicator+.02+.033*v-.05*t,.013+.002*Math.sin(Math.PI*v));
  });
  if (!apex) return;
  const outlet: Surface = (u,v,d)=>top(.754+.171*u-.072*v,1.414-.435*v-.021*u,d);
  body.patch(recess,6,10,(u,v)=>outlet(u,v,.009));
  for (let i=0;i<5;i++) {
    body.patch(carbon,6,2,(u,v)=>outlet(.018+.964*u,.033+i*.186+.128*v,.012+.021*v));
    body.patch(graphite,6,1,(u,v)=>outlet(.018+.964*u,.161+i*.186+.014*v,.033-.004*v));
  }
}
