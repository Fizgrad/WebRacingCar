import { blue, blush, brass, chalk, iron, ivory, oak, steel, tau, walnut, warm } from "../props";
import { type Relic, mint, red, navy, green, cold, paper } from "./workshop";

export const architecture: readonly Relic[] = [
  {
    id: "aqueduct",
    title: "没有河流的渡槽",
    build(g) {
      for (const x of [-2.16, 0, 2.16]) g.box(chalk, x, 0.881, 0, 0.396, 1.762, 0.931);
      for (const x of [-1.08, 1.08]) {
        for (let j = 0; j < 17; j++) {
          const a = (j * Math.PI) / 17,
            b = ((j + 1) * Math.PI) / 17;
          g.beam(
            j % 2 ? chalk : ivory,
            [x + 1.079 * Math.cos(a), 1.77 + 1.079 * Math.sin(a), 0],
            [x + 1.079 * Math.cos(b), 1.77 + 1.079 * Math.sin(b), 0],
            0.384,
            0.898,
          );
        }
      }
      g.box(steel, 0, 3.096, 0, 4.891, 0.217, 1.185);
      for (const x of [-2.286, 2.286]) g.box(cold, x, 1.518, 0, 0.059, 3.028, 0.589);
    },
  },
  {
    id: "helix",
    title: "没有轴的螺旋楼梯",
    build(g) {
      const rail: [number, number, number][] = [];
      for (let i = 0; i < 29; i++) {
        const a = (i * tau) / 19,
          y = 0.069 + i * 0.161,
          x = Math.sin(a),
          z = Math.cos(a);
        g.beam(i % 6 ? chalk : blush, [x * 0.462, y, z * 0.462], [x * 1.516, y, z * 1.516], 0.187, 0.326);
        g.box(iron, x * 1.443, y + 0.391, z * 1.443, 0.03, 0.766, 0.03);
        rail.push([1.443 * x, y + 0.762, 1.443 * z]);
      }
      g.pipe(brass, rail, 0.036);
    },
  },
  {
    id: "gable",
    title: "倒悬屋顶的房子",
    build(g) {
      g.box(chalk, 0, 1.011, 0, 2.891, 2.022, 1.729);
      g.panel(0, 0.842, -0.889, 0.692, 1.598, oak);
      for (const d of [-1, 1]) {
        g.display(0.927 * d, 1.239, -0.899, 0.642, 0.779, warm);
        g.beam(red, [0, 2.038, 0], [d * 1.836, 3.222, 0], 0.224, 2.057);
        g.beam(iron, [d * 1.736, 3.344, -1.024], [d * 1.736, 3.344, 1.024], 0.091);
      }
      g.box(chalk, 0.96, 3.28, 0.428, 0.424, 1.449, 0.469);
    },
  },
  {
    id: "window",
    title: "没有楼的阳台",
    build(g) {
      g.box(chalk, 0, 1.639, 0, 3.176, 3.278, 0.128);
      g.display(0, 1.636, -0.066, 2.59, 2.817, cold);
      for (const x of [-0.461, 0.461]) g.box(ivory, x, 1.614, -0.188, 0.071, 2.83, 0.107);
      g.box(chalk, 0, 0.137, -0.881, 3.823, 0.274, 1.962);
      for (let j = -10; j <= 10; j++) g.box(iron, j * 0.183, 0.754, -1.756, 0.034, 1.048, 0.047);
      g.box(mint, 0, 1.303, -1.756, 3.811, 0.099, 0.116);
      g.disc(oak, [1.408, 0.528, -1.316], 0.32, 0.507);
      g.soft(green, 1.408, 1.111, -1.316, 0.963, 0.78, 0.894, 0.86);
    },
  },
  {
    id: "corridor",
    title: "越来越小的拱廊",
    build(g) {
      for (let j = 0; j < 6; j++) {
        const w = 1.841 - j * 0.116,
          h = 3.772 - j * 0.211,
          z = 1.651 - j * 0.653;
        for (const d of [-1, 1]) {
          g.box(j % 2 ? ivory : blush, d * w, h * 0.5, z, 0.171, h, 0.213);
          g.box(steel, d * w, 0.151, z, 0.282, 0.302, 0.381);
        }
        g.box(j % 2 ? ivory : blush, 0, h, z, w * 2 + 0.171, 0.169, 0.213);
        g.box(warm, 0, h - 0.095, z, w * 1.947, 0.023, 0.138);
      }
    },
  },
  {
    id: "diving",
    title: "跳向草原的十米台",
    build(g) {
      g.box(chalk, 0, 0.177, 0, 1.833, 0.354, 1.711);
      g.box(ivory, 0, 2.177, 0, 0.776, 4.354, 1.105);
      for (const y of [1.979, 3.148, 4.31]) {
        const x = y === 3.148 ? -0.79 : 0.79;
        g.box(chalk, x, y, 0, 2.361, 0.169, 1.306);
        for (const z of [-0.61, 0.61])
          g.pipe(
            steel,
            [
              [0, y, z],
              [0, y + 0.57, z],
              [x * 1.768, y + 0.57, z],
              [x * 1.768, y, z],
            ],
            0.031,
          );
      }
      for (let i = 0; i < 16; i++) g.box(steel, 0, 0.329 + i * 0.251, -0.634, 0.461, 0.049, 0.081);
      for (const x of [-0.236, 0.236]) g.box(steel, x, 2.322, -0.632, 0.033, 4.295, 0.044);
    },
  },
  {
    id: "arch",
    title: "中间少了一截的凯旋门",
    build(g) {
      for (const x of [-1.472, 1.472]) {
        g.box(chalk, x, 0.223, 0, 1.241, 0.446, 1.54);
        g.box(ivory, x, 1.176, 0, 0.87, 1.451, 1.14);
        g.box(ivory, x, 2.933, 0, 0.87, 0.64, 1.14);
        for (const y of [1.948, 2.572, 3.34]) g.box(brass, x, y, 0, 1.104, 0.117, 1.308);
        for (let j = -2; j <= 2; j++) g.disc(chalk, [x + j * 0.163, 1.144, -0.582], 0.058, 1.431);
      }
      g.box(chalk, 0, 3.807, 0, 4.191, 0.844, 1.38);
      g.box(ivory, 0, 4.315, 0, 4.63, 0.172, 1.546);
      g.face(brass, 0, 3.79, -0.711, 0.346, 0.105);
    },
  },
  {
    id: "lighthouse",
    title: "内陆灯塔",
    build(g) {
      for (let j = 0; j < 6; j++)
        g.turn(
          j % 2 ? red : ivory,
          [0, 0, 0],
          [
            [0.638 * j, 0.843 - 0.079 * j],
            [0.638 * (j + 1), 0.843 - 0.079 * (j + 1)],
          ],
        );
      g.disc(iron, [0, 3.863, 0], 0.774, 0.141);
      g.disc(warm, [0, 4.287, 0], 0.371, 0.779);
      for (let j = 0; j < 8; j++)
        g.disc(steel, [0.424 * Math.sin((j * tau) / 8), 4.269, 0.424 * Math.cos((j * tau) / 8)], 0.031, 0.837);
      g.turn(
        iron,
        [0, 4.687, 0],
        [
          [0, 0.589],
          [0.529, 0],
        ],
      );
      g.ring(iron, 0, 4.176, 0, 0.709, 0.019, true);
      for (let j = 0; j < 3; j++) g.face(navy, 0, 1.006 + j * 0.784, -0.73 + j * 0.102, 0.104);
    },
  },
  {
    id: "factory",
    title: "把烟囱倒过来的工厂",
    build(g) {
      g.box(walnut, 0, 0.714, 0, 4.811, 1.428, 1.643);
      for (let j = -1; j <= 1; j++) {
        const x = j * 1.589;
        g.beam(iron, [x - 0.79, 1.429, 0], [x + 0.79, 2.063, 0], 0.089, 1.818);
        g.triangle(blue, [x - 0.79, 1.429, -0.826], [x + 0.79, 1.429, -0.826], [x + 0.79, 2.063, -0.826]);
        for (let k = -1; k <= 1; k++) g.display(x + k * 0.464, 0.816, -0.834, 0.312, 0.535, warm);
        g.turn(
          red,
          [x, 2.371, 0],
          [
            [0, 0.121],
            [1.262 + j * 0.424, 0.358],
            [1.311 + j * 0.424, 0.26],
            [1.164 + j * 0.424, 0.246],
          ],
        );
      }
      g.soft(paper, 0, 2.067, 0, 1.021, 0.411, 0.49, 0.88);
    },
  },
  {
    id: "well",
    title: "向上打水的井",
    build(g) {
      g.turn(
        chalk,
        [0, 0, 0],
        [
          [0, 0.981],
          [1.01, 0.981],
          [1.082, 0.859],
          [1.082, 0.751],
          [0, 0.746],
        ],
      );
      for (const d of [-1, 1]) {
        g.box(walnut, d * 0.913, 1.876, 0, 0.131, 1.752, 0.153);
        g.beam(red, [0.88 * d, 2.634, 0], [0, 3.278, 0], 0.146, 1.61);
      }
      g.disc(oak, [0, 2.13, 0], 0.113, 2.416, "x");
      g.pipe(
        iron,
        [
          [0, 2.185, 0],
          [0, 3.876, 0],
        ],
        0.024,
      );
      g.turn(
        steel,
        [0, 3.892, 0],
        [
          [0, 0.298],
          [0.429, 0.234],
          [0.431, 0],
        ],
      );
    },
  },
];
