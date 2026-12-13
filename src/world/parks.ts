import { TransformNode, type ShaderMaterial } from "../babylon";
import { Props, blue, blush, brass, chalk, iron, ivory, oak, rubber, steel, tau, warm } from "./props";
import { Finish, type Vertex } from "./sceneryMesh";

export interface MotionPart {
  node: TransformNode;
  baseY: number;
  amplitude: number;
  speed: number;
  phase: number;
  rotateX?: boolean;
}

/** The water sits just under the tiled lip; the handrails continue into it. */
export function pool(
  parent: TransformNode,
  surface: ShaderMaterial,
  water: ShaderMaterial,
  side: number,
  ordinal: number,
): MotionPart[] {
  const scene = parent.getScene();
  const basin = new TransformNode(`memory.pool.${ordinal}`, scene);
  basin.parent = parent;
  basin.position.x = side * 17;
  const g = new Props();
  const sheet = new Props();
  sheet.quad([0, 0.95, 0], [-6, 0.5, -9], [-6, 0.5, 9], [6, 0.5, 9], [6, 0.5, -9]);
  sheet.mesh(scene, basin.name + ".water", water).parent = basin;
  for (const d of [-1, 1]) {
    g.box(chalk, 6.3 * d, 0.265, 0, 0.66, 0.53, 19.26);
    g.box(chalk, 0, 0.265, 9.3 * d, 12, 0.53, 0.66);
    for (let i = 0; i < 32; i++) {
      const tint = i % 3 ? blue : ([0.35, 0.69, 0.73, Finish.enamel] as const);
      g.box(tint, 6.639 * d, 0.385, i * 0.6 - 9.3, 0.047, 0.19, 0.58);
      g.box(ivory, 6.3 * d, 0.574, i * 0.6 - 9.3, 0.786, 0.098, 0.586);
      if (i >= 20) continue;
      g.box(tint, i * 0.6 - 5.7, 0.385, 9.639 * d, 0.58, 0.19, 0.047);
      g.box(ivory, i * 0.6 - 5.7, 0.574, 9.3 * d, 0.586, 0.098, 0.786);
    }
  }
  for (const d of [-1, 1]) {
    const z = -2.7 + d * 0.58;
    g.pipe(
      steel,
      [
        [6.28, 0.58, z],
        [6.28, 1.38, z],
        [6.16, 1.53, z],
        [5.96, 1.59, z],
        [5.71, 1.57, z],
        [5.5, 1.44, z],
        [5.44, 1.21, z],
        [5.44, 0.38, z],
      ],
      0.064,
    );
    g.disc(steel, [6.28, 0.643, z], 0.14, 0.07);
    g.box(blue, d * 0.51, 0.99, -9.32, 0.14, 0.74, 0.45);
    g.beam(steel, [d * 0.51, 1.33, -8.56], [d * 0.51, 0.64, -9.36], 0.09);
  }
  g.box(steel, 5.44, 0.72, -2.7, 0.26, 0.07, 1.16);
  g.soft(blush, 0, 1.389, -7.45, 1.45, 0.151, 4.63);
  for (let j = 0; j < 6; j++) g.box(ivory, 0, 1.47, -5.4 - j * 0.18, 1.29, 0.02, 0.039);
  g.mesh(scene, basin.name + ".deck", surface).parent = basin;
  const ring = new Props();
  // Alternating canvas bands on a drifting life ring.
  const at = (i: number, j: number): Vertex => {
    const a = (tau * i) / 32,
      b = (tau * j) / 10,
      r = 0.81 + 0.22 * Math.cos(b);
    return [r * Math.sin(a), 0.23 * Math.sin(b), r * Math.cos(a)];
  };
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < 10; j++) {
      ring.quad(
        i % 8 < 2 ? ivory : blush,
        at(i, j),
        at(i, j + 1),
        at(i + 1, j + 1),
        at(i + 1, j),
        0.96 + 0.053 * Math.sin((tau * j) / 10),
      );
    }
  }
  const float = ring.mesh(scene, basin.name + ".buoy", surface);
  float.parent = basin;
  float.position.set(side * 1.5, 0.56, 1.89);
  float.rotation.z = -0.095;
  return [{ node: float, baseY: 0.56, amplitude: 0.038, speed: 0.65, phase: ordinal * 0.8 }];
}

export function playground(
  parent: TransformNode,
  surface: ShaderMaterial,
  side: number,
  ordinal: number,
): MotionPart[] {
  const scene = parent.getScene();
  const frame = new TransformNode(`memory.play.${ordinal}`, scene);
  frame.position.x = side * 15;
  frame.rotation.y = side * 0.61;
  frame.parent = parent;
  const g = new Props();
  const motions: MotionPart[] = [];
  g.disc(blush, [0, 4.47, 0], 0.115, 7.37, "x", 12);
  for (const d of [-1, 1]) {
    const x = d * 3.24;
    for (const z of [-1.59, 1.59]) {
      g.pipe(
        blue,
        [
          [x, 0.07, z],
          [x, 4.47, 0],
        ],
        0.104,
      );
      g.disc(chalk, [x, 0.103, z], 0.231, 0.242);
      g.pipe(
        blush,
        [
          [x, 0.18, z * 0.972],
          [x, 0.72, z * 0.85],
        ],
        0.117,
      );
    }
    g.pipe(
      blue,
      [
        [x, 1.64, -1.02],
        [x, 1.64, 1.02],
      ],
      0.064,
    );
    g.disc(ivory, [x, 4.47, 0], 0.217, 0.35, "x");
    g.disc(brass, [d * 3.7, 4.47, 0], 0.116, 0.055, "x");
    const seat = new Props();
    const offset = d * 1.49;
    for (const u of [-0.53, 0.53]) {
      g.disc(iron, [offset + u, 4.47, 0], 0.163, 0.159, "x", 10);
      seat.pipe(
        steel,
        [
          [u, 0, 0],
          [u, -3.12, 0],
        ],
        0.027,
        6,
      );
      for (let j = 0; j < 18; j++) {
        seat.box(iron, u, -0.17 * j - 0.09, 0, 0.064, 0.078, 0.061);
      }
      for (const z of [-0.295, 0.295])
        seat.pipe(
          steel,
          [
            [u, -3.06, 0],
            [u, -3.48, z],
          ],
          0.029,
          5,
        );
    }
    seat.soft(blush, 0, -3.48, 0, 1.34, 0.175, 0.713, 0.3, 12, 6);
    seat.box(rubber, 0, -3.571, 0, 1.13, 0.038, 0.591);
    const swing = seat.mesh(scene, frame.name + ".swing." + d, surface);
    swing.position.set(offset, 4.41, 0);
    swing.parent = frame;
    motions.push({
      node: swing,
      baseY: 4.41,
      amplitude: 0.21,
      speed: 0.77,
      phase: ordinal + offset,
      rotateX: true,
    });
  }
  // The pivot, foot rests and both handles are built in the board's pitched frame.
  const board = new Props();
  board.soft(blue, 0, 0, 0, 6.2, 0.221, 0.586);
  g.box(iron, 0, 0.51, 5, 0.253, 1, 0.414);
  g.disc(blush, [0, 1, 5], 0.219, 0.892, "z");
  for (const d of [-1, 1]) {
    board.soft(blush, 2.68 * d, 0.165, 0, 0.845, 0.128, 0.699);
    board.pipe(
      ivory,
      [
        [2 * d, 0.02, -0.21],
        [2 * d, 0.65, -0.21],
        [2 * d, 0.76, -0.13],
        [2 * d, 0.76, 0.13],
        [2 * d, 0.65, 0.21],
        [2 * d, 0.02, 0.21],
      ],
      0.055,
    );
    board.disc(rubber, [2 * d, 0.75, 0], 0.071, 0.84, "z");
  }
  const plank = board.mesh(scene, frame.name + ".seesaw", surface);
  plank.parent = frame;
  plank.position.set(0, 1.1, 5);
  plank.rotation.z = side * 0.19;
  g.mesh(scene, frame.name + ".frame", surface).parent = frame;
  return motions;
}

export function busStop(
  parent: TransformNode,
  surface: ShaderMaterial,
  glass: ShaderMaterial,
  side: number,
  ordinal: number,
): MotionPart[] {
  const scene = parent.getScene();
  const stop = new TransformNode(`memory.bus.${ordinal}`, scene);
  stop.position.x = side * 11.5;
  stop.rotation.y = side * 1.34;
  stop.parent = parent;
  const g = new Props();
  const panes = new Props();
  g.box(chalk, 0, 0.119, 0, 10.82, 0.24, 4.42);
  for (let i = -4; i <= 4; i++) g.box(iron, i * 1.18, 0.241, 0, 0.017, 0.005, 4.4);
  for (const x of [-4, -1, 1, 4]) {
    g.box(iron, x, 1.916, 1.4, 0.127, 3.42, 0.151);
    g.box(steel, x, 0.415, 1.4, 0.223, 0.35, 0.228);
  }
  for (const y of [0.49, 3.42]) g.box(iron, 0, y, 1.4, 8.12, 0.096, 0.153);
  const profile = (x: number, i: number): Vertex => [
    x,
    3.6 + 0.455 * Math.sin((i * Math.PI) / 10),
    1.61 - i * 0.377,
  ];
  for (let i = 0; i < 10; i++) {
    const a = profile(-4.34, i),
      b = profile(4.34, i);
    g.quad(blue, a, b, profile(4.34, i + 1), profile(-4.34, i + 1));
    for (const x of [-4.34, -2, 0, 2, 4.34]) g.beam(steel, profile(x, i), profile(x, i + 1), 0.074, 0.086);
  }
  g.box(blue, 0, 3.455, -2.15, 8.79, 0.309, 0.127);
  g.box(ivory, 0, 3.328, -2.223, 8.72, 0.039, 0.032);
  g.box(warm, 0, 3.76, -0.46, 5, 0.095, 0.23);
  for (const d of [-1, 1]) {
    panes.box(blue, 2.5 * d, 1.93, 1.4, 2.9, 2.87, 0.027);
    panes.box(blue, 4 * d, 1.93, 0.4, 0.027, 2.87, 2);
    g.box(iron, 4 * d, 1.916, -0.6, 0.156, 3.42, 0.151);
    for (const y of [0.49, 3.42]) g.box(iron, 4 * d, y, 0.4, 0.16, 0.1, 2);
    g.beam(iron, [4 * d, 2.81, -0.6], [4 * d, 3.67, -1.83], 0.086);
    g.box(iron, 2.036 * d, 0.573, 0.49, 0.136, 0.651, 0.721);
    g.box(iron, 2.036 * d, 1.19, 0.895, 0.133, 0.96, 0.121);
  }
  for (let j = 0; j < 5; j++) {
    g.box(oak, 0, 0.926, 0.075 + j * 0.177, 5.291, 0.109, 0.148);
    if (j < 3) g.box(oak, 0, 1.26 + j * 0.183, 0.851, 5.291, 0.144, 0.094);
  }
  // An aged timetable with a single lit route and an enamel stop sign.
  g.box(iron, 0, 1.947, 1.4, 2, 2.87, 0.119);
  g.box(ivory, 0, 2.124, 1.318, 1.71, 2.088, 0.058);
  g.box(blush, 0, 3.027, 1.277, 1.706, 0.267, 0.021);
  for (let i = 0; i < 7; i++) {
    g.box(iron, 0, 1.32 + i * 0.207, 1.26, 1.17, 0.027, 0.032);
    g.box(blue, -0.636, 1.32 + i * 0.207, 1.26, 0.095, 0.101, 0.021);
  }
  const x = 4.73 * side;
  g.disc(steel, [x, 2.15, -1.39], 0.075, 4.26);
  g.disc(blush, [x, 4, -1.39], 0.68, 0.12, "z", 28);
  g.disc(ivory, [x, 4, -1.46], 0.571, 0.032, "z", 28);
  g.soft(blue, x, 4, -1.51, 0.592, 0.671, 0.073, 0.28, 12, 6);
  g.box(ivory, x, 4.093, -1.56, 0.48, 0.256, 0.028);
  for (const d of [-1, 1]) {
    g.box(iron, x + 0.181 * d, 3.647, -1.528, 0.114, 0.13, 0.07);
    g.box(warm, x + 0.175 * d, 3.817, -1.569, 0.085, 0.079, 0.028);
  }
  g.mesh(scene, stop.name + ".shelter", surface).parent = stop;
  panes.mesh(scene, stop.name + ".glass", glass).parent = stop;
  return [];
}
