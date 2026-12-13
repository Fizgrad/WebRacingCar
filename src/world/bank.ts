import type { Scene, ShaderMaterial } from "../babylon";
import { noise2 } from "../render/relief";
import { SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

/** A low bank with a broken tree line. A grove is one instance and one
 * continuous silhouette at speed, rather than lots of distant draw calls.
 * Local radius 24 m; callers keep this clear of turns and the start. */
export function woodedBank(scene: Scene, material: ShaderMaterial) {
  const g = new SceneryMesh();
  const far = new SceneryMesh();
  let seed = 9177;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const height = (x: number, z: number) => {
    const r = Math.sqrt((x / 21) ** 2 + (z / 15) ** 2);
    const relief = 2.2 + 4.51 * noise2(x / 10, z / 12) + 1.82 * noise2(x / 4, z / 3);
    return Math.max(-0.36, relief * (1 - r * r) ** 2 - 0.29);
  };
  const vertex = (i: number, j: number): Vertex => {
    const t = Math.PI * i / 16;
    const x = 21 * j / 10 * Math.cos(t), z = 15 * j / 10 * Math.sin(t);
    return [x, height(x, z), z];
  };
  for (let j = 0; j < 10; j++) {
    for (let i = 0; i < 32; i++) {
      const a = vertex(i, j), b = vertex(i + 1, j);
      const c = vertex(i + 1, j + 1), d = vertex(i, j + 1);
      const tint: Tint = [0.344, 0.397, 0.248];
      for (const mesh of [g, far]) mesh.quad(tint, a, b, c, d, .75 + .34 * noise2(a[0] / 2, a[2] / 2));
    }
  }
  for (let i = 0; i < 103; i++) {
    const angle = 2 * Math.PI * rnd(), r = Math.sqrt(rnd()) * 0.9;
    const x = 19 * r * Math.cos(angle), z = 14 * r * Math.sin(angle);
    const y = height(x, z) - 0.51, h = 2.1 + 5.24 * rnd();
    const tone = rnd();
    const tint: Tint = [0.123 + 0.1 * tone, 0.204 + 0.115 * tone, 0.178 + 0.068 * tone];
    // The same crown heights and placement, reduced to two crossed
    // silhouettes once a whole tree is only a few pixels wide.
    const w = h * .274;
    const peak: Vertex = [x,y+h,z];
    far.triangle(tint, [x-w,y,z], [x+w,y,z], peak, .62, 1.49);
    far.triangle(tint, [x,y,z-w], [x,y,z+w], peak, .67, 1.49);
    for (let k = 0; k < 5; k++) {
      const f = k / 5;
      const width = (0.189 + 0.115 * rnd()) * (1 - 0.81 * f) * h;
      const tip: Vertex = [x, y + h * Math.min(1, f + 0.39), z];
      const branch = (j: number): Vertex => {
        const a = j * Math.PI / 4 + k * 3.62 + i;
        const size = j % 2 ? width * 0.51 : width * (1 + 0.19 * Math.sin(j + k));
        return [x + Math.sin(a) * size, y + h * (f + 0.095 * (j % 2) - 0.035), z + Math.cos(a) * size];
      };
      for (let j = 0; j < 8; j++) {
        g.triangle(tint, branch(j), branch(j + 1), tip, 0.67 + f * 0.31, 1.26 + 0.37 * f);
      }
    }
  }
  const mesh = g.mesh(scene, "copse.proto", material);
  const small = far.mesh(scene, "copse.proto.far", material);
  small.parent = mesh;
  small.isVisible = mesh.isVisible = false;
  mesh.addLODLevel(227, small);
  return mesh;
}
