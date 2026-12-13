import { Building } from "./signs";
import { tau } from "../props";
import type { Tint, Vertex } from "../sceneryMesh";
import { amber, brick, cream, jade, pane, plaster, random, red, rust, slate, soot, step, tint, zinc } from "./palette";

// Keep each landmark with its neighbourhood, including when a block is
// rebuilt from the other direction. No state grows with the trip length.
export function neighbourhood(index: number, seed: number) {
  const order = [0, 1, 2, 3, 4, 5, 6];
  const round = Math.floor(index / order.length);
  const rng = random(seed ^ Math.imul(0x28d39ac7, round));
  if (round > 0) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  return {
    district: order[index % order.length],
    flip: round > 0 && rng() < 0.5 ? -1 : 1,
    offset: round > 0 ? Math.floor(rng() * 16) : seed >>> 4,
  };
}

// The sloping roofs above the weaving sheds are glazed on just one side.
export function shed(near: boolean) {
  const g = new Building();
  g.box(brick, 0, 2.71, 4.5, 11.94, 6.88, 9);
  g.box(tint(step, 0.81), 0, 0.41, 4.5, 12, 1.94, 9.08);
  for (let k = -1; k <= 1; k++) {
    const x = k * 4;
    g.triangle(brick, [x - 2, 6.12, 0], [x + 2, 6.12, 0], [x + 2, 8.11, 0]);
    g.quad(pane, [x + 2, 6.11, 0], [x + 2, 8.12, 0], [x + 2, 8.12, 9], [x + 2, 6.11, 9]);
    g.quad(
      tint(zinc, 0.74),
      [x - 2.08, 6.15, -0.18],
      [x + 2.09, 8.22, -0.18],
      [x + 2.09, 8.22, 9.15],
      [x - 2.08, 6.15, 9.15],
    );
    g.beam(step, [x - 2.08, 6.16, -0.18], [x + 2.09, 8.22, -0.18], 0.18);
    g.box(step, x - 1.85, 2.71, 0, 0.31, 6.94, 0.46);
    g.box(soot, x, 3.76, -0.09, 3.36, 3.38, 0.29);
    g.panel("factory", k === 1 ? slate : pane, x, 3.76, -0.28, 3.17, 3.19);
    g.box(plaster, x, 2.03, -0.16, 3.53, 0.19, 0.54);

    if (near) {
      for (let i = -2; i <= 2; i++) {
        g.box(soot, x + 2, 7.11, 4.5 + 2.1 * i, 0.071, 2.03, 0.073);
      }
      g.triangle(soot, [x - 0.24, 3.79, -0.297], [x - 0.017, 4.24, -0.297], [x - 0.502, 4.21, -0.297]);
    }
  }
  g.box(slate, 0, 6.017, -0.12, 12.22, 0.192, 0.461);
  for (let k = 0; k < 2; k++) {
    const y = 1.145 + k * 0.46;
    g.disc(k ? zinc : rust, [0, y, -0.411], 0.165, 11.92, "x", 9);
    for (let i = -2; i <= 2; i++) g.disc(soot, [i * 2.5, y, -0.411], 0.192, 0.091, "x", 9);
  }
  return g;
}

// An abandoned morning market: faded cloth, fruit boxes and a bare bulb.
export function stall(kind: number, near: boolean) {
  const g = new Building();
  const canopy = kind ? jade : red;
  g.box(tint(cream, 0.76), 0, 0.828, 0, 3.57, 0.187, 1.41);
  g.box(tint(jade, 0.82), 0, 0.468, 0, 3.4, 0.722, 1.233);
  g.box(rust, 0, 1.39, 0.23, 0.092, 2.76, 0.092);
  const edge = (i: number, h: number): Vertex => [2.19 * Math.sin((tau * i) / 12), h, 1.624 * Math.cos((tau * i) / 12)];
  for (let i = 0; i < 12; i++) {
    const a = edge(i, 2.27),
      b = edge(i + 1, 2.27);
    const cloth = i % 3 === 0 ? cream : canopy;
    g.triangle(cloth, a, b, [0, 2.99, 0.23], 0.81, 1.08);
    g.quad(cloth, a, b, edge(i + 1, 2.061), edge(i, 2.061), 0.85);
    if (near) g.beam(slate, [0, 2.39, 0.23], a, 0.026);
  }
  g.box(soot, 0.92, 2.25, -0.79, 0.024, 0.59, 0.023);
  g.disc(amber, [0.92, 1.94, -0.79], 0.099, 0.168, "y", 7);
  return g;
}

export function crate(kind: number, near: boolean) {
  const g = new Building();
  const faded: Tint = [0.92, 0.64, 0.35];
  const fruit: Tint[] = [tint(red, 1.39), [0.94, 0.493, 0.079], [0.478, 0.69, 0.143]];
  const rng = random(38 + kind);
  const c = fruit[kind];
  g.box(faded, 0, 1.026, 0, 1.021, 0.258, 1.18);
  g.box(tint(c, 0.73), 0, 1.172, 0, 0.947, 0.069, 1.097);

  if (near) {
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        g.soft(
          tint(c, 0.8 + 0.34 * rng()),
          0.298 * j,
          1.22 + 0.053 * rng(),
          k * 0.35,
          0.279,
          0.291,
          0.343,
          0.86,
          6,
          3,
        );
      }
    for (const d of [-1, 1]) g.box(rust, d * 0.482, 1.061, -0.59, 0.054, 0.315, 0.041);
    g.box(cream, -0.19, 1.344, -0.54, 0.33, 0.26, 0.032);
    for (let k = 0; k < 3; k++) g.box(red, -0.25 + k * 0.062, 1.37, -0.56, 0.035, 0.087, 0.017);
  }
  return g;
}

// Sheet metal screening on the fringe of a cleared lot.
export function hoarding(section: number, sheet?: number) {
  const g = new Building();
  for (let panel = -1; panel <= 1; panel++) {
    if (sheet !== undefined && panel !== sheet) continue;
    const i = section * 3 + panel;
    const x = panel * 1.295,
      y = 2.48 - 0.14 * Math.sin(i * 9.8);
    const wall = i === 3 ? rust : tint(jade, 0.91 + 0.14 * Math.cos(i * 12.3));
    g.box(wall, x, y * 0.5 - 0.15, 0, 1.29, y + 0.3, 0.091);
    for (let j = -3; j <= 3; j++) g.box(tint(wall, 0.87), x + j * 0.18, y * 0.5 - 0.15, -0.05, 0.091, y + 0.31, 0.081);
    g.box(slate, x + 0.632, 1.18, 0, 0.092, 2.872, 0.218);
  }
  if (!section && sheet === undefined) {
    g.box(soot, 0, 1.52, -0.12, 3.4, 0.913, 0.072);
    g.sign(52, 0, 1.52, -0.18, 3.35, 0.86);
  } else if (section < 0 && !sheet) g.demolitionMark(.265, 1.59, -0.11);
  return g;
}
