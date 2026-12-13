import type { Scene, ShaderMaterial, TransformNode } from "../babylon";
import { SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

const limestone: Tint = [0.946, 0.812, 0.657];
const trim: Tint = [0.781, 0.626, 0.492];
const mortar: Tint = [0.465, 0.356, 0.302];
const leaf: Tint = [0.267, 0.496, 0.291];
const blossom: Tint = [1.024, 0.479, 0.562];

/** The hanging garden is hollow: the sky is visible through two storeys
 * of arches. Keep the courses, plants and pendant roots in one mesh. */
export function skyGarden(scene: Scene, parent: TransformNode, stone: ShaderMaterial, water: ShaderMaterial, side: number) {
  const g = new SceneryMesh();
  let seed = 284123;
  const rng = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function ivy(x: number, y: number, z: number, length: number) {
    let p: Vertex = [x, y, z];
    const n = Math.ceil(length / 0.253);
    for (let j = 1; j <= n; j++) {
      const q: Vertex = [x + 0.26 * Math.sin(j * 0.46), y - length * j / n, z + 0.15 * Math.cos(j * 0.84)];
      g.beam(mortar, p, q, j < 4 ? 0.092 : 0.04);
      for (const d of [-1, 1]) {
        const r = (0.14 + rng() * 0.32) * (1.12 - j / n * 0.491);
        g.triangle(rng() < 0.094 ? blossom : leaf, p, q, [q[0] + r * d, q[1] - 0.118, q[2] + r * (rng() - 0.44)], 0.69, 1.42);
      }
      p = q;
    }
  }
  function shrub(x: number, y: number, z: number, bloom: boolean) {
    for (let i = 0; i < 54; i++) {
      const t = i * 2.399;
      const d = 1.13 * rng();
      const h = 0.39 + 1.33 * (1 - d * 0.73) + 0.45 * rng();
      const u = x + Math.cos(t) * d, v = z + Math.sin(t) * d;
      const tint = bloom && rng() > 0.32 ? blossom : leaf;
      g.triangle(tint, [x, y, z], [u - 0.31, y + h, v - 0.24], [u + 0.34, y + h * 0.93, v + 0.184], 0.56, 1.32);
      g.triangle(tint, [u - 0.25, y + h - 0.35, v], [u + 0.28, y + h - 0.27, v], [u, y + h + 0.177, v - 0.383], 0.88, 1.62);
    }
  }
  function arcade(x: number, y: number, z: number, dx: number, dz: number, count: number) {
    const d = Math.hypot(dx, dz) / count;
    const at = (along: number, height: number): Vertex => [x + dx * along / (count * d), y + height, z + dz * along / (count * d)];
    for (let j = 0; j <= count; j++) {
      const base = at(j * d, 0);
      g.box(limestone, base[0], y + 1.304, base[2], 0.502, 2.608, 0.502);
      for (const t of [0.22, 1.73, 2.59]) g.box(trim, base[0], y + t, base[2], 0.726, 0.222, 0.726);
      if (j === count) continue;
      const point = (k: number, r: number) => {
        const t = k * Math.PI / 10;
        return at((j + 0.5) * d + r * Math.cos(t), 1.74 + 0.523 * r * Math.sin(t));
      };
      for (let k = 0; k < 10; k++) {
        const r = d * 0.5 - 0.136;
        g.beam(k === 5 ? trim : limestone, point(k, r), point(k + 1, r), 0.342, 0.432);
      }
    }
  }
  for (let level = 0; level < 3; level++) {
    const w = 17 - 4.23 * level, d = 12 - 2.91 * level, y = 3 * level;
    g.box(mortar, 0, y, 0, w, 0.63, d);
    g.box(trim, 0, y - 0.343, 0, w - 0.348, 0.155, d - 0.348);
    g.box(limestone, 0, y + 0.268, 0, w + 0.274, 0.187, d + 0.274);
    g.box(leaf, 0, y + 0.379, 0, w - 0.17, 0.081, d - 0.17);
    for (const s of [-1, 1]) {
      if (level > 0) {
        arcade(-w * 0.47, y - 2.65, d * 0.452 * s, w * 0.94, 0, 5 - level);
        arcade(w * 0.47 * s, y - 2.65, -d * 0.452, 0, d * 0.904, 4 - level);
      }
      for (let k = 0; k < 6; k++) {
        const f = (k + 0.52) / 6 - 0.5;
        ivy(f * w, y + 0.424, s * (d * 0.5 + 0.147), 0.231 + rng() * (level === 0 ? 5.5 : 2.5));
        ivy(s * (w * 0.5 + 0.17), y + 0.393, d * f, 0.326 + rng() * (level === 0 ? 4.1 : 2.1));
      }
      for (const e of [-1, 1]) {
        shrub(s * (w * 0.5 - 1.23), y + 0.391, e * (d * 0.5 - 1.03), e === 1 && s === -1);
      }
    }
  }
  // A driver sees the underside of the island. Give it recessed courses,
  // transverse ribs and a spillway rather than the bottom of a flat box.
  for (let j=0; j<3; j++) {
    g.box(j===2 ? mortar : trim,0,-.439-j*.225,0,15.95-j*1.497,.261,10.81-j*1.581);
  }
  for (let j=-4;j<=4;j++) {
    g.box(limestone, j*1.39,-1.031,0,.295,.18,7.56);
    for (const d of [-1,1]) {
      g.box(trim,j*1.39,-1.162,d*3.338,.549,.258,.721);
    }
  }
  for (const z of [-1.91,1.637]) g.box(limestone,-side*7.946,.632,z,1.427,.561,.295);
  g.mesh(scene, parent.name + ".terraces", stone).parent = parent;
  const falls = new SceneryMesh();
  for (let j = 0; j < 33; j++) {
    const z = -1.71 + 0.091 * j;
    const h = 4.32 + rng() * 1.85;
    const reach = 1.43 + rng() * 0.36;
    const flow = (t: number, w: number): Vertex => [
      -side * (8.336 + reach * t), 0.536 - h * t * t, z + w * (1 - 0.84 * t ** 4) + 0.054 * Math.sin(t * 18 + j)];
    for (let i = 0; i < 11; i++) {
      const a = i / 11, b = (i + 1) / 11;
      falls.quad([0, 0.71, 0.84], flow(a, 0), flow(b, 0), flow(b, 0.191), flow(a, 0.191));
    }
  }
  falls.mesh(scene, parent.name + ".cascade", water).parent = parent;
}
