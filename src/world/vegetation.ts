import type { Scene, ShaderMaterial } from "../babylon";
import { Finish, SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

const steel: Tint = [0.226, 0.228, 0.256];
const cream: Tint = [0.893, 0.829, 0.641];
const plank: Tint = [0.361, 0.232, 0.153];
const rust: Tint = [0.591, 0.213, 0.092];

/** Small streamable groups. Each group has one ground-level pivot, so
 * turning a billboard also turns its legs and braces. */
export function fieldProps(scene: Scene, foliage: ShaderMaterial, solid: ShaderMaterial) {
  const guide = new SceneryMesh();
  // A weathered, double-sided delineator with a recessed amber cat's-eye.
  const rubber: Tint = [.081,.084,.096];
  guide.box([.82,.81,.754], 0,.568,0, .159,1.136,.103);
  guide.box(rubber, 0,.088,0, .176,.176,.119);
  guide.box(rubber, 0,.909,0, .163,.277,.109);
  for (const face of [-1,1]) {
    guide.box([.385,.361,.305],0,.906,.057*face,.097,.195,.009);
    guide.box([1,.485,.122,Finish.lamp],0,.906,.064*face,.073,.165,.009);
  }
  const tower = new SceneryMesh();
  const sign = new SceneryMesh();
  const drums = new SceneryMesh();
  const straw = new SceneryMesh();
  const flowers = new SceneryMesh();
  for (const side of [-1, 1]) {
    sign.box(plank, 1.68 * side, 1.92, 0, 0.168, 3.84, 0.165);
    sign.beam(plank, [1.68 * side, 0.09, 1.13], [1.68 * side, 2.51, 0], 0.136);
    sign.box(steel, 0, 3.27 + side * 0.89, 0, 5.053, 0.091, 0.272);
    for (const z of [-1, 1]) {
      const leg: Vertex = [side * 1.48, 0, z * 1.48];
      const top: Vertex = [side * 0.87, 6, z * 0.87];
      tower.beam(steel, leg, top, 0.21);
      tower.beam(steel, leg, [-side * 0.87, 6, z * 0.87], 0.073);
      tower.beam(steel, leg, [side * 0.87, 6, -z * 0.87], 0.073);
    }
  }
  sign.box(cream, 0, 3.27, 0, 4.99, 1.71, 0.186);
  for (let k = -4; k <= 4; k++) {
    sign.box(k % 2 ? rust : plank, k * 0.47, 3.253, -0.106, 0.272, 1.32 - 0.19 * Math.abs(k), 0.014);
  }
  const ring = (g: SceneryMesh, c: Tint, y: number, r0: number, h: number, r1 = r0, x = 0, z = 0) => {
    const point = (j: number, r: number, dy: number): Vertex =>
      [x + r * Math.sin(j * Math.PI / 8), y + dy, z + r * Math.cos(j * Math.PI / 8)];
    for (let j = 0; j < 16; j++) {
      g.quad(c, point(j, r0, 0), point(j + 1, r0, 0), point(j + 1, r1, h), point(j, r1, h));
    }
  };
  ring(tower, steel, 5.42, 0.86, 0.75, 1.89);
  ring(tower, rust, 6.17, 1.89, 2.332);
  ring(tower, steel, 8.5, 2.153, 0.94, 0);
  for (const y of [6.2, 6.83, 8.37]) ring(tower, cream, y, 1.925, 0.088);
  for (const [x, z] of [[-0.38, 0], [0.36, 0.1], [0.025, 0.72]]) {
    ring(drums, rust, 0, 0.325, 0.933, 0.325, x, z);
    ring(drums, steel, 0.933, 0.31, 0, 0, x, z);
    for (const y of [0.21, 0.659, 0.901]) ring(drums, steel, y, 0.343, 0.046, 0.343, x, z);
  }
  for (const x of [-0.772, 0.81]) {
    for (let j = 0; j < 18; j++) {
      const point = (k: number, u: number, r = 0.702): Vertex =>
        [x + u, 0.687 + r * Math.cos(k * Math.PI / 9), r * Math.sin(k * Math.PI / 9)];
      const hay: Tint = [0.764, 0.612, 0.308];
      straw.quad(hay, point(j, -0.69), point(j, 0.69), point(j + 1, 0.69), point(j + 1, -0.69), 0.93 + 0.15 * Math.sin(j * 5));
      for (const d of [-1, 1]) {
        straw.triangle(hay, point(j, d * 0.69), point(j + 1, d * 0.69), point(0, d * 0.69, 0), 1, 0.61);
        straw.quad(plank, point(j, d * 0.43, 0.713), point(j + 1, d * 0.43, 0.713), point(j + 1, d * 0.48, 0.713), point(j, d * 0.48, 0.713));
      }
    }
  }
  for (let i = 1; i < 102; i++) {
    const x = 0.207 * Math.sqrt(i) * Math.cos(2.39 * i);
    const z = 0.149 * Math.sqrt(i) * Math.sin(2.39 * i);
    const h = 0.37 + 0.161 * Math.sin(i * 4.13);
    const leaf: Tint = [0.27, 0.41, 0.149];
    const tip: Vertex = [x + 0.066, h, z];
    flowers.triangle(leaf, [x - 0.033, 0, z - 0.022], [x + 0.044, 0, z + 0.025], tip, 0.42, 1.16);
    flowers.triangle(leaf, [x, 0, z - 0.023], [x, 0, z + 0.036], [x - 0.18, h * 0.88, z + 0.21], 0.52, 1.21);
    if (i % 3) continue;
    const petal: Tint = i % 5 === 0 ? [0.965, 0.59, 0.61] : i % 2 ? [1.2, 0.94, 0.409] : [1.01, 0.993, 0.904];
    flowers.triangle(petal, [x - 0.015, h + 0.058, z - 0.019], [x + 0.129, h + 0.057, z + 0.041], tip, 1.43, 0.91);
  }
  function proto(g: SceneryMesh, name: string, maxDistance: number, material = solid) {
    const mesh = g.mesh(scene, name + ".proto", material);
    mesh.isVisible = false;
    mesh.addLODLevel(maxDistance, null);
    return mesh;
  }
  return {
    guide: proto(guide, "guide", 217),
    tower: proto(tower, "tower", 485), billboard: proto(sign, "billboard", 287),
    drums: proto(drums, "drums", 139), bales: proto(straw, "hay", 189),
    flowers: proto(flowers, "wildflowers", 97, foliage),
  };
}
