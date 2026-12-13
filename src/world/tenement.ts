import type { Scene, ShaderMaterial } from "../babylon";
import { Props, brass, blue, chalk, iron, ivory, oak, steel, warm } from "./props";
import { Finish, type Tint, type Vertex } from "./sceneryMesh";

const putty: Tint = [0.524, 0.481, 0.446];
const recessed: Tint = [0.194, 0.168, 0.194];
const plaster: Tint = [0.743, 0.682, 0.566];
const pane: Tint = [0.12, 0.204, 0.239, Finish.enamel];
const mint: Tint = [0.516, 0.658, 0.576, Finish.enamel];
const red: Tint = [0.585, 0.176, 0.144, Finish.enamel];
const dusk: Tint = [0.87, 0.523, 0.286, Finish.lamp];

/** The insulators meet the ends. Only the middle sags. */
function wire(g: Props, a: Vertex, b: Vertex, sag: number) {
  let prev = a;
  for (let j = 1; j <= 9; j++) {
    const u = j / 9;
    const next: Vertex = [
      a[0] + (b[0] - a[0]) * u,
      a[1] + (b[1] - a[1]) * u - 4 * u * (1 - u) * sag,
      a[2] + (b[2] - a[2]) * u,
    ];
    g.beam(iron, prev, next, 0.048);
    prev = next;
  }
}

/** One open gallery of a walk-up, including the underside visible when
 * driving past. A different flat in each strip is still occupied. */
function gallery(g: Props, x: number, y: number, z: number, index: number) {
  const door = index % 2 ? blue : red;
  const paint = index % 3 ? plaster : mint;
  g.box(putty, x, y, z, 21.47, 0.38, 7.94);
  g.box(chalk, x, y + 0.064, z - 3.961, 21.56, 0.22, 0.14);
  g.box(paint, x, y + 1.93, z + 0.67, 20.93, 3.51, 5.31);
  g.box(recessed, x, y + 3.47, z - 2.19, 20.89, 0.33, 0.47);
  g.box(putty, x, y + 3.72, z, 21.38, 0.217, 7.77);
  g.box(chalk, x, y + 3.73, z - 3.88, 21.46, 0.29, 0.129);
  g.box(iron, x, y + 1.32, z - 3.823, 21.12, 0.079, 0.08);
  g.box(iron, x, y + 0.373, z - 3.823, 21.12, 0.05, 0.076);
  for (let j = -24; j <= 24; j++) {
    g.box(j % 6 ? steel : iron, x + j * 0.436, y + 0.831, z - 3.82, j % 6 ? 0.035 : 0.071, 1.026, 0.063);
  }

  for (const j of [-2, -1, 0, 1, 2]) {
    const u = x + j * 4.16;
    const lit = j === index - 2 || (j === 2 && index === 1);
    const frame = u + 0.68;
    g.box(recessed, u - 1.32, y + 1.43, z - 2, 1.235, 2.524, 0.152);
    g.box(door, u - 1.32, y + 1.432, z - 2.068, 1.088, 2.372, 0.08);
    g.box(brass, u - 0.949, y + 1.332, z - 2.145, 0.161, 0.119, 0.104);
    g.box(ivory, frame, y + 1.962, z - 2.01, 2.269, 1.878, 0.192);
    g.box(lit ? dusk : pane, frame, y + 1.955, z - 2.111, 2.102, 1.703, 0.061);
    g.box(chalk, frame, y + 1.957, z - 2.167, 0.066, 1.789, 0.095);
    g.box(chalk, frame, y + 2.425, z - 2.165, 2.205, 0.073, 0.091);
    g.box(chalk, frame, y + 0.995, z - 2.149, 2.411, 0.14, 0.397);
    // Warm kitchen light next to a cold strip light. Curtains are pulled
    // to a different height, including on the rear facade.
    g.box(lit ? warm : putty, frame, y + 2.421, z - 2.151, 2.137, j % 2 ? 0.431 : 0.79, 0.016);

    g.box(ivory, u, y + 1.91, z + 3.354, 2.81, 2.04, 0.134);
    g.box(j === -1 ? warm : pane, u, y + 1.93, z + 3.429, 2.63, 1.85, 0.062);
    g.box(chalk, u, y + 1.916, z + 3.491, 0.089, 1.994, 0.14);
    g.box(putty, u, y - 0.27, z, 0.174, 0.188, 7.83);
    g.box(iron, u, y + 3.506, z - 3.011, 1.69, 0.147, 0.41);
    g.box(warm, u, y + 3.399, z - 3.011, 1.613, 0.077, 0.289);
    if (j % 2 === 0) {
      g.box(chalk, frame, y + 0.618, z - 2.34, 1.265, 0.763, 0.716);
      g.disc(iron, [frame - 0.163, y + 0.615, z - 2.713], 0.291, 0.078, "z", 10);
      for (let k = -2; k <= 2; k++) g.box(steel, frame - 0.163, y + 0.614 + k * 0.097, z - 2.758, 0.591, 0.028, 0.035);
    }
  }

  for (const s of [-1, 1]) {
    g.box(putty, x + s * 10.309, y + 1.956, z - 2.78, 0.312, 3.46, 1.883);
    g.box(iron, x + s * 10.53, y + 1.88, z + 1.747, 0.132, 3.76, 0.145);
    g.box(mint, x + s * 10.49, y + 0.654, z + 0.49, 0.137, 0.34, 4.86);
  }
}

/** The gap where the lift shaft should be goes straight through the block.
 * Reuse each batched floor: turning a piece around its long axis is free. */
function apartments(g: Props) {
  gallery(g, 0, 6.92, 0, 0);
  gallery(g, 5.95, 11.48, 0.835, 1);
  const x = 8.58;
  for (const s of [-1, 1]) {
    g.box(putty, x + s * 1.031, 15.904, 1.34, 0.27, 1.437, 1.24);
    g.box(iron, x + s * 1.03, 16.547, 1.34, 0.432, 0.204, 1.62);
  }
  g.turn(
    steel,
    [x, 16.6, 1.34],
    [
      [0, 0],
      [0, 1.69],
      [0.24, 1.83],
      [2.49, 1.83],
      [2.63, 1.61],
      [2.63, 0],
    ],
  );
  for (let j = 0; j < 4; j++) g.disc(iron, [x, 17 + j * 0.586, 1.34], 1.866, 0.069);
  g.pipe(
    steel,
    [
      [x, 19.19, 1.34],
      [x, 19.52, 1.34],
      [x - 1.88, 19.52, 1.34],
      [x - 2.063, 19.31, 1.34],
      [x - 2.063, 15.18, 1.34],
    ],
    0.096,
    6,
  );

  // A line from a real wooden pole to an apartment hanging in mid-air.
  for (let i = 0; i < 2; i++) {
    const u = -14.317 - i * 2.91;
    const z = -5.35 + i * 20;
    const y = 9.71 - i * 1.66;
    g.box(oak, u, y / 2, z, 0.253, y, 0.263);
    g.box(iron, u, y - 0.47, z, 3.224, 0.222, 0.247);
    g.box(iron, u, 1.247, z, 0.29, 0.29, 0.29);
    for (const d of [-1, 1]) {
      g.beam(steel, [u, y - 1.36, z], [u + d * 1.12, y - 0.43, z], 0.085);
      g.box(ivory, u + d * 1.26, y - 0.27, z, 0.204, 0.263, 0.235);
      if (i === 0) wire(g, [u + d * 1.26, y - 0.157, z], [u - 2.91 + d * 1.26, y - 1.817, z + 20], 2.92);
      else wire(g, [u + d * 1.26, y - 0.157, z], [-9.96, 10.385, d * 1.562], 1.382);
    }
  }
}

export function tenement(scene: Scene, surface: ShaderMaterial) {
  const g = new Props();
  apartments(g);
  const block = g.mesh(scene, "apartments.proto", surface);
  const echo = new Props();
  gallery(echo, 0, 0, 0, 3);
  const floor = echo.mesh(scene, "floor.proto", surface);
  block.isVisible = floor.isVisible = false;
  return { block, floor };
}
