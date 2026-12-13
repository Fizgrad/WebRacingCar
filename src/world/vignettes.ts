import { TransformNode, type ShaderMaterial } from "../babylon";
import { Props, blue, blush, brass, chalk, iron, ivory, oak, rubber, steel, tau, walnut, warm } from "./props";
import { Finish, type Tint, type Vertex } from "./sceneryMesh";
import type { MotionPart } from "./parks";

const linen: Tint = [0.924, 0.827, 0.695, Finish.cloth];
const rose: Tint = [0.733, 0.315, 0.381, Finish.cloth];
const velvet: Tint = [0.327, 0.229, 0.354, Finish.cloth];
const petrol: Tint = [0.065, 0.19, 0.183, Finish.cloth];

function lamp(g: Props, x: number, y: number, z: number, h: number) {
  g.turn(
    brass,
    [x, y, z],
    [
      [0, 0.61],
      [0.09, 0.62],
      [0.2, 0.3],
      [0.31, 0.088],
      [h, 0.077],
      [h + 0.05, 0],
    ],
  );
  g.turn(
    warm,
    [x, y + h, z],
    [
      [-0.56, 1.21],
      [0.83, 0.61],
      [0.83, 0.524],
      [-0.56, 1.121],
    ],
    "y",
    24,
  );
  for (let j = 0; j < 24; j++) {
    const u = Math.cos((j * tau) / 24),
      v = Math.sin((j * tau) / 24);
    g.beam(chalk, [x + u * 1.21, y + h - 0.56, z + v * 1.21], [x + u * 0.61, y + h + 0.83, z + v * 0.61], 0.025);
  }
  g.disc(brass, [x, y + h + 0.858, z], 0.658, 0.056);
}

function bedroom(g: Props) {
  // Recessed legs, stitched channels and a quilt falling over the foot.
  for (const x of [-3.32, 3.32]) {
    for (const z of [-2.12, 2.12]) g.box(walnut, x, 0.37, z, 0.292, 0.74, 0.292);
  }
  g.soft(walnut, 0, 0.79, 0, 8.22, 0.68, 5.39, 0.18);
  g.soft(linen, 0, 1.412, 0, 7.95, 0.85, 5.15, 0.27);
  g.soft(walnut, -3.94, 2.03, 0, 0.48, 3.86, 5.64, 0.2);
  for (let j = -3; j <= 3; j++) g.soft(velvet, -3.65, 2.81, j * 0.741, 0.38, 1.79, 0.731, 0.39, 12, 6);
  for (const z of [-1.17, 1.17]) g.soft(linen, -2.68, 2.095, z, 1.92, 0.78, 2.31, 0.61);
  for (let j = 0; j < 8; j++) {
    const x = -0.813 + j * 0.59;
    g.soft(rose, x, 1.825, 0, 0.78, 0.413, 5.28, 0.52, 12, 6);
    g.soft(rose, x, 1.378, -2.56, 0.678, 1.274, 0.21, 0.32, 12, 6);
  }
  g.soft(linen, -1.137, 2.018, 0, 0.718, 0.232, 5.26);
  g.soft(oak, -2.743, 0.862, -3.86, 2, 1.722, 1.91);
  g.box(walnut, -2.743, 1.276, -4.832, 1.77, 0.632, 0.072);
  g.disc(brass, [-2.74, 1.28, -4.918], 0.125, 0.149, "z");
  lamp(g, -2.735, 1.72, -3.82, 2.32);
  for (const y of [1.16, 4.2, 7.24]) g.box(ivory, 0.32, y, 3.43, 7.82, 0.216, 0.274);
  for (const x of [-3.48, 0.32, 4.12]) g.box(ivory, x, 4.2, 3.43, 0.205, 6.28, 0.285);
  g.box(oak, 0.32, 1.05, 3.43, 8, 0.209, 0.683);
  for (const d of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const at = (k: number, y: number): Vertex => [
        0.32 + d * (2.256 + 0.192 * k + (1 - y) * 0.36),
        0.46 + 7.03 * y + 0.048 * Math.sin(k * 1.5),
        3.01 + 0.173 * Math.cos(k * 2.41) + Math.sin(y * 4.5 + k * 0.14) * 0.17,
      ];
      for (let j = 0; j < 5; j++) {
        g.quad(
          linen,
          at(i, j / 5),
          at(i + 1, j / 5),
          at(i + 1, (j + 1) / 5),
          at(i, (j + 1) / 5),
          0.87 + 0.123 * Math.sin(i * 2.4),
        );
      }
    }
  }
}

function chair(g: Props, x: number, z: number, d: number) {
  for (const s of [-1, 1]) {
    const u = x + s * 0.876;
    g.pipe(
      iron,
      [
        [u, 0.022, z - d * 0.73],
        [u, 1.31, z - d * 0.671],
        [u, 1.32, z + d * 0.611],
        [u, 0.028, z + d * 0.722],
      ],
      0.075,
      6,
    );
    g.pipe(
      iron,
      [
        [u, 1.13, z + d * 0.636],
        [u, 3.36, z + d * 0.942],
      ],
      0.071,
      6,
    );
  }
  g.soft(oak, x, 1.404, z, 2.022, 0.212, 1.77, 0.25, 12, 6);
  g.soft(oak, x, 2.99, z + d * 0.895, 2.069, 0.796, 0.169, 0.299, 12, 6);
}

function classroom(g: Props, parent: TransformNode, material: ShaderMaterial, motions: MotionPart[]) {
  const scene = parent.getScene();
  g.box(walnut, 0, 5, 4.86, 11, 4.87, 0.247);
  g.box(petrol, 0, 5, 4.713, 10.52, 4.42, 0.079);
  g.box(oak, 0, 2.72, 4.54, 11.21, 0.16, 0.589);
  for (let i = 0; i < 6; i++) {
    g.box(chalk, -3.45 + i * 0.371, 2.841, 4.526, 0.226, 0.072, 0.066);
    g.box(chalk, -3.45 + i * 0.52, 5.24, 4.657, 0.049, 1.252, 0.039);
  }
  // Chalk diagram of a road that curves back through its own horizon.
  g.pipe(
    linen,
    Array.from(
      { length: 41 },
      (_, i) => [2.44 + 1.68 * Math.sin((i * tau) / 40), 5 + 0.88 * Math.sin((i * tau) / 20), 4.653] as Vertex,
    ),
    0.028,
    5,
  );
  g.box(linen, -2.12, 5.91, 4.654, 3.063, 0.048, 0.042);
  g.box(linen, -2.12, 4.59, 4.654, 3.063, 0.048, 0.042);
  g.disc(iron, [3.94, 8.55, 4.864], 1.065, 0.267, "z", 32);
  g.disc(ivory, [3.94, 8.55, 4.691], 0.931, 0.144, "z", 32);
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12;
    g.beam(
      iron,
      [3.94 + 0.711 * Math.sin(a), 8.55 + 0.711 * Math.cos(a), 4.594],
      [3.94 + 0.84 * Math.sin(a), 8.55 + 0.84 * Math.cos(a), 4.594],
      0.053,
    );
  }
  g.beam(iron, [3.94, 8.55, 4.555], [3.386, 8.912, 4.555], 0.056);
  g.beam(blush, [3.94, 8.55, 4.491], [4.28, 8.87, 4.491], 0.08);
  for (let i = 0; i < 4; i++) {
    const group = new Props();
    group.soft(oak, 0, 2.48, 0, 3.65, 0.227, 2.13, 0.14, 12, 6);
    group.box(walnut, 0, 2.124, 0, 3.41, 0.506, 1.87);
    for (const x of [-1.45, 1.45]) {
      group.pipe(
        steel,
        [
          [x, 2, -0.741],
          [x, 0.114, -0.78],
          [x, 0.114, 0.78],
          [x, 2, 0.74],
        ],
        0.086,
        6,
      );
    }
    group.box(blue, 0.7, 2.65, 0, 1.186, 0.073, 1.45);
    group.box(linen, 0.72, 2.718, 0, 1.09, 0.054, 1.36);
    chair(group, 0, -2.14, -1);
    const desk = group.mesh(scene, parent.name + ".desk." + i, material);
    desk.parent = parent;
    desk.position.set(((i % 2) - 0.5) * 5.97, 0, 1.72 - Math.floor(i / 2) * 4.63);
    desk.rotation.y = 0.08 * Math.sin(i * 18);
    motions.push({ node: desk, baseY: 0.57 + i * 0.177, amplitude: 0.25, speed: 0.14, phase: i * 1.83 });
  }
  for (const z of [-2.51, 2.51]) {
    g.box(iron, 0, 10, z, 6.24, 0.239, 0.632);
    g.box(warm, 0, 9.827, z, 6.046, 0.148, 0.49);
  }
}

function birthday(g: Props, parent: TransformNode, material: ShaderMaterial, motions: MotionPart[]) {
  for (const d of [-1, 1]) {
    for (const z of [-1.482, 1.482])
      g.turn(
        walnut,
        [d * 3.653, 0, z],
        [
          [0.02, 0.102],
          [0.51, 0.139],
          [1.4, 0.114],
          [2.14, 0.196],
          [2.56, 0.165],
        ],
        "y",
        9,
      );
    chair(g, d * 3.1, -2.723, -1);
    chair(g, d * 2.572, 2.539, 1);
    g.disc(ivory, [2.981 * d, 2.818, 0], 0.726, 0.078);
    g.disc(brass, [3.85 * d, 2.821, 0.32], 0.21, 0.394);
  }
  g.soft(linen, 0, 2.569, 0, 9, 0.379, 3.78, 0.167);
  for (let i = 0; i < 36; i++) {
    const p = (i: number, y: number): Vertex => [
      -4.51 + i * 0.25,
      y,
      -1.87 - 0.116 * Math.cos(i * 1.9 + y * 0.444),
    ];
    g.quad(rose, p(i, 2.731), p(i + 1, 2.731), p(i + 1, 1.952), p(i, 1.952));
    g.quad(linen, p(i, 1.952), p(i + 1, 1.952), p(i + 1, 1.77), p(i, 1.77));
  }
  g.disc(blue, [0, 2.809, 0], 1.72, 0.15, "y", 24);
  for (const [y, r] of [
    [2.905, 1.45],
    [3.996, 0.993],
  ]) {
    g.turn(
      blush,
      [0, y, 0],
      [
        [0, r],
        [0.93, r],
        [1.013, r * 0.969],
        [1.044, 0],
      ],
      "y",
      24,
    );
    g.disc(ivory, [0, y + 0.92, 0], r * 1.034, 0.219, "y", 24);
    for (let j = 0; j < 16; j++) {
      const a = (tau * j) / 16;
      g.soft(
        linen,
        r * 0.98 * Math.sin(a),
        y + 0.802,
        r * 0.98 * Math.cos(a),
        0.314,
        0.259 + 0.25 * Math.sin(j * 2) ** 2,
        0.312,
        0.92,
        7,
        4,
      );
    }
  }
  for (const x of [-0.469, 0, 0.469]) {
    g.disc(blue, [x, 5.41, 0], 0.076, 0.826, "y", 8);
    g.turn(
      warm,
      [x, 5.852, 0],
      [
        [0, 0],
        [0.093, 0.125],
        [0.222, 0.088],
        [0.459, 0],
      ],
      "y",
      9,
    );
  }
  for (let i = 0; i < 5; i++) {
    const balloon = new Props();
    balloon.soft(i % 2 === 0 ? blush : blue, 0, 0, 0, 1.76, 2.34, 1.76, 1);
    balloon.turn(
      rose,
      [0, -1.13, 0],
      [
        [-0.15, 0.12],
        [0, 0.031],
      ],
      "y",
      8,
    );
    balloon.pipe(
      oak,
      [
        [0, -1.19, 0],
        [0.094, -2, 0.112],
        [-0.161, -3, 0.06],
        [0.09, -4.53, 0],
      ],
      0.021,
      5,
    );
    const body = balloon.mesh(parent.getScene(), parent.name + ".balloon." + i, material);
    body.parent = parent;
    body.position.set((i - 2) * 2.448, 0, 2.79 + 0.81 * Math.cos(i * 13));
    motions.push({ node: body, baseY: 6.42 + 1.41 * Math.sin(i * 4.99), amplitude: 0.32, speed: 0.26, phase: i });
  }
}

function lounge(g: Props) {
  g.box(velvet, 0, 0.061, 0, 12.23, 0.091, 9.58);
  for (const d of [-1, 1]) {
    for (const t of [0, 0.335]) {
      g.box(rose, 0, 0.113, (4.31 - t) * d, 11.33 - 2 * t, 0.013, 0.125);
      g.box(rose, (5.59 - t) * d, 0.113, 0, 0.125, 0.013, 8.62 - 2 * t);
    }
    for (const z of [1.76, 3.59]) g.box(walnut, 3.753 * d, 0.32, z, 0.304, 0.649, 0.308);
    g.soft(velvet, 3.792 * d, 1.36, 2.71, 0.852, 1.819, 3.05);
  }
  g.soft(velvet, 0, 1.019, 2.741, 8.36, 1.012, 2.984, 0.19);
  g.soft(velvet, 0, 2.12, 3.897, 8.19, 3.379, 0.977);
  for (const j of [-1, 0, 1]) {
    g.soft(rose, 2.241 * j, 1.539, 2.403, 2.194, 0.658, 2.549, 0.432);
    g.soft(rose, 2.241 * j, 2.672, 3.318, 2.246, 1.932, 0.807, 0.53);
    g.soft(velvet, 2.241 * j, 2.705, 2.904, 0.129, 0.14, 0.07, 0.9, 8, 4);
  }
  lamp(g, 5.107, 0.15, 2.2, 6.34);
  // A walnut CRT looking out at the road. The screen glass bows out of the bezel.
  for (const x of [-4.09, 0.109])
    for (const z of [-3.09, -1.811]) {
      g.beam(walnut, [x, 0.119, z], [x * 0.895, 1.252, z], 0.178);
    }
  g.soft(walnut, -2, 3.148, -2.5, 5.942, 4.273, 2.34, 0.182);
  g.soft(rubber, -2.448, 3.157, -3.696, 4.555, 3.701, 0.326, 0.26);
  g.soft([0.351, 0.679, 0.774, Finish.enamel], -2.448, 3.16, -3.74, 4.166, 3.348, 0.663, 0.44);
  for (const y of [3.562, 4.398]) {
    g.disc(iron, [0.356, y, -3.684], 0.336, 0.174, "z");
    g.disc(brass, [0.356, y, -3.791], 0.265, 0.113, "z");
  }
  for (let j = 0; j < 11; j++) g.box(rubber, 0.369, 1.721 + j * 0.111, -3.697, 0.636, 0.055, 0.048);
  for (const d of [-1, 1])
    g.pipe(
      steel,
      [
        [-2, 5.26, -2.5],
        [-2 + d * 1.89, 7.19, -2.4],
      ],
      0.045,
    );
}

function telephone(g: Props, parent: TransformNode, material: ShaderMaterial, motions: MotionPart[]) {
  g.soft(rubber, 0, 0.186, 0, 9.151, 0.541, 6.413, 0.26, 24);
  g.soft(blush, 0, 1.904, 0, 9.4, 3.609, 6.617, 0.33, 24);
  g.soft(blush, 0, 3.273, 0.614, 8.638, 2.487, 5.313, 0.46, 24);
  for (const d of [-1, 1]) {
    g.soft(blush, 3.056 * d, 4.264, 0.714, 1.62, 1.102, 2.64);
    g.soft(rubber, 3.056 * d, 4.82, 0.714, 1.583, 0.257, 2.35);
  }
  // Ten circular finger recesses around a separate brass dial stop.
  g.disc(iron, [0, 2.05, -3.29], 2.032, 0.306, "z", 40);
  g.disc(brass, [0, 2.05, -3.472], 1.917, 0.191, "z", 40);
  g.disc(ivory, [0, 2.05, -3.591], 1.796, 0.102, "z", 40);
  g.disc(brass, [0, 2.05, -3.671], 0.859, 0.084, "z", 28);
  g.disc(iron, [0, 2.05, -3.732], 0.746, 0.064, "z", 28);
  g.disc(chalk, [0, 2.05, -3.774], 0.626, 0.042, "z", 24);
  g.box(iron, 0, 2.05, -3.803, 0.839, 0.087, 0.028);
  for (let i = 0; i < 10; i++) {
    const t = ((i + 0.31) * tau) / 11.7;
    g.disc(rubber, [1.366 * Math.cos(t), 2.05 + 1.366 * Math.sin(t), -3.665], 0.267, 0.047, "z", 12);
  }
  g.beam(steel, [1.099, 1.42, -3.732], [1.948, 1.331, -3.596], 0.142);
  const receiver = new Props();
  receiver.soft(velvet, 0, 0.688, 0, 7.841, 1.027, 1.653, 0.46, 20);
  for (const d of [-1, 1]) {
    receiver.turn(
      velvet,
      [d * 3.817, 0, 0],
      [
        [-0.713, 1.54],
        [-0.53, 1.601],
        [0.439, 1.45],
        [1.114, 0.983],
        [1.279, 0],
      ],
      "y",
      22,
    );
    receiver.disc(rubber, [d * 3.817, -0.75, 0], 1.56, 0.196, "y", 20);
    receiver.disc(brass, [d * 3.817, -0.587, 0], 1.585, 0.069, "y", 20);
  }
  const grip = receiver.mesh(parent.getScene(), parent.name + ".receiver", material);
  grip.parent = parent;
  grip.rotation.z = 0.087;
  motions.push({ node: grip, baseY: 6.88, amplitude: 0.4, speed: 0.234, phase: 1 });
  const cord: Vertex[] = [[-4.3, 5.93, 0.65]];
  for (let i = 0; i <= 128; i++) {
    const t = i / 128;
    cord.push([
      -4.3 - 2.93 * Math.sin(Math.PI * t) + 0.234 * Math.cos(tau * 15 * t),
      5.89 - 5.4 * t + 0.122 * Math.sin(tau * 15 * t),
      0.64 + 0.22 * Math.sin(tau * 15 * t),
    ]);
  }
  g.pipe(rubber, cord, 0.095, 6);
}

export function furnish(
  parent: TransformNode,
  material: ShaderMaterial,
  side: number,
  ordinal: number,
): MotionPart[] {
  const motions: MotionPart[] = [];
  const g = new Props();
  const room = new TransformNode(parent.name + ".interior", parent.getScene());
  room.parent = parent;
  // Local -Z should face an approaching driver from either side of the road.
  room.rotation.y = -side * 1.08;
  switch (ordinal % 5) {
    case 0:
      bedroom(g);
      break;
    case 1:
      classroom(g, room, material, motions);
      break;
    case 2:
      birthday(g, room, material, motions);
      break;
    case 3:
      lounge(g);
      break;
    case 4:
      telephone(g, room, material, motions);
      break;
  }
  g.mesh(parent.getScene(), room.name + ".fittings", material).parent = room;
  return motions;
}
