import { Building } from "./signs";
import { brick, cream, jade, plaster, random, red, rust, shadow, slate, soot, step, tint, zinc } from "./palette";
import type { Tint, Vertex } from "../sceneryMesh";

// A cutaway left where the rest of a family house was demolished.
export function ruin(kind: number) {
  const g = new Building(),
    rng = random(61215 + kind);
  const wall = kind === 0 ? brick : tint(plaster, 0.83);
  g.box(step, 0, -0.28, 3.77, 11.97, 0.68, 7.12);
  g.box(wall, -5.561, 2.26, 3.77, 0.42, 5.12, 7.07);
  g.box(wall, 0.12, 2.481, 7.05, 11.74, 5.578, 0.51);
  g.box(jade, -2.61, 0.63, 6.73, 5.95, 1.31, 0.18);
  g.box(step, -2.63, 3.09, 5.6, 6.25, 0.19, 3.31);
  g.box(cream, -2.57, 4.39, 6.69, 5.96, 2.23, 0.17);
  g.box(red, -3.45, 4.33, 6.51, 0.94, 1.31, 0.076);
  for (let j = 0; j < 3; j++) {
    g.beam(soot, [-5.62, 3.13, 4.41 + j * 0.24], [-4.48 + rng(), 3.31, 3.21 + j * 0.36], 0.058);
  }

  for (let k = 0; k < 18; k++) {
    const x = -5.45 + k * 0.628;
    const h = 0.19 * Math.ceil((1.19 + 1.24 * Math.cos(k * 0.294) + rng() * 0.68) * 5.26);
    g.box(wall, x, h * 0.5 - 0.146, 0.574, 0.632, h + 0.32, 0.469);
    if (k % 3 !== 0) {
      g.box(brick, x + 0.049, h + 0.053, 0.59, 0.492, 0.124, 0.427);
      g.box(tint(brick, 0.63), x - 0.031, h + 0.208, 0.56, 0.401, 0.131, 0.304);
    }
    if (k > 12) g.box(tint(wall, 0.881), x, 5.967 + Math.sin(k * 8) * 0.3, 7.072, 0.644, 1.361, 0.45);
  }
  g.demolitionMark(-4.22, 1.484, 0.327);
  for (let k = 0; k < 4; k++) {
    const x = 3.284 + k * 0.563;
    g.pipe(
      rust,
      [
        [x, 5.422, 7.121],
        [x, 6.61 + rng() * 0.22, 7.09],
        [x + 0.338, 7.44 + rng(), 6.628],
      ],
      0.03,
      4,
    );
  }
  for (let i = 0; i < 35; i++) {
    const x = rng() * 10.46 - 5.23,
      z = 1.33 + rng() * 3.04;
    const a = 0.11 + rng() * 0.64;
    g.beam(i % 3 ? brick : step, [x, 0.116, z], [x + a, 0.119 + rng() * 0.34, z + 0.296], a * 0.69, a * 0.38);
  }
  g.beam(zinc, [3.21, 0.146, 2.26], [5.68, 4.611, 6.766], 0.96, 0.155);
  return g;
}

export function weeds() {
  const g = new Building(),
    rng = random(4956);
  const leaf: Tint = [0.35, 0.379, 0.159];
  for (let i = 0; i < 21; i++) {
    const x = 4.41 * (rng() - 0.5),
      z = rng() * 0.732;
    const h = 0.19 + rng() * 0.58;
    for (let j = 0; j < 7; j++) {
      const tip: Vertex = [x + 0.29 * Math.cos(j), h * (0.62 + 0.46 * rng()), z + 0.25 * Math.sin(j)];
      g.triangle(tint(leaf, 0.84 + rng() * 0.45), [x - 0.056, -0.056, z], [x + 0.07, -0.056, z], tip, 0.58, 1.37);
    }
  }
  return g;
}

// A boxy cream-and-teal minibus, or a short delivery van on the same chassis.
export function van(long: boolean) {
  const g = new Building();
  const half = long ? 3.68 : 2.065,
    wide = long ? 1.112 : 0.894,
    h = long ? 2.81 : 2.046;
  const belt = long ? jade : tint(cream, 0.84);
  const w = half * 2,
    d = wide * 2;
  g.box(shadow, 0, 0.56, 0, w - 0.29, 0.288, d - 0.24);
  g.soft(belt, 0, 0.928, 0, w, 1.058, d, 0.16, 12, 6);
  g.soft(tint(cream, 0.86), 0, (h + 1.29) / 2, 0, w - 0.112, h - 1.23, d - 0.111, 0.21, 12, 5);
  g.box(tint(zinc, 0.84), 0, h - 0.042, 0, w + 0.014, 0.081, d + 0.009);
  g.box(tint(cream, 0.67), 0, h + 0.052, 0, w - 0.31, 0.144, d - 0.279);
  const glass: Tint = [0.079, 0.119, 0.129, 4];
  for (const side of [-1, 1]) {
    const z = (wide - 0.027) * side;
    const n = long ? 7 : 4;
    const pitch = (w - 0.31) / n;
    g.box(long ? cream : red, 0, 1.189, side * wide, w - 0.25, 0.09, 0.03);
    for (let j = 0; j < n; j++) {
      if (!long && j === 1) continue;
      const x = -half + 0.16 + (j + 0.5) * pitch;
      g.box(soot, x, (h + 1.236) * 0.5, z, pitch - 0.096, h - 1.49, 0.089);
      g.box(glass, x, (h + 1.236) * 0.5, z + side * 0.056, pitch - 0.17, h - 1.599, 0.03);
      if (long) {
        g.box(zinc, x, 2.221, z + side * 0.086, pitch - 0.177, 0.046, 0.043);
        if (j % 2) g.box(cream, x - 0.273, 1.931, z + side * 0.085, 0.218, 1.01, 0.038);
      }
    }

    for (const sign of [-1, 1]) {
      const x = sign * (half - (long ? 1.49 : 0.773)),
        r = long ? 0.463 : 0.331;
      g.disc(soot, [x, r + 0.08, z], r, 0.213, "z", 16);
      g.disc(zinc, [x, r + 0.08, z + side * 0.126], r * 0.639, 0.088, "z", 12);
      g.disc(rust, [x, r + 0.08, z + side * 0.18], r * 0.336, 0.087, "z", 8);
      g.box(sign === 1 ? cream : red, sign * (half + 0.013), 0.905, side * wide * 0.69, 0.095, 0.196, 0.346);
    }
    const a = side * half;
    g.box(slate, a, 0.595, 0, 0.173, 0.179, d + 0.11);
    g.box(glass, a, (h + 1.179) * 0.5, 0, 0.06, h - 1.567, d - 0.295);
    g.box(zinc, a, 0.884, 0, 0.071, 0.302, d * 0.491);
    g.box(jade, a + side * 0.051, 0.918, 0, 0.063, 0.17, 0.455);
    g.box(slate, half - 0.187, 1.811, side * (wide + 0.117), 0.153, 0.262, 0.146);
    g.beam(soot, [half - 0.277, 1.565, z], [half - 0.187, 1.892, side * (wide + 0.13)], 0.047);
  }
  if (long) {
    g.box(soot, half + 0.016, h - 0.238, 0, 0.064, 0.352, 1.72);
    g.sign(51, half + 0.052, h - 0.238, 0, 1.622, 0.287, true, -Math.PI * 0.5);
    g.box(zinc, -0.548, h + 0.185, 0, 1.437, 0.191, 1.191);
  }
  return g;
}
