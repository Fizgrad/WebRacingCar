import { carbon, Coachwork, mix, recess, type Finish, type Point } from "./coachwork";
import type { CarSpec } from "./cars";
import { sportTyre } from "./sportTyres";
import { addSportRim } from "./sportRims";

export function rimScale(car: CarSpec): number {
  switch (car.id) {
    case "truck": case "minibus": return .71;
    case "pickup": return .75;
    case "suv": return .865;
    case "sedan": return .89;
    default: return 1;
  }
}

/** Cross-section from the tread through the rounded sidewall to the hub.
 * The whole wheel rotates around X, matching the raycast suspension. */
export function buildWheel(car: CarSpec, side: number, rear: boolean): Coachwork {
  const radius = rear ? car.wheelRadiusRear : car.wheelRadiusFront;
  const g = new Coachwork(radius);
  const half = car.profile ? car.profile.tyreWidth / 2 : rear ? 0.155 : 0.125;
  const rubber: Finish = [0.09, 0.089, 0.094, 12];
  const offroad = car.id === "pickup";
  const suv = car.id === "suv";
  const rim: Finish = offroad ? [.225,.226,.218,3] : suv ? [.264,.289,.327,3] : [0.44, 0.459, 0.485, 3];
  // More sidewall on street tyres. Keep the outside tread radius unchanged.
  const utility = car.id === "minibus" || car.id === "truck";
  const scale = rimScale(car);
  const radial = (x: number, r: number, a: number): Point => {
    const y = radius * r * (r <= .78 ? scale : mix(scale, 1, Math.min(1, (r - .78) / .13)));
    return [x * side, y * Math.cos(a), y * Math.sin(a)];
  };
  if (!car.profile) {
    sportTyre(g,half,radial);
    addSportRim(g, car, rear, half, radial);
    return g;
  }
  function band(mat: Finish, x0: number, r0: number, x1: number, r1: number): void {
    g.patch(mat, 40, 1, (u, v) => radial(mix(x0, x1, v), mix(r0, r1, v), u * 2 * Math.PI));
  }
  function casing(center: number) {
    const l = center - half, r = center + half;
    band(recess, l, 0, l, .928);
    band(rubber, l, .928, l + .03, 1);
    // Recess the circumferential grooves, leaving continuous raised ribs.
    let x = l + .03;
    for (const groove of [-.46, 0, .46]) {
      const cut = center + groove * half;
      band(rubber, x, 1, cut - .006, 1);
      band(recess, cut - .006, 1, cut, .987);
      band(recess, cut, .987, cut + .006, 1);
      x = cut + .006;
    }
    band(rubber, x, 1, r - .03, 1);
    band(rubber, r - .03, 1, r - .008, .978);
    band(rubber, r - .008, .978, r + .002, .911);
  }
  // The two rear tyres of a commercial vehicle share one hub and rotate together.
  if (utility && rear) {
    const inner = -2*half - .03;
    casing(inner);
    band(recess, inner + half + .002, .911, inner + half, 0);
  }
  casing(0);
  // Shoulder sipes and the raised bead wrap around the tread and sidewall.
  const blocks = offroad ? 32 : 48;
  for (let i = 0; i < blocks; i++) {
    const a = i * Math.PI * 2 / blocks;
    g.patch(offroad ? carbon : recess, 1, 2, (u,v) => {
      const x = v === 0 ? half - .057 : v === .5 ? half - .029 : half - .006;
      const r = (v < 1 ? 1 : .975) + (offroad ? .008 : .002);
      return radial(x, r, a + u*(offroad ? .108 : .017) + v*.053);
    });
  }
  band(carbon, half + .004, .858, half + .006, .852);
  band(rubber, half + .006, .852, half + .004, .845);
  band([0.045, 0.046, 0.05, 0], half + 0.002, 0.911, half + 0.004, 0.869);
  band(rubber, half + 0.004, 0.869, half, 0.78);
  const lip: Finish = [0.821, 0.813, 0.786, 3];
  const recessRim: Finish = [0.161, 0.169, 0.183, 3];
  band(lip, half, 0.78, half + 0.004, 0.761);
  if (utility) {
    // Pressed steel centres, cooling holes and a projecting hub on the rear axle.
    const cap = half + (rear ? .03 : .012);
    band(rim, half + .004, .761, half - .048, .68);
    band(rim, half - .048, .68, half - .048, .34);
    band(recessRim, half - .048, .34, cap, .25);
    band(rim, cap, .25, cap + .006, .21);
    band(recessRim, cap + .006, .21, cap + .006, .155);
    band(rim, cap + .006, .155, cap + .012, .12);
    band(rim, cap + .012, .12, cap + .012, 0);
    for (let i = 0; i < 8; i++) {
      for (const hole of [true, false]) {
        const [, y, z] = radial(0, hole ? .566 : .397, (i + (hole ? 0 : .5)) * Math.PI / 4);
        const circle = (x: number, radius: number, u: number): Point => {
          const [axial, dy, dz] = radial(half+x, radius, u*Math.PI*2);
          return [axial, y+dy, z+dz];
        };
        if (hole) {
          g.patch(recessRim, 12, 1, (u,v) => circle(-.046 + .003*v, .104-.019*v, u));
          g.patch(recess, 12, 1, (u,v) => circle(-.043, .085*v, u));
        } else {
          g.patch(recessRim, 6, 1, (u,v) => circle(-.048+.026*v, .053-.007*v, u));
          g.patch(lip, 6, 1, (u,v) => circle(-.022, .046*v, u));
        }
      }
    }
    return g;
  }
  band(rim, half + 0.004, 0.761, half - 0.003, 0.734);
  band(recessRim, half - 0.003, 0.734, half - 0.078, 0.702);
  band(recess, half - 0.078, 0.702, half - 0.078, 0);

  // Brushed annular disc, a ring of cooling slots, and five recessed lugs.
  band([0.29, 0.282, 0.277, 11], half - 0.06, 0.608, half - 0.06, 0.316);
  band(recessRim, half - 0.06, 0.316, half - 0.035, 0.269);
  for (let i = 0; i < 19; i++) {
    const a = i * 2 * Math.PI / 19;
    g.patch(recess, 1, 1, (u, v) => radial(half - 0.058, 0.43 + 0.142 * v, a + u * 0.03 + v * 0.08));
  }
  band(rim, half - 0.035, 0.269, half - 0.006, 0.224);
  band(rim, half - 0.006, 0.224, half - 0.006, 0.095);
  band(lip, half - 0.006, 0.095, half - 0.002, 0.079);
  band(carbon, half - 0.002, 0.079, half - 0.002, 0);
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * Math.PI / 5;
    const [, y, z] = radial(0, 0.154, a);
    for (const inset of [true, false]) {
      g.patch(inset ? recess : lip, 6, 1, (u, v) => {
        const [x, dy, dz] = radial(half - (inset ? 0.005 : 0.003), v * (inset ? 0.041 : 0.024), a + u * 2 * Math.PI);
        return [x, y + dy, z + dz];
      });
    }
  }
  // Wider forged sections taper and twist towards the outer lip.
  const spokes = suv ? 5 : offroad ? 6 : car.id === "sedan" ? 10 : 7;
  for (let i = 0; i < spokes; i++) {
    const a = (i + 0.5) * Math.PI * 2 / spokes;
    for (const fork of (suv ? [-1, 1] : [0])) {
      const face = (u: number, v: number, depth = 0) => {
        const width = (offroad ? .333 : suv ? .126 : car.id === "sedan" ? .133 : .195) * (1.97 - v);
        const sweep = (offroad ? 0 : .13*v) + fork * (.079 + .147*v);
        const bow = 0.017 * Math.sin(v * Math.PI) - 0.012 * (2 * u - 1) ** 6;
        return radial(half - 0.011 + 0.008 * v + bow - depth,
          mix(0.196, 0.748, v), a + (u - 0.5) * width + sweep);
      };
      g.patch(rim, 4, 5, face);
      for (const edge of [0, 1]) {
        g.patch(recessRim, 1, 5, (u, v) => face(edge, v, u * 0.032));
      }
      g.patch(lip, 1, 5, (u, v) => face(.07 + (suv ? .36 : .088)*u, v, -.003));
    }
    if (offroad) for (const da of [-.25, .25]) {
      const [, y, z] = radial(0, .708, a+da);
      g.patch(lip, 6, 1, (u,v) => {
        const [x, dy, dz] = radial(half+.002, .027*v, u*Math.PI*2);
        return [x, y+dy, z+dz];
      });
    }
  }
  return g;
}
