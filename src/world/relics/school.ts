import { blue, blush, brass, chalk, iron, ivory, oak, rubber, steel, walnut, warm } from "../props";
import { type Relic, mint, red, navy, gold, green, paper } from "./workshop";

export const school: readonly Relic[] = [
  {
    id: "pencil",
    title: "被削到天空的铅笔",
    build(g) {
      g.turn(
        gold,
        [0, 0, 0],
        [
          [0, 0.26],
          [3.31, 0.26],
        ],
        "y",
        6,
      );
      g.turn(
        oak,
        [0, 3.31, 0],
        [
          [0, 0.26],
          [0.67, 0.07],
        ],
        "y",
        6,
      );
      g.turn(
        rubber,
        [0, 3.96, 0],
        [
          [0, 0.077],
          [0.25, 0],
        ],
      );
      g.disc(blush, [0, 0.146, 0], 0.261, 0.292);
      g.disc(steel, [0, 0.39, 0], 0.268, 0.266);
      for (let j = 0; j < 3; j++) g.ring(iron, 0, 0.311 + j * 0.072, 0, 0.269, 0.013, true);
      g.pipe(
        iron,
        [
          [0, 4.2, 0],
          [0.63, 4.3, 0],
          [0.81, 4.66, 0],
          [0.41, 4.87, 0],
          [-0.76, 4.426, 0],
          [-0.43, 4.17, 0],
        ],
        0.013,
      );
    },
  },
  {
    id: "abacus",
    title: "缺了一行的算盘",
    build(g) {
      for (const s of [-1, 1]) g.box(walnut, s * 1.909, 1.24, 0, 0.173, 2.48, 0.271);
      for (const y of [0.1, 1.549, 2.382]) g.box(oak, 0, y, 0, 4, 0.193, 0.278);
      for (let i = -5; i <= 5; i++) {
        const x = i * 0.327;
        if (i !== 1) g.disc(brass, [x, 1.242, 0], 0.034, 2.22);
        for (let j = 0; j < 6; j++)
          g.soft(
            i === 1 ? warm : i % 2 ? red : iron,
            x,
            0.34 + j * 0.23 + (j >= 4 ? 0.527 : 0) + (i === 1 ? j * 0.27 : 0),
            0,
            0.306,
            0.21,
            0.306,
            0.68,
            10,
            5,
          );
      }
    },
  },
  {
    id: "chalkboard",
    title: "没有教室的黑板",
    build(g) {
      g.box(oak, 0, 1.79, 0, 3.78, 2.23, 0.175);
      g.box(green, 0, 1.79, -0.097, 3.594, 2.046, 0.033);
      for (const s of [-1, 1]) g.box(walnut, s * 1.399, 0.345, 0, 0.105, 0.69, 0.144);
      g.box(steel, 0, 0.729, -0.17, 3.688, 0.071, 0.318);
      for (let i = 0; i < 7; i++) g.ring(chalk, 0.33 * Math.sin(i * 1.9), 1.88, -0.121, 0.168 + i * 0.104, 0.012);
      g.box(paper, -1.05, 0.789, -0.21, 0.38, 0.053, 0.051);
    },
  },
  {
    id: "globe",
    title: "没有陆地的地球仪",
    build(g) {
      g.disc(walnut, [0, 0.104, 0], 0.74, 0.21);
      g.disc(brass, [0, 0.422, 0], 0.132, 0.664);
      g.soft(blue, 0, 1.761, 0, 1.803, 1.803, 1.803, 1, 40, 16);
      for (let i = -3; i <= 3; i++)
        g.ring(ivory, 0, 1.761 + i * 0.225, 0, Math.sqrt(0.82 - (i * 0.225) ** 2), 0.013, true);
      g.ring(brass, 0, 1.761, 0, 1.087, 0.059);
      g.pipe(
        brass,
        [
          [-0.48, 0.755, 0],
          [0.51, 2.799, 0],
        ],
        0.047,
      );
      g.ring(gold, 0, 3.204, 0, 0.956, 0.037, true);
    },
  },
  {
    id: "locker",
    title: "悬空的储物柜门",
    build(g) {
      g.box(navy, 0, 1.55, 0, 3.011, 3.1, 1.16);
      for (let i = -1; i <= 1; i++) {
        const x = i * 0.998,
          y = i === 0 ? 2.17 : 1.55,
          z = i === 0 ? -1.13 : -0.61;
        g.box(i === 0 ? gold : mint, x, y, z, 0.972, 3.05, 0.083);
        g.box(iron, x - 0.351, y, z - 0.06, 0.084, 0.372, 0.075);
        g.face(brass, x - 0.351, y, z - 0.123, 0.047);
        for (let j = 0; j < 5; j++) g.box(navy, x, y + 1.239 - j * 0.081, z - 0.049, 0.519, 0.026, 0.032);
        g.box(paper, x, y + 0.59, z - 0.053, 0.326, 0.143, 0.029);
      }
    },
  },
  {
    id: "atlas",
    title: "无字的立体书",
    build(g) {
      for (const d of [-1, 1]) {
        g.beam(walnut, [0, 0.135, 0], [d * 1.514, 0.644, 0], 0.19, 2.28);
        for (let j = 0; j < 9; j++)
          g.beam(paper, [0, 0.151 + j * 0.031, 0], [d * 1.468, 0.68 + j * 0.061, 0], 0.03, 2.16);
      }
      for (let i = -2; i <= 2; i++) {
        const h = 1.169 + 0.73 * Math.cos(i * 4);
        g.box(i % 2 ? blue : mint, i * 0.287, 0.836 + h * 0.5, 0, 0.257, h, 0.472);
        for (let j = 0.968; j < h + 0.79; j += 0.19) g.box(warm, i * 0.287, j, -0.241, 0.138, 0.082, 0.023);
      }
    },
  },
  {
    id: "metronome",
    title: "停在半拍的节拍器",
    build(g) {
      g.turn(
        walnut,
        [0, 0, 0],
        [
          [0, 1.01],
          [0.31, 1.01],
          [2.77, 0.311],
          [2.88, 0],
        ],
        "y",
        4,
      );
      g.box(oak, 0, 0.366, -0.63, 1.24, 0.671, 0.35);
      g.beam(brass, [0, 0.648, -0.891], [0.83, 3.277, -0.891], 0.047);
      g.face(iron, 0, 0.648, -0.965, 0.188);
      g.box(steel, 0.552, 2.394, -0.917, 0.396, 0.218, 0.135);
      for (let i = 0; i < 12; i++) g.box(paper, 0, 0.99 + 0.126 * i, -0.997 + 0.03 * i, 0.37 - 0.013 * i, 0.02, 0.02);
    },
  },
  {
    id: "triangle",
    title: "套住太阳的三角尺",
    build(g) {
      const a: [number, number, number] = [-1.64, 0.162, 0],
        b: [number, number, number] = [-1.64, 2.96, 0],
        c: [number, number, number] = [1.71, 0.162, 0];
      g.beam(gold, a, b, 0.337, 0.21);
      g.beam(gold, a, c, 0.324, 0.21);
      g.beam(gold, b, c, 0.317, 0.21);
      for (let i = 0; i < 33; i++) g.box(iron, -1.62 + i * 0.1, 0.095, -0.117, 0.013, i % 5 ? 0.1 : 0.182, 0.025);
      g.soft(warm, -0.799, 1.047, 0, 0.914, 0.914, 0.914, 1, 28, 13);
    },
  },
  {
    id: "library",
    title: "书架向上漏书",
    build(g) {
      g.box(walnut, 0, 1.831, 0.34, 3.28, 3.662, 0.073);
      for (const d of [-1.58, 1.58]) g.box(oak, d, 1.831, 0, 0.147, 3.662, 0.78);
      for (let j = 0; j < 5; j++) {
        const y = 0.07 + j * 0.881;
        g.box(oak, 0, y, 0, 3.16, 0.116, 0.793);
        for (let i = 0; i < 10; i++) {
          const x = -1.334 + i * 0.297;
          if ((i + j) % 7 === 0) continue;
          g.book(
            x,
            y + 0.059 + (j === 4 ? 1.331 * Math.sin(i * 3.659) ** 2 : 0),
            0,
            0.258,
            0.481 + 0.28 * Math.cos(i * 4.751 + j) ** 2,
            [blush, ivory, blue, green, gold][(i + j * 3) % 5],
          );
        }
      }
    },
  },
  {
    id: "microscope",
    title: "观察星球的显微镜",
    build(g) {
      g.soft(ivory, 0, 0.096, 0, 1.58, 0.196, 1.28);
      g.pipe(
        mint,
        [
          [0.54, 0.182, 0.17],
          [0.74, 0.6, 0.17],
          [0.72, 1.497, 0.17],
          [0.5, 1.98, 0.17],
          [-0.27, 1.98, 0.17],
        ],
        0.142,
      );
      g.box(iron, -0.181, 0.73, 0, 1.321, 0.119, 0.978);
      g.disc(steel, [-0.27, 1.961, 0.083], 0.179, 1.182);
      g.disc(iron, [-0.27, 2.578, 0.083], 0.126, 0.361);
      g.disc(rubber, [-0.27, 2.798, 0.083], 0.186, 0.112);
      g.face(brass, 0.714, 1.424, -0.073, 0.147);
      g.soft(blush, -0.27, 1.055, 0.08, 0.372, 0.372, 0.372, 1);
      g.ring(gold, -0.27, 1.055, 0.08, 0.29, 0.022, true);
    },
  },
];
