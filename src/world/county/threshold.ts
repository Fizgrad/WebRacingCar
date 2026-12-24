import { Building, streetNames } from "./signs";
import { amber, cream, jade, pane, plaster, red, rust, shadow, slate, soot, step, tile, tube, zinc } from "./palette";
import type { Vertex } from "../sceneryMesh";

/** Guide boards sit on the two bridge barriers. Local +X is the left
 * turn as seen through the windscreen. */
export function directionBoard(half: number, left: string, right: string) {
  const g = new Building();
  g.box(zinc, 0, 6.61, 0, half * 2 + .9, .27, .36);
  for (const side of [1, -1]) {
    g.box(zinc, side * (half + .36), 3.41, 0, .22, 6.8, .28);
    const id = streetNames.indexOf(side === 1 ? left : right);
    const x = side * 3.65;
    g.box(slate, x, 6.64, -.18, 6.92, 2.38, .23);
    g.box(jade, x, 6.64, -.32, 6.77, 2.22, .12);
    g.sign(40 + id, .82 * x, 6.64, -.404, 5.11, 2.04);
    g.box(tile, side * 5.86, 6.64, -.425, 1.32, .16, .048);
    for (const v of [1, -1]) {
      g.beam(tile, [side * 6.47, 6.64, -.425], [side * 5.92, 6.64 + v * .52, -.425], .16, .051);
    }
  }
  return g;
}

/** The old gate is a real over-road span. Even its deepest sag is above
 * a 5 m opening. The pillars are placed independently on the pavements. */
export function gantry(width: number, kind: number) {
  const g = new Building();
  const w = width * 0.5;
  if (kind === 0) {
    for (const y of [5.81, 7.83]) g.box(jade, 0, y, 0, width + 0.44, 0.187, 0.32);
    for (let i = 0; i < 18; i++) {
      const a = (i * width) / 18 - w;
      g.beam(slate, [a, 5.82, 0], [a + width / 18, 7.83, 0], 0.084);
    }
    g.box(slate, 0, 6.819, -0.288, width * 0.693, 2.133, 0.224);
    g.sign(50, 0, 6.819, -0.419, width * 0.684, 2.05, true);
    for (const a of [-1, 1]) {
      g.box(red, w * a * 0.838, 6.78, -0.181, 1.345, 1.81, 0.124);
      g.box(zinc, w * a * 0.838, 6.92, -0.265, 0.14, 1.17, 0.074);
      g.box(zinc, w * a * 0.838, 7.25, -0.268, 0.779, 0.141, 0.071);
    }
  } else if (kind === 1) {
    for (const h of [5.34, 8.698]) g.box(step, 0, h, 0, width + 0.77, 0.296, 2.93);
    g.box(plaster, 0, 5.83, 0, width, 0.863, 2.853);
    g.box(soot, 0, 7.421, 0, width, 2.288, 2.594);

    for (let j = 0; j < 10; j++) {
      const x = -w + ((j + 0.5) * width) / 10;
      g.box(j === 5 ? amber : pane, x, 7.376, 0, width * 0.098, 2.19, 2.71);
      g.box(cream, x + width * 0.049, 7.376, 0, 0.087, 2.19, 2.84);
    }
    for (const s of [-1, 1]) {
      g.box(jade, 0, 6.103, s * 1.431, width, 0.129, 0.073);
      g.box(zinc, 0, 7.85, s * 1.371, width, 0.066, 0.091);
    }
  } else {
    // The festival ended long ago. A few lanterns still burn.
    for (let k = 0; k < 3; k++) {
      const cable: Vertex[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16,
          x = (t - 0.5) * width,
          y = 7.91 - 3.67 * t * (1 - t),
          z = 4.11 * k;
        cable.push([x, y, z]);
        if (i % 2 === 0 || (k === 1 && i === 5)) continue;
        g.box(shadow, x, y - 0.16, z, 0.031, 0.372, 0.032);
        g.soft((i + k) % 3 ? red : amber, x, y - 0.54, z, 0.494, 0.532, 0.492, 0.786, 10, 6);
        g.disc(rust, [x, y - 0.808, z], 0.14, 0.08, "y", 8);
        g.box(red, x, y - 0.953, z, 0.043, 0.261, 0.045);
      }
      g.pipe(soot, cable, 0.023, 5);
    }
    for (const d of [-1, 1]) g.box(zinc, w * d, 7.907, 4.16, 0.071, 0.086, 8.42);
  }
  return g;
}

export function column() {
  const g = new Building();
  g.box(step, 0, 0.41, 0, 0.81, 1.46, 0.92);
  g.box(plaster, 0, 4.48, 0, 0.467, 7.25, 0.625);
  g.box(jade, 0, 1.254, 0, 0.64, 0.34, 0.842);
  for (let i = 0; i < 4; i++) g.box(i % 2 ? cream : soot, 0, 0.211 + i * 0.238, -0.475, 0.737, 0.198, 0.038);
  return g;
}

/** A second, unoccupied floor where the demolition crew stopped. */
export function lostFloor() {
  const g = new Building();
  g.box(plaster, 0, 0, 0, 9.76, 0.281, 4.2);
  g.box(jade, 0, 0.293, -1.942, 9.81, 0.646, 0.162);
  g.box(plaster, 0, 1.631, 1.982, 9.76, 3.051, 0.472);
  g.box(step, 0, 3.231, 0, 10.11, 0.26, 4.388);
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.888;
    g.box(soot, x, 1.596, 1.716, 1.59, 2.2, 0.19);
    g.box(i === 0 ? tube : amber, x, 1.61, 1.562, 1.48, 2.064, 0.162);
    g.box(cream, x, 1.65, 1.474, 0.078, 2.093, 0.084);
    g.box(zinc, x + 0.962, 1.771, -1.816, 0.074, 2.93, 0.077);
  }
  for (let i = 0; i < 25; i++) g.box(rust, -4.52 + i * 0.381, 0.797, -2, 0.041, 0.918, 0.062);
  g.box(slate, 0, 1.212, -2, 9.78, 0.081, 0.081);
  return g;
}
