import { alloy, carbon, Coachwork, mix, recess, type Finish, type Point } from "./coachwork";
import type { CarSpec } from "./cars";

/** Cross-section from the tread through the rounded sidewall to the hub.
 * The whole wheel rotates around X, matching the raycast suspension. */
export function buildWheel(car: CarSpec, side: number, rear: boolean): Coachwork {
  const g = new Coachwork();
  const radius = rear ? car.wheelRadiusRear : car.wheelRadiusFront;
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
  band(rubber, half + 0.002, 0.911, half, 0.78);
  band(rim, half, 0.78, half - 0.005, 0.73);
  band(carbon, half - 0.005, 0.73, half - 0.078, 0.702);
  band(recess, half - 0.078, 0.702, half - 0.078, 0);
  band([0.172, 0.155, 0.157, 3], half - 0.06, 0.615, half - 0.06, 0.22);
  band(rim, half - 0.021, 0.245, half - 0.021, 0);
  band(alloy, half - 0.016, 0.117, half - 0.016, 0);
  const retro = car.id === "retro-wedge";
  const spokes = retro ? 5 : car.id === "apex-rs" ? 10 : 7;
  for (let i = 0; i < spokes; i++) {
    const a = i * Math.PI * 2 / spokes;
    const size = retro ? 0.211 : 0.065;
    g.patch(rim, 4, 3, (u, v) => radial(half - 0.014 + 0.018 * v - 0.022 * (2 * u - 1) ** 4,
      mix(0.18, 0.757, v), a + (0.5 - u) * size * (3 - 1.8 * v) + (retro ? 0 : 0.17 * v)));
    g.patch(alloy, 1, 1, (u, v) => radial(half - 0.013, mix(0.155, 0.201, v), a + 0.14 * u));
  }
  return g;
}
