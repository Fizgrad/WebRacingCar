import type { Scene, StandardMaterial, TransformNode } from "../babylon";
import { SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

/** Weathered monoliths with clipped corners, taper and a slightly irregular cap. */
export function stoneRing(scene: Scene, parent: TransformNode, material: StandardMaterial): void {
  const g = new SceneryMesh();
  const count = 9, radius = 7.2;
  const chalk: Tint = [0.814, 0.754, 0.68];
  const slate: Tint = [0.537, 0.478, 0.562];
  const dark: Tint = [0.353, 0.284, 0.373];
  const rock = (
    tint: Tint, x: number, y: number, z: number, yaw: number,
    width: number, height: number, depth: number,
  ) => {
    const corners = [[1, 0.62], [0.66, 1], [-0.79, 1], [-1, 0.67], [-1, -0.63], [-0.74, -1], [0.73, -1], [1, -0.71]];
    let last: Vertex[] = [];
    for (const f of [0, 0.096, 0.483, 0.87, 1]) {
      const ring = corners.map(([a, b], i): Vertex => {
        const phase = 19 * f + 2.881 * i + x + z;
        const scale = 0.5 - 0.046 * f - 0.069 * f ** 8 + 0.041 * Math.sin(phase);
        const u = scale * a * width, v = scale * b * depth;
        return [x + u * Math.cos(yaw) - v * Math.sin(yaw), y + height * f + 0.074 * Math.cos(phase),
          z + u * Math.sin(yaw) + v * Math.cos(yaw)];
      });
      for (let j = 0; j < ring.length; j++) {
        const k = (j + 1) % ring.length;
        if (last.length) g.quad(tint, last[k], last[j], ring[j], ring[k], 0.71 + 0.27 * f + 0.12 * Math.sin(j));
        if (f === 1 || f === 0) g.triangle(tint, ring[j], ring[k], [x, y + height * f, z], 1, 1);
      }
      last = ring;
    }
  };
  const step = Math.PI * 2 / count;
  for (let i = 0; i < count; i++) {
    const a = i * step;
    const b = a + step / 2;
    const color = i % 3 === 0 ? chalk : slate;
    rock(color, radius * Math.cos(a), -0.21, radius * Math.sin(a), a, 1.96, 6.45, 2.03);
    const r = radius * Math.cos(step / 2);
    rock(color, r * Math.cos(b), 6.01, r * Math.sin(b), b + Math.PI / 2, 5.47, 0.94, 1.87);
  }
  for (const s of [-1, 1]) rock(dark, 0, -0.24, s * 2.45, 0, 1.98, 8.27, 1.87);
  rock(dark, 0, 7.86, 0, 0, 2.09, 1.08, 6.88);
  g.mesh(scene, parent.name + ".ring", material).parent = parent;
}

export function pyramidCourses(scene: Scene, parent: TransformNode, material: StandardMaterial, side: number): void {
  const g = new SceneryMesh();
  const limestone: Tint = [0.87, 0.731, 0.501];
  const terraces = (x: number, z: number, r: number, h: number, count: number, color: Tint) => {
    for (let i = 0; i < count; i++) {
      const y = h * i / count, top = h * (i + 1) / count;
      const width = r * (1 - i / count), inner = width - r / count;
      const blocks = Math.ceil(width * 1.126);
      for (let j = 0; j < 4; j++) {
        const angle = j * Math.PI / 2;
        const p = (u: number, v: number, a: number): Vertex => [
          x + u * Math.cos(angle) + v * Math.sin(angle), a, z + v * Math.cos(angle) - u * Math.sin(angle),
        ];
        for (let k = 0; k < blocks; k++) {
          const left = width * (k * 2 / blocks - 1), right = width * ((k + 1) * 2 / blocks - 1);
          const shade = 0.81 + 0.094 * Math.sin(11.8 * i + 17 * k + 3 * j) + 0.094 * (i / count);
          g.quad(color, p(left, width, y), p(right, width, y), p(right, width, top), p(left, width, top), shade);
        }
        g.quad(color, p(-width, width, top), p(width, width, top), p(inner, inner, top), p(-inner, inner, top), 1.13);
      }
    }
  };
  terraces(0, 0, 8.64, 15.8, 34, limestone);
  terraces(side * 4.3, -12.5, 3, 5.4, 13, [0.925, 0.853, 0.718]);
  terraces(side * 5.3, 12.5, 2.67, 4.95, 12, [0.68, 0.605, 0.681]);
  g.box([0.13, 0.077, 0.091], -side * 8.695, 1.58, 0, 0.121, 3.15, 2.25);
  g.box(limestone, -side * 8.117, 3.36, 0, 2.17, 0.475, 3.49);
  for (const s of [-1, 1]) g.box(limestone, -side * 8.06, 1.59, s * 1.331, 2.114, 3.18, 0.451);
  g.mesh(scene, parent.name + ".courses", material).parent = parent;
}
