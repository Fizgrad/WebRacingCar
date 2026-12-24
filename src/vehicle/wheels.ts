import { carbon, Coachwork, mix, recess, type Finish, type Point } from "./coachwork";
import type { CarSpec } from "./cars";

/** Cross-section from the tread through the rounded sidewall to the hub.
 * The whole wheel rotates around X, matching the raycast suspension. */
export function buildWheel(car: CarSpec, side: number, rear: boolean): Coachwork {
  const radius = rear ? car.wheelRadiusRear : car.wheelRadiusFront;
  const g = new Coachwork(radius);
  const half = rear ? 0.155 : 0.125;
  const rubber: Finish = [0.062, 0.061, 0.069, 0];
  const rim: Finish = car.id === "retro-wedge" ? [0.67, 0.66, 0.615, 3] : [0.44, 0.459, 0.485, 3];
  const radial = (x: number, r: number, a: number): Point =>
    [x * side, radius * r * Math.cos(a), radius * r * Math.sin(a)];
  function band(mat: Finish, x0: number, r0: number, x1: number, r1: number): void {
    g.patch(mat, 40, 1, (u, v) => radial(mix(x0, x1, v), mix(r0, r1, v), u * 2 * Math.PI));
  }
  band(recess, -half, 0, -half, 0.928);
  band(rubber, -half, 0.928, -half + 0.03, 1);
  band(rubber, -half + 0.03, 1, half - 0.03, 1);
  for (const groove of [-0.46, 0, 0.46]) {
    const x = groove * half;
    band(recess, x - 0.006, 1.001, x + 0.006, 1.001);
  }
  band(rubber, half - 0.03, 1, half - 0.008, 0.978);
  band(rubber, half - 0.008, 0.978, half + 0.002, 0.911);
  const lip: Finish = [0.821, 0.813, 0.786, 3];
  const recessRim: Finish = [0.161, 0.169, 0.183, 3];
  band([0.045, 0.046, 0.05, 0], half + 0.002, 0.911, half + 0.004, 0.869);
  band(rubber, half + 0.004, 0.869, half, 0.78);
  band(lip, half, 0.78, half + 0.004, 0.761);
  band(rim, half + 0.004, 0.761, half - 0.003, 0.734);
  band(recessRim, half - 0.003, 0.734, half - 0.078, 0.702);
  band(recess, half - 0.078, 0.702, half - 0.078, 0);

  // Brushed annular disc, a ring of cooling slots, and five recessed lugs.
  band([0.29, 0.282, 0.277, 3], half - 0.06, 0.608, half - 0.06, 0.316);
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
  const retro = car.id === "retro-wedge";
  const apex = car.id === "apex-rs";
  const spokes = retro || apex ? 5 : 7;
  for (let i = 0; i < spokes; i++) {
    const a = (i + 0.5) * Math.PI * 2 / spokes;
    for (const fork of (apex ? [-1, 1] : [0])) {
      const face = (u: number, v: number, depth = 0) => {
        const width = (retro ? 0.414 : apex ? 0.126 : 0.195) * (1.97 - v);
        const sweep = (retro ? 0 : 0.13 * v) + fork * (0.079 + 0.147 * v);
        const bow = 0.017 * Math.sin(v * Math.PI) - 0.012 * (2 * u - 1) ** 6;
        return radial(half - 0.011 + 0.008 * v + bow - depth,
          mix(0.196, 0.748, v), a + (u - 0.5) * width + sweep);
      };
      g.patch(rim, 4, 5, face);
      for (const edge of [0, 1]) {
        g.patch(recessRim, 1, 5, (u, v) => face(edge, v, u * 0.032));
      }
      g.patch(lip, 1, 5, (u, v) => face(0.07 + 0.088 * u, v, -0.003));
    }
  }
  return g;
}
