import { alloy, carbon, Coachwork, mix, recess, type Finish, type Point } from "./coachwork";
import { addRotor, brakeLayout } from "./sportBrakes";
import type { CarSpec } from "./cars";

const tau = 2 * Math.PI;
const gunmetal: Finish = [.16, .176, .212, 3];
const bright: Finish = [.81, .806, .777, 3];
const bronze: Finish = [.6, .365, .17, 3];
const silver: Finish = [.64, .647, .635, 3];

type SpokeSection = [radius: number, angle: number, halfAngle: number, depth: number];

/** One indexed wheel mesh per corner. Angles run in the wheel's YZ plane,
 * radii are fractions of tyre radius and depths run inwards from the bead. */
export function addSportRim(
  wheel: Coachwork, car: CarSpec, rear: boolean, half: number,
  radial: (x: number, r: number, angle: number) => Point,
) {
  const retro = car.id === "retro-wedge";
  const apex = car.id === "apex-rs";
  const face = retro ? silver : apex ? gunmetal : bronze;
  const bevel: Finish = retro ? bright : apex ? alloy : [.89, .659, .348, 3];
  const { recessDepth, hub, disc, outer } = brakeLayout(car,rear);
  function band(mat: Finish, r0: number, d0: number, r1: number, d1: number, count = 80) {
    wheel.patch(mat, count, 1, (u,v) => radial(half - mix(d0, d1, v), mix(r0, r1, v), u * tau));
  }

  // Rolled lip, recessed barrel, and the annular shadow behind the brake.
  band(face, .78, 0, .77, -.005);
  band(bevel, .77, -.005, .759, -.005);
  band(retro ? silver : gunmetal, .759, -.005, .74, recessDepth);
  band(bevel, .74, recessDepth, .718, recessDepth);
  band(gunmetal, .718, recessDepth, .692, disc + .02);
  band(recess, .692, disc + .02, 0, disc + .02);

  addRotor(wheel,(d,r,a)=>radial(half-d,r,a),disc,outer);

  // The forged face, bevels and side webs share section points. Keep the
  // normals sharp along the milled edges, including at the V10's dogleg.
  function spoke(angle: number, sections: SpokeSection[], fork = 0) {
    const rows = sections.length - 1;
    function edge(v: number, t: number, cut: number): Point {
      const [r, a, w, d] = sections[Math.round(v * rows)];
      return radial(half - d - cut, r, angle + a + t * w);
    }
    for (const side of [-1, 1]) {
      wheel.patch(face, 1, rows, (u,v) => edge(v, side * .74 * u, -.004 * (1 - u)));
      wheel.patch(bevel, 1, rows, (u,v) => edge(v, side * (.74 + .26 * u), .005 * u));
      // A fork pair shares its root. Omit the facing walls until the split.
      const start = side === -fork ? 1 : 0;
      wheel.patch(gunmetal, 1, rows - start, (u,v) => edge(mix(start / rows, 1, v), side, .005 + .018 * u));
    }
  }
  if (apex) {
    // Narrow Y forks spring from the same root, then sweep towards the lip.
    for (let i = 0; i < 5; i++) {
      const angle = i * tau / 5;
      for (const fork of [-1, 1]) {
        spoke(angle, [
          [.176, .159 * fork, .159, hub],
          [.337, .028 + .094 * fork, .094, .015],
          [.502, .061 + .202 * fork, .073, .005],
          [.666, .091 + .295 * fork, .058, .001],
          [.748, .111 + .326 * fork, .078, .005],
        ], fork);
      }
    }
  } else if (retro) {
    // Casting with a stepped dish, a wider polished rear lip and five broad arms.
    for (let i = 0; i < 5; i++) {
      spoke(i * tau / 5, [
        [.181, 0, .395, hub], [.279, 0, .263, hub - .003],
        [.58, 0, .146, hub + .003], [.738, 0, .177, recessDepth + .007],
      ]);
    }
  } else {
    // A folded bronze blade and a short counterbrace form each triangular vent.
    for (let i = 0; i < 6; i++) {
      const angle = tau * i / 6;
      spoke(angle, [
        [.176, 0, .297, hub], [.38, .211, .181, .014],
        [.581, .082, .115, .002], [.745, .037, .083, .006],
      ]);
      spoke(angle, [[.36, .278, .061, .021], [.528, .459, .056, .011], [.734, .524, .081, .009]]);
    }
  }

  // Recessed centre lock with a faceted nut and coloured retaining collar.
  const collar: Finish = apex ? [.86, .098, .039, 3] : retro ? [.91, .568, .062, 3] : bright;
  band(gunmetal, .201, disc - .011, .201, hub, 24);
  band(face, .201, hub, .157, hub - .008, 24);
  band(bevel, .157, hub - .008, .146, hub - .008, 24);
  band(recess, .146, hub - .008, .114, hub, 24);
  band(collar, .114, hub, .112, hub - .014, 24);
  band(collar, .112, hub - .014, .089, hub - .014, 24);
  band(gunmetal, .089, hub - .014, 0, hub - .014, 24);
  band(alloy, .084, hub - .014, .084, hub - .028, 6);
  band(bright, .084, hub - .028, .068, hub - .03, 6);
  band(carbon, .068, hub - .03, .05, hub - .03, 6);
  band(gunmetal, .05, hub - .03, .035, hub - .017, 6);
  band(recess, .035, hub - .017, 0, hub - .017, 6);
}
