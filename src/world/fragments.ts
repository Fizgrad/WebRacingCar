import { TransformNode, type ShaderMaterial } from "../babylon";
import { Props, blue, blush, brass, chalk, iron, ivory, oak, rubber, steel, warm } from "./props";
import type { Tint } from "./sceneryMesh";

/** Same built-up moulding for a house-sized doorway or a motorway mirage.
 * Leave an actual opening: no bright sheets across the driver's sightline. */
export function doorway(
  parent: TransformNode,
  surface: ShaderMaterial,
  width: number,
  height: number,
  dark = false,
  glass?: ShaderMaterial,
) {
  const g = new Props();
  const w = width / 2,
    r = width > 6 ? 0.48 : 0.32;
  for (const d of [-1, 1]) {
    const x = d * (w + r * 0.5);
    g.box(chalk, x, height / 2, 0, r, height, 0.529);
    g.box(iron, x, 0.2, 0, r + 0.171, 0.4, 0.68);
    g.box(brass, x, 0.454, 0, r + 0.127, 0.079, 0.643);
    for (const z of [-0.292, 0.292]) {
      g.box(ivory, x, height / 2, z, r * 0.82, height, 0.103);
      g.box(brass, x + d * r * 0.121, height / 2, z * 1.208, 0.042, height, 0.028);
    }
    g.box(chalk, x, height - 0.29, 0, r * 1.29, 0.217, 0.699);
    g.box(warm, d * (w + 0.017), height * 0.5, 0, 0.053, height - 0.837, 0.178);
  }
  g.box(iron, 0, height - 0.062, 0, width + r * 2.23, 0.319, 0.716);
  g.box(chalk, 0, height + 0.024, 0, width + r * 2.78, 0.204, 0.794);
  g.box(brass, 0, height + 0.159, 0, width + r * 2.85, 0.083, 0.821);
  g.box(warm, 0, height - 0.244, 0, width, 0.063, 0.332);
  if (dark) g.box(rubber, 0, height * 0.5, 0, width, height, 0.055);
  if (glass) {
    const pane = new Props();
    pane.quad(blue, [-w, 0, 0], [w, 0, 0], [w, height, 0], [-w, height, 0]);
    pane.mesh(parent.getScene(), parent.name + ".veil", glass).parent = parent;
  }
  g.mesh(parent.getScene(), parent.name + ".casing", surface).parent = parent;
}

export function stairway(parent: TransformNode, surface: ShaderMaterial, broken: boolean, side = 1) {
  const g = new Props();
  const count = broken ? 10 : 13;
  const tread: Tint = [0.573, 0.519, 0.615];
  for (let i = 0; i < count; i++) {
    const slipped = broken && i >= 3 && i <= 5;
    const x = broken ? (slipped ? -2.75 : i > 5 ? 0.94 : 0) * side : 0;
    const y = 0.535 * i,
      z = 1.155 * i;
    g.box(tread, x, y, z, 4.48, 0.385, 1.175);
    g.box(chalk, x, y + 0.146, z - 0.553, 4.55, 0.148, 0.173);
    g.box(slipped ? blush : brass, x, y + 0.21, z - 0.367, 4.296, 0.041, 0.051);
    g.box(iron, x, y - 0.215, z + 0.276, 4.12, 0.063, 0.46);
    for (const d of [-1, 1]) {
      const u = x + d * 2.053;
      g.box(iron, u, y + 0.926, z, 0.083, 1.575, 0.081);
      g.box(steel, u, y + 0.291, z, 0.18, 0.191, 0.18);
      for (const h of [0.98, 1.757]) {
        g.beam(
          h > 1 ? brass : iron,
          [u, y + h - 0.264, z - 0.577],
          [u, y + h + 0.264, z + 0.577],
          h > 1 ? 0.112 : 0.056,
        );
      }
    }
  }
  g.mesh(parent.getScene(), parent.name + ".treads", surface).parent = parent;
}

export function hangingLights(parent: TransformNode, surface: ShaderMaterial) {
  const g = new Props();
  g.box(iron, 0, 10.2, 0, 15, 0.329, 0.434);
  g.box(steel, 0, 10.036, 0, 14.482, 0.029, 0.347);
  for (let i = -1; i <= 1; i++) {
    const x = i * 4.724,
      h = 4.47 - i * 1.53;
    for (const d of [-1, 1]) {
      const u = x + d * 1.14;
      g.pipe(
        iron,
        [
          [u, 10.18, 0],
          [u, h + 0.18, 0],
        ],
        0.044,
        6,
      );
      g.box(steel, u, 9.94, 0, 0.247, 0.227, 0.297);
    }
    g.box(iron, x, h + 0.134, 0, 3.578, 0.24, 1.01);
    g.box(ivory, x, h + 0.014, 0, 3.389, 0.082, 0.876);
    for (const z of [-0.215, 0.215]) g.disc(warm, [x, h - 0.097, z], 0.099, 3.282, "x", 8);
  }
  g.mesh(parent.getScene(), parent.name + ".lamps", surface).parent = parent;
}

export function roomFragment(parent: TransformNode, surface: ShaderMaterial) {
  const g = new Props();
  g.box(chalk, 0, 0, 0, 8.42, 0.291, 6.49);
  g.box(oak, 0, -0.189, 0, 8.301, 0.113, 6.414);
  for (let i = 0; i < 11; i++) {
    g.box(i % 3 ? oak : brass, 0, 0.155, i * 0.57 - 2.89, 8.32, 0.039, 0.551);
  }
  // Four plaster pieces leave an opening through to the mountain range.
  g.box(chalk, 0, 0.83, 3.11, 8.42, 1.44, 0.228);
  g.box(chalk, 0, 4.531, 3.11, 8.42, 0.934, 0.228);
  for (const d of [-1, 1]) {
    g.box(chalk, 2.916 * d, 2.8, 3.11, 2.592, 2.54, 0.228);
    g.box(blue, 1.644 * d, 2.8, 3.11, 0.131, 2.616, 0.446);
    g.box(blue, 0, 2.8 + d * 1.246, 3.11, 3.465, 0.16, 0.464);
    g.box(oak, 0, 0.336, d * 3.066, 8.36, 0.291, 0.167);
  }
  g.box(ivory, 0, 2.79, 3.106, 0.117, 2.552, 0.218);
  g.box(ivory, 0, 2.953, 3.106, 3.382, 0.097, 0.197);
  g.box(ivory, 0, 1.526, 2.917, 3.839, 0.134, 0.828);
  g.box(chalk, -4.089, 3.85, 0, 0.254, 5, 6.463);
  g.box(blue, -4.089, 1.448, 0, 0.397, 0.25, 6.487);
  for (let j = 0; j < 10; j++) {
    g.box(ivory, -3.943, 3.83, j * 0.604 - 2.77, 0.054, 4.526, 0.094);
  }
  g.mesh(parent.getScene(), parent.name + ".room", surface).parent = parent;
}

/** Suspended architectural echoes also occur in the distant skyline. */
export function fragment(parent: TransformNode, surface: ShaderMaterial, kind: number, side: number) {
  if (kind === 0) roomFragment(parent, surface);
  else if (kind === 1) stairway(parent, surface, true, side);
  else hangingLights(parent, surface);
}
