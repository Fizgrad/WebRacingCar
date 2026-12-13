import type { Scene, ShaderMaterial } from "../babylon";
import { Props, blue, brass, chalk, iron, oak, steel, tau, warm } from "./props";
import { Finish, type Tint, type Vertex } from "./sceneryMesh";

const oxide: Tint = [0.378, 0.182, 0.129, Finish.metal];
const vermilion: Tint = [0.82, 0.117, 0.091, Finish.enamel];
const jade: Tint = [0.163, 0.378, 0.329, Finish.enamel];
const concrete: Tint = [0.635, 0.601, 0.524];

/** The last train has gone. Even the line itself stops in midair. */
export function terminus(scene: Scene, material: ShaderMaterial) {
  const g = new Props();
  g.box(concrete, 0, 6.87, 0, 27.3, 0.86, 7.17);
  g.box(iron, 0, 6.53, -3.6, 27.42, 0.18, 0.28);
  g.box(oxide, 0, 6.75, -3.648, 27.35, 0.363, 0.142);
  g.box(chalk, 0, 7.274, -3.55, 27.55, 0.18, 0.316);
  g.box(brass, 0, 7.322, -3.11, 27.259, 0.076, 0.41);

  for (const s of [-1, 1]) {
    const x = s * 9.32;
    g.box(concrete, x, 3.184, 0, 1.836, 6.55, 2.825);
    g.box(iron, x, 0.382, 0, 2.412, 0.783, 3.34);
    g.box(concrete, x, 6.24, 0, 2.424, 0.49, 6.91);
    for (const d of [-1, 1]) g.beam(concrete, [x, 4, 0], [x, 6.265, d * 2.763], 1.826, 0.71);
  }

  for (let i = -2; i <= 2; i++) {
    const x = i * 5.726;
    g.box(jade, x, 9.64, 0.672, 0.223, 4.72, 0.238);
    g.box(iron, x, 7.61, 0.67, 0.398, 0.63, 0.425);
    g.box(chalk, x, 11.664, 0, 0.203, 0.274, 8.48);
    for (const s of [-1, 1]) {
      g.beam(jade, [x, 10.032, 0.671], [x, 11.683, s * 3.714], 0.181);
      g.box(jade, x, 8.122, s * 3.343, 0.091, 1.69, 0.079);
    }
    if (i < 2) {
      g.box(iron, x + 2.859, 11.56, -2.555, 2.78, 0.278, 0.35);
      g.box(warm, x + 2.859, 11.407, -2.555, 2.66, 0.122, 0.237);
      for (const d of [-1, 1]) g.box(steel, x + 2.859 + 0.88 * d, 7.737, 0.35, 0.162, 0.864, 1.043);
      for (let k = 0; k < 4; k++) {
        g.box(oak, x + 2.859, 8.111, k * 0.245, 2.853, 0.136, 0.222);
        g.box(oak, x + 2.859, 8.22 + k * 0.25, 0.814 + 0.043 * k, 2.853, 0.221, 0.107);
      }
    }
  }
  for (const s of [-1, 1]) {
    g.beam(blue, [0, 12.28, 0.34], [0, 11.926, s * 4.327], 28.37, 0.258);
    g.box(jade, 0, 11.89, s * 4.27, 28.48, 0.487, 0.179);
    g.box(iron, 0, 8.816, s * 3.338, 26.819, 0.105, 0.117);
    g.box(steel, 0, 8.166, s * 3.342, 26.819, 0.081, 0.082);
  }

  // A pair of rails shear upwards beyond the platform.
  const at = (i: number, z: number, h = 0): Vertex => [
    i * 1.067,
    6.212 + 0.176 * Math.max(0, -i - 9) ** 2 + h,
    z - 5.915,
  ];
  for (let i = -16; i <= 15; i++) {
    g.beam(oak, at(i, -1.502), at(i, 1.502), 0.263, 0.155);
    for (const z of [-0.83, 0.83]) {
      g.beam(oxide, at(i, z, -0.385), at(i + 1, z, -0.385), 0.295, 0.597);
      g.beam(steel, at(i, z, 0.177), at(i + 1, z, 0.177), 0.163, 0.203);
    }
  }
  for (let i = -5; i <= 5; i++) {
    g.box(iron, i * 2.432, 12.19, 0, 0.094, 0.092, 8.565);
  }

  // An oversized enamel station clock, with a separately pivoted red hand.
  const y = 12.3,
    z = -4.851;
  g.disc(iron, [0, y, z], 2.14, 0.548, "z", 40);
  g.disc(brass, [0, y, z - 0.307], 2.037, 0.137, "z", 40);
  g.disc(warm, [0, y, z - 0.387], 1.919, 0.128, "z", 40);
  const point = (r: number, a: number): Vertex => [r * Math.sin(a), y + r * Math.cos(a), z - 0.483];
  for (let i = 0; i < 60; i++) {
    const a = (tau * i) / 60;
    g.beam(iron, point(i % 5 ? 1.688 : 1.38, a), point(1.813, a), i % 5 ? 0.034 : 0.095, 0.052);
  }
  for (const [a, length] of [
    [-0.96, 1.02],
    [0.694, 1.515],
  ]) {
    g.beam(iron, point(-0.17, a), point(length, a), 0.123, 0.06);
  }

  const moving = new Props();
  moving.box(vermilion, 0, 0.593, 0, 0.064, 2.041, 0.054);
  moving.disc(vermilion, [0, 0, 0], 0.148, 0.084, "z", 12);
  const platform = g.mesh(scene, "platform.proto", material);
  const hand = moving.mesh(scene, "clock.proto", material);
  platform.isVisible = hand.isVisible = false;
  return { platform, hand };
}
