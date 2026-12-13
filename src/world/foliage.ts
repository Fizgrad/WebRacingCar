import type { Scene } from "../babylon";
import { SceneryMesh, sceneryMaterial, type Tint, type Vertex } from "./sceneryMesh";

/** A single instance includes the trunk and each uneven skirt of branches. */
export function pine(scene: Scene) {
  const g = new SceneryMesh();
  g.beam([0.25, 0.161, 0.144], [0, 0, 0], [0, 4.15, 0], 0.174);
  const colors: Tint[] = [[0.113, 0.247, 0.228], [0.173, 0.315, 0.255], [0.247, 0.396, 0.301]];
  for (let layer = 0; layer < 9; layer++) {
    const f = layer / 9;
    const radius = 1.24 * (1 - f * 0.84);
    const y = 0.87 + 3.49 * f;
    const count = 14 - Math.floor(layer * 0.66);
    const tip: Vertex = [0, y + 1.44 - 0.64 * f, 0];
    const tint = colors[Math.floor(layer / 3)];
    const edge = (i: number): Vertex => {
      const angle = (i / count + layer * 0.27) * Math.PI * 2;
      const r = radius * (0.91 + 0.19 * Math.sin(angle * 3 + 2 * layer)) * (i % 1 ? 0.62 : 1);
      return [r * Math.cos(angle), y + (i % 1 ? 0.14 : -0.19) + 0.127 * Math.sin(7 * angle), r * Math.sin(angle)];
    };
    for (let j = 0; j < count; j++) {
      const a = edge(j), b = edge(j + 0.5), c = edge(j + 1);
      g.triangle(tint, a, b, tip, 0.71, 1.21);
      g.triangle(tint, b, c, tip, 1, 1.26);
      g.triangle(tint, a, c, [0, y + 0.36, 0], 0.49, 0.42);
    }
  }
  const mesh = g.mesh(scene, "pine.proto", sceneryMaterial(scene, "pine.needles"));
  mesh.isVisible = false;
  return mesh;
}

/** Local X points out from the road, Z follows it. Roots in deep shade and
 * pale tips make the silhouette legible even when looking into the sun. */
export function grassPatch(scene: Scene) {
  const g = new SceneryMesh();
  const colors: Tint[] = [[0.55, 0.618, 0.292], [0.854, 0.759, 0.433], [0.235, 0.395, 0.239], [0.49, 0.557, 0.295]];
  let seed = 7919;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 102; i++) {
    const x = rng() ** 1.8 * 3.1;
    const z = (rng() - 0.5) * 10.4;
    const h = 0.081 + rng() * 0.267;
    const color = colors[i % 4];
    for (let j = 0; j < 5; j++) {
      const px = x + rng() * 0.24, pz = z + rng() * 0.25;
      const a = rng() * Math.PI;
      const dx = 0.029 * Math.cos(a), dz = 0.029 * Math.sin(a);
      g.triangle(color, [px - dx, 0, pz - dz], [px + dx, 0, pz + dz],
        [px + 0.15 - 0.19 * rng(), h * (0.58 + 0.89 * rng()), pz + 0.17 - 0.34 * rng()], 0.24, 1.13);
    }
  }
  const mat = sceneryMaterial(scene, "grass.blade");
  mat.emissiveColor.set(0.45, 0.44, 0.36);
  mat.diffuseColor.set(0.56, 0.55, 0.52);
  const mesh = g.mesh(scene, "grass.proto", mat);
  mesh.isVisible = false;
  mesh.addLODLevel(93, null);
  return mesh;
}
