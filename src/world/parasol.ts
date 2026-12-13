import type { Scene, ShaderMaterial, TransformNode } from "../babylon";
import { Props, brass } from "./props";
import { Finish, type Tint, type Vertex } from "./sceneryMesh";

const ivory: Tint = [0.894, 0.819, 0.689];
const blush: Tint = [0.916, 0.478, 0.468, Finish.cloth];
const plum: Tint = [0.273, 0.209, 0.267];

/** Curved, tensioned panels, a scalloped hem and the ribs beneath.
 * All the pieces follow the same motion node and share one draw. */
export function parasol(scene: Scene, parent: TransformNode, material: ShaderMaterial, side: number) {
  const g = new Props();
  const shaft: Tint = [0.422, 0.289, 0.21, Finish.wood];
  g.disc(shaft,[0,9.63,0],.217,17.22);
  for (let i = 0; i < 16; i++) {
    const p = (j: number): Vertex => {
      const t = Math.PI * j / 16;
      return [side * 1.15 * (Math.cos(t) - 1), 1.22 - 1.13 * Math.sin(t), 0];
    };
    g.beam(shaft, p(i), p(i + 1), 0.41);
  }
  g.beam(shaft, [-side * 2.3, 1.22, 0], [-side * 2.3, 2.18, 0], 0.41);
  for (const y of [2.46, 10.28, 17.35, 17.96]) g.disc(brass,[0,y,0],.324,.273);
  const count = 12;
  for (let i = 0; i < count; i++) {
    const fabric: Tint = i % 2 ? blush : [1.04, 0.846, 0.741, Finish.cloth];
    const cloth = (u: number, v: number): Vertex => {
      const t = (i + u) * Math.PI * 2 / count;
      const sag = Math.sin(u * Math.PI);
      const r = (0.12 + 9.69 * v) * (1 - 0.038 * sag);
      return [r * Math.sin(t), 17.85 - 3.5 * v * v - 0.41 * v * sag, r * Math.cos(t)];
    };
    for (let j = 0; j < 9; j++) {
      const a = j / 9, b = (j + 1) / 9;
      for (let k = 0; k < 6; k++) {
        const u = k / 6, w = (k + 1) / 6;
        g.quad(fabric, cloth(u, a), cloth(w, a), cloth(w, b), cloth(u, b), 1 - 0.16 * Math.sin(Math.PI * u));
      }
      const p = cloth(0, a), q = cloth(0, b);
      p[1] -= 0.074;
      q[1] -= 0.074;
      g.beam(plum, p, q, 0.119);
      const hem = (t: number): Vertex => {
        const point = cloth(t, 1);
        point[1] -= 0.23 + 0.297 * Math.sin(t * Math.PI);
        return point;
      };
      g.quad(fabric, cloth(a, 1), cloth(b, 1), hem(b), hem(a), 0.873);
      g.beam(ivory, hem(a), hem(b), 0.055);
    }
    g.beam(plum, [0, 10.28, 0], cloth(0, 0.61), 0.118);
  }
  for (let j = -1; j <= 1; j++) {
    const x = 4.16 * j, z = 3.1 + Math.abs(j) * 1.41;
    for (let k = -3; k <= 3; k++) {
      g.box(ivory, x + k * 0.291, 1.21, z, 0.255, 0.151, 2.03);
      g.beam(ivory, [x + k * 0.291, 1.22, z + 0.96], [x + k * 0.291, 3.62, z + 1.56], 0.26, 0.126);
    }
    for (const d of [-0.814, 0.814]) {
      g.beam(plum, [x + d, 0.02, z - 1.01], [x + d, 1.27, z + 0.74], 0.138);
      g.beam(plum, [x + d, 0.02, z + 1.01], [x + d, 1.27, z - 0.74], 0.138);
    }
  }
  g.mesh(scene, parent.name + ".fabric", material).parent = parent;
}
