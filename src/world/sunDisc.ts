import type { Scene, ShaderMaterial, TransformNode } from "../babylon";
import { Finish, type Vertex, type Tint } from "./sceneryMesh";

import { Props, brass } from "./props";

const ochre: Tint = [0.758, 0.477, 0.195];
const gold: Tint = [1.135, 0.817, 0.344, Finish.metal];
const bronze: Tint = [0.502, 0.304, 0.183, Finish.metal];
const turquoise: Tint = [0.187, 0.571, 0.486, Finish.enamel];
const obsidian: Tint = [0.112, 0.076, 0.091];

/** A hammered sun disc with concentric relief and folded, tapered rays.
 * Face and collar lie in YZ so the disc looks across the road. */
export function sunDisc(scene: Scene, parent: TransformNode, side: number, material: ShaderMaterial) {
  const g = new Props();
  const center = 15.4;
  const point = (depth: number, r: number, t: number): Vertex =>
    [-side * depth, center + r * Math.cos(t), r * Math.sin(t)];
  const n = 48;
  const step = Math.PI * 2 / n;
  for (let i = 0; i < n; i++) {
    const a = i * step, b = a + step;
    const band = (tint: Tint, r0: number, r1: number, d0: number, d1: number) => {
      g.quad(tint, point(d0, r0, a), point(d0, r0, b), point(d1, r1, b), point(d1, r1, a), 0.94 + 0.091 * Math.sin(51 * i));
    };
    band(ochre, 0, 2.383, 0.994, 0.731);
    band(gold, 2.383, 2.605, 0.731, 0.833);
    band(bronze, 2.605, 2.753, 0.833, 0.375);
    band(i % 3 === 0 ? turquoise : ochre, 2.753, 3.32, 0.375, 0.544);
    band(gold, 3.32, 3.633, 0.544, 0.71);
    band(bronze, 3.633, 3.71, 0.71, -0.427);
    band(ochre, 3.71, 0, -0.427, -0.596);
    g.disc(i%2 ? brass : obsidian,point(.696,3.013,a),.103,.284,"x",8);
    if (i % 2) continue;
    const outer = i % 4 ? 5.295 : 7.25;
    const top = point(0.097, outer, a);
    const mid = point(0.605, outer * 0.797, a);
    for (const s of [-1, 1]) {
      const start = point(0.139, 3.612, a + step * 0.778 * s);
      const end = point(0.242, outer * 0.765, a + step * 0.317 * s);
      g.quad(s === 1 ? ochre : gold, start, end, mid, point(0.457, 3.45, a));
      g.triangle(s === 1 ? bronze : gold, mid, end, top);
      g.triangle(bronze, start, end, point(-0.35, 3.586, a));
    }
  }
  for (let i = 0; i < 5; i++) {
    const stepWidth = 9.51 - i * 1.034;
    g.box(i % 2 ? bronze : ochre, 0, 0.261 + 0.5 * i, 0, stepWidth, 0.51, stepWidth * 0.891);
  }
  g.box(bronze, 0, 6.43, 0, 2.91, 8.056, 3.92);
  for (let i = 0; i < 17; i++) {
    const y = 2.56 + 0.494 * i;
    g.box(i % 4 === 0 ? turquoise : ochre, 0, y, 0, 3.404 + 0.397 * Math.cos(i * 0.39), 0.444, 4.073 + 0.071 * i);
  }
  for (const s of [-1, 1]) {
    const eye: Vertex = [-side * 1.07, center + 0.577, s * 1.057];
    g.soft(obsidian, ...eye, 0.226, 0.47, 0.928, .73);
    g.disc(gold,[-side*1.214,eye[1],eye[2]],.166,.097,"x",12);
    g.beam(bronze, [-side * 1.19, center + 0.921, s * 0.155], [-side * 0.883, center + 1.176, s * 1.746], 0.297);
    g.beam(ochre, [0, 10.075, s * 1.66], [0, 6.219, s * 3.941], 0.981);
    g.beam(gold, [0, 6.219, s * 3.941], [0, 10.782, s * 5.414], 0.771);
    g.soft(bronze, 0, 10.782, s * 5.414, 1.135, 0.724, 1.235,.58);
    g.beam(gold, [0, 10.263, s * 1.84], [0, 12.996, s * 0.783], 0.893);
  }
  g.box(bronze, -side * 1.107, center - 0.16, 0, 0.459, 1.902, 0.501);
  g.box(gold, -side * 1.316, center - 0.814, 0, 0.438, 0.342, 0.746);
  g.box(obsidian, -side * 1.06, center - 1.52, 0, 0.223, 0.367, 1.721);
  for (let i = -3; i <= 3; i++) g.box(gold, -side * 1.181, center - 1.46, i * 0.218, 0.061, 0.199, 0.127);
  g.mesh(scene, parent.name + ".relief", material).parent = parent;
}
