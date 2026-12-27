import { Building } from "./signs";
import {
  amber,
  brick,
  cream,
  jade,
  pane,
  plaster,
  random,
  red,
  rust,
  shadow,
  slate,
  soot,
  step,
  tile,
  tint,
  tube,
  zinc,
} from "./palette";
import type { Tint } from "../sceneryMesh";

const walls = [
  tile,
  plaster,
  brick,
  tint(tile, 0.81),
  tint(plaster, 1.12),
  tint(cream, 0.84),
  tint(jade, 1.21),
  tint(brick, 0.82),
];
const canopies = [red, jade, slate, rust, cream];
const dark: Tint = [0.121, 0.151, 0.158];
const blind: Tint = [0.382, 0.358, 0.297];
// The projecting lightbox advertises the same trade as the fascia.
const blades = new Map([
  [1, 58],
  [2, 62],
  [5, 59],
  [6, 61],
  [7, 60],
  [9, 62],
  [12, 60],
  [15, 57],
  [20, 62],
  [24, 56],
  [26, 60],
  [27, 62],
  [29, 60],
]);

export function cooling(g: Building, x: number, y: number) {
  g.box(step, x, y - 0.34, -0.35, 0.98, 0.084, 0.53);
  g.box(cream, x, y, -0.4, 0.92, 0.59, 0.43);
  g.disc(slate, [x - 0.127, y, -0.625], 0.232, 0.057, "z", 12);
  for (let k = -2; k <= 2; k++) g.box(zinc, x - 0.127, y + 0.074 * k, -0.663, 0.39 - 0.024 * k * k, 0.019, 0.033);
  g.box(jade, x + 0.28, y + 0.14, -0.629, 0.17, 0.059, 0.025);
  g.pipe(
    soot,
    [
      [x + 0.42, y - 0.15, -0.34],
      [x + 0.63, y - 0.3, -0.33],
      [x + 0.68, y - 0.91, -0.197],
      [x + 0.76, y - 1.32, -0.16],
    ],
    0.033,
    5,
  );
}

function sash(g: Building, x: number, y: number, r: number, bars: boolean, near: boolean, z = -0.05) {
  g.box(dark, x, y, z, 1.83, 1.84, 0.131);
  const glass = r < 0.104 ? (r < 0.062 ? amber : tube) : r < 0.31 ? blind : pane;

  const kind = bars && r <= 0.938 ? "barred" : "window";
  g.panel(kind, glass, x, y, z - 0.115, 1.67, 1.66);
  g.box(tint(step, 1.23), x, y - 0.95, z - 0.059, 2.09, 0.112, 0.34);
  if (r > 0.19 && r < 0.6) g.box(tint(cream, 0.38 + 0.75 * r), x - 0.48, y - 0.17, z - 0.132, 0.66, 1.21, 0.026);
  if (r > 0.938) {
    for (const j of [-1, 1])
      g.beam(rust, [x - 0.94, y + j * 0.52, z - 0.19], [x + 0.95, y + j * 0.19, z - 0.19], 0.184, 0.053);
  } else if (bars && near) {
    for (const k of [-1, 1]) g.box(slate, x, y + k * 0.82, z - 0.36, 1.89, 0.057, 0.064);
    g.box(slate, x, y - 0.931, z - 0.227, 1.94, 0.058, 0.43);
  }
}

function awning(g: Building, x: number, w: number, color: Tint, striped: boolean) {
  const stripes = striped ? 14 : 1;
  const sag = striped ? 0.16 : 0.06;
  for (let j = 0; j < stripes; j++) {
    const u = x - w / 2 + (j * w) / stripes,
      v = u + w / stripes;
    const paint = j % 2 ? tint(cream, 0.94) : color;
    const edge = (p: number) => 2.83 - sag * Math.cos(((p - x) * 3) / w);

    g.quad(paint, [u, 3.18, -0.18], [v, 3.18, -0.18], [v, edge(v), -1.52], [u, edge(u), -1.52]);
    g.quad(paint, [u, edge(u), -1.52], [v, edge(v), -1.52], [v, edge(v) - 0.21, -1.52], [u, edge(u) - 0.21, -1.52], 0.83);
  }
  for (const d of [-1, 1]) {
    const a = x + d * (w / 2 - 0.15);
    g.beam(rust, [a, 1.91, -0.14], [a, 2.72, -1.45], 0.058);
  }
}

export function shop(g: Building, x: number, w: number, sign: number, near: boolean, variant: number, detailed = false) {
  const shutter = sign % 3 === 1 || variant === 1;
  g.box(slate, x, 1.64, -0.064, w - 0.21, 3.21, 0.27);
  g.box(shadow, x, 1.58, -0.194, w - 0.42, 3.03, 0.087);
  g.box(step, x, 0.13, -0.42, w - 0.45, 0.26, 0.819);
  if (shutter) g.panel("shutter", tint(zinc, 0.63), x, 1.64, -0.285, w - 0.55, 2.69);
  else g.box(pane, x, 1.64, -0.244, w - 0.55, 2.69, 0.083);
  g.box(soot, x, 3.84, -0.241, w - 0.032, 1.222, 0.492);
  g.sign(sign, x, 3.84, -0.5, w - 0.093, 1.09, sign % 3 === 0 || sign === 0);
  if (!shutter && detailed) {
    g.box(slate,x,2.763,-.327,w-.494,.493,.08);
    for (let k=-2;k<=2;k++) {
      g.box(pane,x+k*1.023,2.77,-.381,.963,.367,.049);
    }
  } else if (!shutter) {
    g.box(shadow, x + 0.67, 1.45, -0.282, 1.37, 2.39, 0.083);
    g.box(tint(pane, 1.41), x + 0.67, 1.52, -0.33, 1.24, 2.04, 0.039);
    g.box(cream, x, 2.52, -0.36, w - 0.46, 0.087, 0.072);

    g.box(jade, x, 0.51, -0.319, w - 0.68, 0.564, 0.103);
    for (let i = -2; i <= 2; i++) g.box(zinc, x + i * w * 0.217, 1.63, -0.335, 0.055, 2.78, 0.043);
    if (near) {
      g.box(cream, x + 0.25, 1.21, -0.39, 0.052, 0.45, 0.07);
      for (const d of [-1, 1]) g.box(red, x + 0.66 + d * 0.77, 1.54, -0.391, 0.145, 2.27, 0.018);
    }
  } else {
    g.box(shadow, x, 0.316, -0.32, w - 0.553, 0.088, 0.088);
    if (variant === 1) g.sign(55, x - 0.3, 1.67, -0.322, 1.21, 0.43);
  }
  if (!detailed && (variant === 2 || variant === 4)) awning(g, x, w - 0.21, canopies[sign % 5], variant === 2);
  else g.box(tint(cream, 0.77), x, 3.18, -0.24, w - 0.173, 0.119, 0.74);

  const blade = blades.get(sign);
  if (blade !== undefined && (variant !== 1 || sign === 6)) {
    const px = x - w / 2 + 0.22;
    g.box(soot, px, 4.51, -1.02, 0.29, 2.73, 1.051);
    for (const d of [-1, 1]) {
      g.sign(blade, px + d * 0.172, 4.51, -1.02, 0.97, 2.59, true, (-d * Math.PI) / 2);
      g.box(rust, px, 4.52 + d * 0.87, -0.345, 0.15, 0.123, 0.73);
    }
  }
  if (near) {
    g.box(sign % 3 === 0 ? tube : cream, x, 3.161, -0.51, w * 0.56, 0.055, 0.081);
    const u = x + w * 0.5 - 0.19;
    g.box(jade, u, 2.41, -0.259, 0.23, 0.159, 0.051);
    for (let j = 0; j < 3; j++) g.box(j % 2 ? red : cream, u, 1.78 - 0.236 * j, -0.27, 0.142, 0.161, 0.02);
  }
}

// Open balconies carry grilles, laundry and the odd aerial, not a flat decal.
export function balcony(g: Building, x: number, y: number, near: boolean, seed: number) {
  g.box(plaster, x, y - 1.23, -0.72, 3.325, 0.193, 1.51);
  g.box(tint(jade, 0.82), x, y - 0.864, -1.39, 3.254, 0.58, 0.17);
  for (const s of [-1, 1]) g.box(slate, x + s * 1.55, y - 0.81, -0.72, 0.142, 0.84, 1.35);
  g.box(zinc, x, y - 0.195, -1.42, 3.33, 0.063, 0.072);
  if (!near) return;
  for (let j = -5; j <= 5; j++) g.box(soot, x + j * 0.29, y - 0.41, -1.42, 0.042, 0.411, 0.047);

  if (seed % 2 === 0) {
    g.box(rust, x, y + 0.88, -1.32, 3.49, 0.04, 0.051);
    for (let i = -1; i <= 1; i++) {
      const u = x + i * 0.89,
        v = 0.55 + (i + 1) * 0.15;
      const cloth = [tint(cream, 1.15), tint(jade, 1.23), red][(i + seed + 1) % 3];
      g.quad(
        cloth,
        [u - 0.31, y + 0.9, -1.32],
        [u + 0.3, y + 0.89, -1.32],
        [u + 0.34, y + 0.93 - v, -1.51],
        [u - 0.29, y + 0.86 - v, -1.56],
      );
    }
  } else {
    g.disc(rust, [x + 0.65, y - 0.115, -1.08], 0.168, 0.376, "y", 7);
    for (let i = 0; i < 6; i++)
      g.triangle(
        [0.15, 0.285, 0.137],
        [x + 0.53, y, -1.1],
        [x + 0.68, y, -1.12],
        [x + 0.53 + 0.385 * Math.sin(i), y + 0.51 + 0.28 * Math.cos(i), -1.18],
        0.68,
        1.22,
      );
  }
}
function roof(g: Building, h: number, w: number, idx: number, near: boolean) {
  g.box(slate, 0, h, 4.4, w + 0.53, 0.26, 9.47);
  g.box(plaster, 0, h + 0.287, -0.083, w + 0.23, 0.429, 0.38);
  if (idx % 3 === 0) {
    g.box(tint(plaster, 0.8), w * 0.21, h + 1, 4.7, 3.7, 2.27, 3.61);
    g.box(step, w * 0.21, h + 2.16, 4.7, 4.22, 0.22, 4.06);
  } else if (idx % 3 === 1) {
    for (const side of [-1, 1]) {
      const v = 4.5 + side * 5;
      g.quad(tint(brick, 0.76), [-w * 0.52, h, v], [w * 0.52, h, v], [w * 0.52, h + 2, 4.5], [-w * 0.52, h + 2, 4.5]);

      const x = w * 0.5 * side;
      g.triangle(plaster, [x, h, -0.5], [x, h, 9.5], [x, h + 2, 4.5]);
    }
  } else {
    g.disc(zinc, [w * 0.238, h + 1.13, 3.15], 1.06, 2.21, "y", 10);
    if (near) for (let j = 0; j < 3; j++) g.disc(slate, [w * 0.238, h + 0.49 + j * 0.58, 3.15], 1.1, 0.09, "y", 10);
  }
  if (idx % 3 !== 1) {
    const x = -w * 0.298;
    g.box(slate, x, h + 1.5, 0.89, 0.074, 3.4, 0.068);
    g.beam(soot, [x - 1.5, h + 2.55, 1.02], [x + 1.5, h + 3.091, 0.69], 0.054);
    for (let k = -2; k <= 2; k++) g.box(slate, x + k * 0.58, h + 2.82 + k * 0.105, 0.85, 0.04, 0.038, 1.24);
  }
}
export const SHOP_WIDTH = 12;
export const SHOP_DEPTH = 9;
export const variants = 16;
export function frontage(idx: number, near: boolean) {
  const g = new Building(),
    rng = random((idx + 8) * 0x78412);
  const w = SHOP_WIDTH,
    floors = [2, 3, 1, 2, 0, 3, 4, 1, 2, 1, 3, 2, 0, 2, 4, 1][idx % variants];
  const h = 4.72 + 3.12 * floors;
  const wall = walls[(idx * 3) % walls.length];
  g.box(wall, 0, h * 0.5 - 0.24, 4.5, w, h + 0.48, 9);
  g.box(tint(step, 0.71), 0, 1.11, 4.5, w + 0.06, 3.29, 9.05);
  g.box(step, 0, 4.534, 4.5, w + 0.21, 0.21, 9.52);
  for (const d of [-1, 1]) {
    shop(g, 3 * d, 5.839, 2 * idx + (d < 0 ? 1 : 0), near, Math.floor(rng() * 5));
  }
  for (let i = 0; i < floors; i++) {
    const y = 6.23 + i * 3.12;
    for (let j = 0; j < 4; j++) {
      const x = (j - 1.5) * 2.83;
      const r = rng();
      sash(g, x, y, r, idx % 3 === 0 || i === 0, near);
      if (j === (idx % 2 ? 2 : 1) && idx % 4 !== 1) balcony(g, x, y, near, idx + i);
      else if (r > 0.6 && near) cooling(g, x - 0.14, y - 1.358);
      g.box(r > 0.78 ? blind : pane, x, y, 9.025, 1.69, 1.75, 0.084);
    }
    for (const d of [-1, 1]) {
      g.box(slate, d * 6.035, y, 4.7, 0.087, 1.63, 1.094);
      g.box(zinc, d * 6.097, y, 4.7, 0.054, 0.063, 1.04);
    }
    if (idx % 4 !== 2) g.box(tint(wall, 0.76), 0, y + 1.53, -0.034, w, 0.127, 0.177);
  }
  for (const d of [-1, 1]) {
    const x = d * 5.886;
    g.box(idx % 3 ? zinc : rust, x, h * 0.501, -0.214, 0.135, h, 0.155);
    if (near) for (let i = 0; i < floors + 1; i++) g.box(slate, x, 1.52 + i * 3.06, -0.214, 0.197, 0.097, 0.19);
  }
  roof(g, h, w, idx, near);
  return g;
}
