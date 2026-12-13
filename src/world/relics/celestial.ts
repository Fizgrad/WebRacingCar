import { blue, blush, brass, chalk, iron, ivory, oak, rubber, steel, tau, walnut, warm } from "../props";
import { type Relic, mint, red, navy, gold, violet, cold, paper } from "./workshop";

export const celestial: readonly Relic[] = [
  {
    id: "orrery",
    title: "失序的太阳系仪",
    build(g) {
      g.disc(brass, [0, 0.125, 0], 1.071, 0.25);
      g.disc(iron, [0, 1.121, 0], 0.073, 2.132);
      g.soft(warm, 0, 2.113, 0, 1.199, 1.199, 1.199, 1, 26, 12);
      for (let i = 0; i < 5; i++) {
        const y = 1.301 + 0.335 * i,
          r = 0.861 + 0.338 * i;
        g.ring(brass, 0, y, 0, r, 0.019, true);
        const x = r * Math.cos(i * 2.563),
          z = r * Math.sin(i * 2.563);
        g.beam(steel, [0, y, 0], [x, y, z], 0.029);
        g.soft([mint, red, blue, blush, ivory][i], x, y, z, 0.413, 0.413, 0.413, 1);
      }
    },
  },
  {
    id: "sundial",
    title: "指向夜晚的日晷",
    build(g) {
      g.turn(
        chalk,
        [0, 0, 0],
        [
          [0, 0.866],
          [0.35, 0.631],
          [0.46, 0.323],
          [1.593, 0.312],
          [1.78, 0.91],
          [1.826, 1.16],
        ],
      );
      g.disc(brass, [0, 1.917, 0], 1.524, 0.191, "y", 36);
      g.triangle(iron, [-0.816, 2, 0], [0.921, 2, 0], [-0.816, 3.413, 0]);
      for (let i = 0; i < 24; i++) {
        const a = (i * tau) / 24,
          x = Math.cos(a),
          z = Math.sin(a);
        g.beam(ivory, [1.154 * x, 2.038, 1.154 * z], [1.441 * x, 2.038, 1.441 * z], 0.024);
      }
      g.soft(navy, -0.816, 3.879, 0, 0.774, 0.774, 0.774, 1);
      g.ring(cold, -0.816, 3.879, 0, 0.443, 0.016);
    },
  },
  {
    id: "rain",
    intangible: true,
    title: "只下一平方米的雨",
    build(g) {
      g.box(blue, 0, 0.058, 0, 1.84, 0.116, 1.84);
      for (let j = 0; j < 7; j++)
        g.soft(
          ivory,
          0.737 * Math.sin(j * 6.881),
          2.916 + 0.328 * Math.sin(j),
          0.537 * Math.cos(j * 6.881),
          1.264,
          0.979,
          1.104,
          0.913,
        );
      for (let i = 1; i < 43; i++) {
        const x = 0.833 * Math.sin(i * 2.369),
          z = 0.833 * Math.sin(i * 8.634),
          y = 0.661 + 1.357 * Math.cos(i) ** 2;
        g.box(cold, x, y, z, 0.014, 0.96 + 0.121 * Math.cos(i), 0.015);
      }
    },
  },
  {
    id: "hourglass",
    title: "沙子向上流的沙漏",
    build(g) {
      for (const y of [0.144, 3.244]) g.disc(walnut, [0, y, 0], 1.082, 0.278, "y", 28);
      for (let i = 0; i < 4; i++)
        g.disc(brass, [0.922 * Math.sin((i * tau) / 4), 1.67, 0.922 * Math.cos((i * tau) / 4)], 0.064, 3.161);
      g.turn(
        gold,
        [0, 0.246, 0],
        [
          [0, 0.761],
          [0.081, 0.766],
          [0.493, 0.293],
          [0.661, 0.019],
        ],
      );
      g.turn(
        gold,
        [0, 1.708, 0],
        [
          [0, 0.053],
          [0.839, 0.71],
          [1.378, 0.737],
          [1.395, 0],
        ],
      );
      for (let j = 0; j < 6; j++) g.soft(warm, 0, 0.927 + j * 0.143, 0, 0.074, 0.079, 0.074, 1);
      for (const d of [-1, 1])
        g.pipe(
          blue,
          [
            [0.802 * d, 0.278, 0],
            [0.706 * d, 0.839, 0],
            [0.076 * d, 1.696, 0],
            [0.802 * d, 2.564, 0],
            [0.816 * d, 3.101, 0],
          ],
          0.028,
        );
    },
  },
  {
    id: "eclipse",
    title: "盛放黑日的鸟笼",
    build(g) {
      g.disc(brass, [0, 0.124, 0], 1.182, 0.248, "y", 24);
      for (let i = 0; i < 14; i++) {
        const a = (i * tau) / 14,
          x = Math.sin(a),
          z = Math.cos(a);
        g.pipe(
          brass,
          [
            [1.07 * x, 0.246, 1.07 * z],
            [1.07 * x, 2.183, 1.07 * z],
            [0.846 * x, 2.822, 0.846 * z],
            [0.497 * x, 3.113, 0.497 * z],
            [0, 3.235, 0],
          ],
          0.024,
        );
      }
      g.ring(brass, 0, 2.171, 0, 1.069, 0.042, true);
      g.ring(iron, 0, 3.49, 0, 0.238, 0.044);
      g.soft(rubber, 0, 1.643, 0, 1.415, 1.415, 1.415, 1, 32, 14);
      g.ring(warm, 0, 1.643, 0, 0.8, 0.053);
    },
  },
  {
    id: "moonrise",
    title: "月相风琴",
    build(g) {
      g.box(walnut, 0, 0.432, 0, 3.268, 0.864, 1.05);
      for (let j = -4; j <= 4; j++) {
        const x = 0.347 * j,
          h = 2.747 - 0.312 * Math.abs(j);
        g.disc(brass, [x, 0.814 + h * 0.5, 0.151], 0.148, h);
        g.face(warm, x, 1.04 + h, 0.139, 0.189);
        g.face(navy, x + j * 0.041, 1.04 + h, 0.105, 0.169);
      }
      for (let j = -9; j <= 9; j++) {
        g.box(ivory, j * 0.159, 0.905, -0.441, 0.152, 0.094, 0.521);
        if (j % 3) g.box(rubber, (j + 0.5) * 0.159, 0.981, -0.381, 0.065, 0.072, 0.292);
      }
    },
  },
  {
    id: "kite",
    title: "沉在地上的风筝",
    build(g) {
      for (const d of [-1, 1]) {
        g.triangle(d > 0 ? red : gold, [0, 0, 0], [d * 1.189, 1.886, 0], [0, 2.931, 0]);
        g.beam(iron, [d * 1.189, 1.886, -0.037], [0, 1.886, -0.037], 0.036);
      }
      g.box(walnut, 0, 1.468, -0.048, 0.038, 2.936, 0.047);
      g.pipe(
        iron,
        [
          [0, 2.929, 0],
          [0.283, 3.423, 0],
          [0.143, 4.006, 0],
          [0.56, 4.717, 0],
        ],
        0.018,
      );
      for (const [x, y] of [
        [0.26, 3.361],
        [0.193, 4.102],
        [0.48, 4.638],
      ])
        for (const d of [-1, 1])
          g.triangle(mint, [x, y, 0], [x + d * 0.226, y + 0.118, 0], [x + d * 0.226, y - 0.118, 0]);
    },
  },
  {
    id: "rainbow",
    title: "只剩半座的彩虹",
    build(g) {
      for (let j = 0; j < 6; j++) {
        const r = 1.381 + j * 0.127;
        const line: [number, number, number][] = [];
        for (let i = 0; i < 21; i++) line.push([r * Math.cos(i * 0.089), r * Math.sin(i * 0.089), 0]);
        g.pipe([violet, blue, mint, gold, blush, red][j], line, 0.068);
      }
      for (let i = 0; i < 6; i++)
        g.soft(
          paper,
          1.657 + 0.5 * Math.sin(i),
          0.296 + 0.174 * Math.cos(i),
          0.313 * Math.cos(i),
          0.817,
          0.665,
          0.755,
          1,
        );
    },
  },
  {
    id: "telescope",
    title: "看向地心的望远镜",
    build(g) {
      for (let i = 0; i < 3; i++)
        g.beam(oak, [1.12 * Math.cos((i * tau) / 3), 0, 1.12 * Math.sin((i * tau) / 3)], [0, 1.832, 0], 0.11);
      g.soft(iron, 0, 1.907, 0, 0.627, 0.627, 0.627, 1);
      g.beam(navy, [-1.011, 3.46, 0], [0.953, 0.496, 0], 0.468, 0.462);
      g.beam(brass, [0.898, 0.572, 0], [1.118, 0.218, 0], 0.63, 0.661);
      g.beam(iron, [-1.008, 3.451, 0], [-1.301, 3.903, 0], 0.168);
      g.face(steel, 0, 1.938, -0.295, 0.212);
    },
  },
  {
    id: "observatory",
    title: "打开一条缝的天文台",
    build(g) {
      g.disc(chalk, [0, 0.723, 0], 1.36, 1.445, "y", 32);
      g.disc(steel, [0, 1.444, 0], 1.438, 0.177);
      g.soft(blue, 0, 1.541, 0, 2.707, 2.697, 2.709, 1, 36, 17);
      g.pipe(
        iron,
        [
          [0, 1.487, -1.303],
          [0, 2.076, -1.209],
          [0, 2.742, -0.65],
          [0, 2.903, 0],
          [0, 2.776, 0.57],
        ],
        0.208,
      );
      g.beam(ivory, [0, 2.63, -0.293], [0, 3.891, -1.447], 0.29);
      g.box(oak, 0, 0.514, -1.34, 0.713, 1.028, 0.181);
    },
  },
];
