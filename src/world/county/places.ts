import { Building } from "./signs";
import {
  amber,
  brick,
  cream,
  jade,
  pane,
  plaster,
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
import { tau } from "../props";

export const places = ["cinema", "station", "mill", "hall", "school", "department", "hotel", "market"] as const;
export const memories = [
  ["lamp", "散场以后，银幕上还是这条街 / THE FILM NEVER ENDED"],
  ["bell", "末班车刚从明天回来 / LAST BUS FROM TOMORROW"],
  ["stone", "停工以后，织机没有停 / THE LOOMS STILL TURN"],
  ["bell", "空礼堂里，有人在鼓掌 / APPLAUSE IN AN EMPTY HALL"],
  ["bell", "下课铃响了，没人出来 / NO ONE LEFT THE CLASSROOM"],
  ["lamp", "橱窗里那辆车是你的 / YOUR CAR IS IN THE WINDOW"],
  ["lamp", "他们还留着你的房间 / YOUR ROOM IS STILL RESERVED"],
  ["water", "雨停了，棚子底下还在下雨 / RAIN UNDER THE AWNINGS"],
] as const;
export function civic(idx: number, near: boolean) {
  const g = new Building();
  const h = [10.18, 7.8, 9.74, 11.8, 14.24, 12.39, 17.54, 6.75][idx];
  const wall = [cream, tile, brick, plaster, tile, cream, tile, brick][idx];
  const sign = idx + 32;
  g.box(wall, 0, h / 2 - 0.24, 4.49, 12, h + 0.48, 9.02);
  g.box(tint(wall, 0.64), 0, 1.35, 4.49, 12.09, 3.18, 9.13);
  g.box(step, 0, h, 4.5, 12.46, 0.272, 9.61);
  g.box(tint(step, 0.7), 0, 0.124, -0.84, 11.6, 0.39, 1.75);
  g.box(step, 0, 0.301, -0.65, 11.3, 0.243, 1.38);
  const doors = idx === 7 ? 3 : 5;
  const width = 10.6 / doors;
  for (let j = 0; j < doors; j++) {
    const x = (j - (doors - 1) * 0.5) * width;
    g.box(soot, x, 1.84, -0.12, width - 0.1, 2.92, 0.21);
    g.box(idx === 7 ? shadow : idx === 2 ? slate : pane, x, 1.977, -0.239, width - 0.28, 2.516, 0.049);
    if (near) {
      g.box(zinc, x, 1.931, -0.291, 0.072, 2.76, 0.062);
      g.box(zinc, x, 2.711, -0.291, width - 0.21, 0.079, 0.065);
      g.box(cream, x - 0.12, 1.501, -0.292, 0.044, 0.447, 0.064);
    }
  }

  if (idx === 0 || idx === 3) {
    // Recessed ticket booths, a fan-shaped proscenium and painted movie posters.
    g.box(tint(red, 0.74), 0, 6.925, -0.13, 8.32, 6.78, 0.48);
    for (const d of [-1, 1]) {
      g.box(wall, d * 4.843, 5.37, -0.46, 1.81, 11.9, 1.426);
      g.box(red, d * 4.843, 10.87, -0.516, 2.01, 0.253, 1.66);
      for (let j = -1; j <= 1; j++) g.box(step, d * 4.843 + 0.412 * j, 7.714, -1.195, 0.162, 4.937, 0.18);
      const u = d * 4.83;
      g.box(soot, u, 2.21, -1.21, 1.614, 2.7, 0.153);
      g.box(d === 1 ? jade : red, u, 2.21, -1.302, 1.5, 2.5, 0.05);
      g.disc(cream, [u, 2.67, -1.34], 0.51, 0.024, "z", 16);
      g.triangle(slate, [u - 0.74, 1.02, -1.364], [u + 0.74, 1.02, -1.364], [u + 0.23 * d, 2.829, -1.364]);
      g.sign(53, u, 1.36, -1.38, 1.4, 0.354);
    }
    g.box(cream, 0, 10.22, -0.08, 8.344, 1.895, 1.176);
    for (let i = -7; i <= 7; i++) g.box(tint(cream, 0.78), i * 0.488, 6.81, -0.459, 0.18, 4.88, 0.32);
    g.disc(red, [0, 9.85, -0.762], 1.27, 0.28, "z", 28);

    for (let j = 0; j < 5; j++) {
      const a = (j * tau) / 5,
        b = a + (2 * tau) / 5;
      g.triangle(
        amber,
        [Math.sin(a) * 0.99, 9.85 + Math.cos(a) * 0.99, -0.918],
        [Math.sin(b) * 0.99, 9.85 + Math.cos(b) * 0.99, -0.918],
        [0, 9.85, -0.92],
      );
    }
    g.box(rust, 0, 7.5, -0.686, 7.91, 1.83, 0.25);
    g.sign(sign, 0, 7.5, -0.828, 7.806, 1.739, true);
    if (idx === 0) {
      g.box(soot, -4.84, 7.427, -1.998, 0.281, 4.016, 1.573);
      for (const d of [-1, 1]) g.sign(63, -4.84 + d * 0.168, 7.427, -1.998, 1.47, 3.924, true, (-d * Math.PI) / 2);
    }
    g.box(cream, 0, 3.815, -1.037, 8.382, 0.734, 2.931);
    for (let j = -8; j <= 8; j++) g.box(amber, j * 0.45, 3.78, -2.531, 0.142, 0.149, 0.087);
    return g;
  }
  const color = idx === 1 ? jade : idx === 2 ? rust : red;
  g.box(color, 0, 3.672, -0.959, 12.179, 0.48, 2.579);
  g.box(cream, 0, 4.63, -0.269, 11.826, 1.492, 0.504);
  g.sign(sign, 0, 4.629, -0.55, 11.617, 1.34, true);
  for (const d of [-1, 1]) {
    g.box(plaster, 5.41 * d, 1.73, -1.824, 0.355, 3.55, 0.394);
    if (near) g.box(tube, d * 2.914, 3.408, -1.882, 3.86, 0.079, 0.097);
  }
  for (let level = 6.69; level < h; level += 2.66) {
    for (let j = -3; j <= 3; j++) {
      const x = j * 1.55;
      g.box(slate, x, level, -0.071, 1.482, 1.713, 0.199);
      g.box((j + idx) % 4 === 0 ? amber : pane, x, level, -0.186, 1.366, 1.599, 0.041);

      if (near) g.box(zinc, x, level, -0.229, 0.051, 1.578, 0.044);
    }
    g.box(step, 0, level - 0.936, -0.165, 11.08, 0.163, 0.451);
  }
  if (idx === 1 || idx === 4) {
    g.box(wall, 0, h + 0.93, 1.55, 3.331, 3.68, 3.71);
    g.box(slate, 0, h + 2.936, 1.55, 3.91, 0.35, 4.13);
    g.disc(soot, [0, h + 1.21, -0.405], 1.291, 0.38, "z", 24);
    g.disc(cream, [0, h + 1.21, -0.635], 1.14, 0.124, "z", 24);
    for (let i = 0; i < 12; i++)
      g.box(soot, Math.sin((i * tau) / 12), h + 1.21 + Math.cos((i * tau) / 12), -0.72, 0.1, 0.12, 0.052);
    g.beam(soot, [0, h + 1.21, -0.75], [0.153, h + 1.961, -0.75], 0.089);
    g.beam(soot, [0, h + 1.21, -0.75], [-0.841, h + 0.887, -0.75], 0.091);
  }
  if (idx === 2) {
    g.turn(
      brick,
      [3.77, h, 7.12],
      [
        [0, 1.56],
        [15, 1.01],
        [15.34, 1.108],
        [15.98, 1.08],
        [16, 0.64],
        [14, 0.62],
      ],
    );
    for (let i = 0; i < 3; i++) g.disc(cream, [3.77, h + 10.75 + 1.64 * i, 7.12], 1.214 - i * 0.05, 0.649);
  }
  if (idx === 6) {
    g.box(soot, 4.894, 11, -0.39, 1.659, 8.7, 0.62);
    g.sign(57, 4.894, 11, -0.72, 1.55, 8.51, true);
  }
  return g;
}
