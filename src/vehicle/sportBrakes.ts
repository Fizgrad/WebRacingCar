import type { CarSpec } from "./cars";
import { alloy, carbon, Coachwork, mix, recess, type Finish, type Point } from "./coachwork";

const iron: Finish = [.31,.306,.29,11];
const zinc: Finish = [.57,.566,.539,3];
const rubber: Finish = [.039,.036,.034,0];
const tau = Math.PI*2;

/** All depths measured inwards from the outside bead. Leave a slot
 * between the rotating spokes and the disc for the fixed brake bridge. */
export function brakeLayout(car: CarSpec, rear: boolean) {
  const retro = car.id === "retro-wedge";
  const recessDepth = retro ? (rear ? .069 : .044) : .012;
  const hub = retro ? recessDepth - .01 : rear ? .034 : .025;
  const disc = hub + .062;
  const outer = (rear ? .548 : .598) - (retro ? .044 : 0);
  return { recessDepth,hub,disc,outer };
}

type Sample = (depth: number, radius: number, angle: number) => Point;

/** Two-piece brake assembly. Rings, bobbins and perforations rotate with
 * the hub. The holes have a chamfer, dark bore and an offset bottom. */
export function addRotor(g: Coachwork, at: Sample, disc: number, outer: number) {
  const band = (mat: Finish, a: number, b: number, d0: number, d1: number) =>
    g.patch(mat,72,1,(u,v)=>at(mix(d0,d1,v),mix(a,b,v),u*tau));
  band(carbon,outer,outer,disc+.019,disc+.005);
  band(iron,outer,outer,disc+.005,disc);
  band(zinc,outer,outer-.012,disc,disc);
  band(iron,outer-.012,.341,disc,disc);
  band(alloy,.341,.324,disc,disc+.002);
  band(carbon,.324,.31,disc+.002,disc-.009);
  band([.15,.157,.169,3],.31,.16,disc-.009,disc-.009);
  const spot = (a: number, r: number, mat: Finish, r0: number, r1: number,
    d0: number, d1: number, sides = 8) => {
    g.patch(mat,sides,1,(u,v)=>{
      const size = mix(r0,r1,v);
      return at(disc+mix(d0,d1,v),r+size*Math.sin(tau*u),a+size*Math.cos(tau*u)/r);
    });
  };
  for (let i=0;i<24;i++) {
    const a=tau*i/24;
    // The pattern spirals with the ventilation vanes at the outer edge.
    for (const row of [0,1,2]) {
      const r = mix(.374,outer-.045,row*.5), angle = a+.047*row;
      spot(angle,r,alloy,.014,.011,-.0006,-.0013);
      spot(angle,r,recess,.011,0,-.0013,-.0008);
    }
    if (i%2===0) {
      spot(a,.275,carbon,.033,.027,-.009,-.012);
      spot(a,.275,zinc,.027,.019,-.012,-.015,12);
      spot(a,.275,recess,.019,0,-.015,-.015,6);
    }
    for (const k of [0,1]) g.patch(rubber,2,1,(u,v)=>
      at(disc+.006+.011*v,outer+.001,a+.131*k+.086*u+.02*v));
  }
}

export function sportCaliper(car: CarSpec, side: number, rear: boolean) {
  const g = new Coachwork();
  const {disc,outer} = brakeLayout(car,rear);
  const radius = rear ? car.wheelRadiusRear : car.wheelRadiusFront;
  const face = (rear ? .155 : .125)-disc;
  const paint: Finish = car.id === "v10-strada" ? [.968,.56,.062,10] :
    car.id === "retro-wedge" ? [.807,.084,.034,10] : [.918,.059,.026,10];
  const center = (rear ? 1 : -1)*1.32;
  const span = rear ? .48 : .57;
  const rim = outer+.069;
  const at = (u: number,v: number,d: number): Point => {
    const r = radius*(rim-.235+.235*v);
    const angle = center+span*(2*u-1)*(1-.09*v);
    return [side*(face+d),r*Math.cos(angle),r*Math.sin(angle)];
  };
  // Recess both ends and taper the shoulders into the cast central rib.
  const casting = (u: number,v: number,d=0) => {
    const x = Math.abs(2*u-1), y = Math.abs(2*v-1);
    const chamfer = .012*(x**8+y**6);
    return at(.5+(u-.5)*(1-.085*y**5),.5+(v-.5)*(1-.15*x**6),.038-chamfer+d);
  };
  g.patch(paint,24,10,casting);
  for (const edge of [0,1]) {
    // Return along the pad and form the outboard bridge over the rotor.
    const wall = (u: number,v: number,w: number): Point => {
      const p = casting(u,v);
      p[0] = mix(p[0],side*(face+.003),w);
      return p;
    };
    g.patch(paint,24,1,(u,v)=>wall(u,edge,v));
    g.patch(paint,10,1,(u,v)=>wall(edge,u,v));
  }
  g.patch(paint,20,1,(u,v)=>at(.068+.864*u,.974,.006-.024*v));
  g.patch(carbon,20,1,(u,v)=>at(.071+.858*u,.94,.005-.024*v));
  for (const t of [.116,.884]) {
    g.patch(zinc,8,1,(u,v)=>casting(t+.033*v*Math.cos(u*tau),.61+.082*v*Math.sin(u*tau),.002));
    g.patch(carbon,6,1,(u,v)=>casting(t+.018*v*Math.cos(u*tau),.61+.044*v*Math.sin(u*tau),.003));
  }
  // Slots on either side of the raised centre pad and two enamel stripes.
  for (const t of [.152,.704]) {
    g.patch(carbon,5,1,(u,v)=>casting(t+.144*u,.13+.07*v,.002));
    g.patch(paint,6,4,(u,v)=>casting(t+.144*u,.224+.45*v,.004*Math.sin(Math.PI*u)));
  }
  for (const t of [.44,.562]) g.patch(zinc,9,1,(u,v)=>casting(.338+.324*u,t+.048*v,.001));
  return g;
}
