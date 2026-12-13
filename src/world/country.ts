import type { Scene, ShaderMaterial } from "../babylon";
import { warm, brass, blue } from "./props";
import { SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

const siding: Tint = [0.791, 0.718, 0.592];
const slate: Tint = [0.215, 0.205, 0.237];
const wood: Tint = [0.351, 0.247, 0.192];
const cream: Tint = [0.893, 0.837, 0.727];
const glass: Tint = [0.099, 0.156, 0.2];

/** Set the origin at the foundation so non-uniform scales cannot detach
 * the roof, move windows, or raise buildings off their foundations. */
export function cottage(scene: Scene, material: ShaderMaterial, style: "cottage" | "barn" | "dream" = "cottage") {
  const barn = style === "barn", dream = style === "dream";
  const g = new SceneryMesh();
  const wall: Tint = barn ? [0.47, 0.232, 0.164] : siding;
  const roof: Tint = dream ? [0.744, 0.341, 0.452] : slate;
  g.box(slate, 0, 0.16, 0, 6.41, 0.32, 4.93);
  g.box(wall, 0, 1.64, 0, 6.26, 2.83, 4.78);
  for (let i = 0; i < 13; i++) {
    g.box(wall, 0, 0.37 + i * 0.208, 0, 6.307, 0.031, 4.814);
  }
  for (const s of [-1, 1]) {
    // Continuous gable, overhanging roof and spaced standing seams.
    const x = 3.13 * s;
    g.triangle(wall, [x, 3.04, 2.39], [x, 3.04, -2.39], [x, 4.52, 0]);
    g.beam(roof, [0, 4.58, 0], [0, 2.93, 2.77 * s], 7.06, 0.163);
    for (let k = -8; k <= 8; k++) {
      g.beam([0.297, 0.265, 0.254], [k * 0.418, 4.674, 0], [k * 0.418, 3.025, 2.77 * s], 0.051, 0.094);
    }
    g.box(wood, 0, 2.90, s * 2.73, 7.071, 0.173, 0.102);
    g.box(slate, x, 1.59, 0, 0.071, 1.16, 1.23);
    for (const dz of [-0.6, 0, 0.6]) g.box(cream, x + s * 0.053, 1.62, dz, 0.056, 1.19, 0.065);
    const z = s * 2.42;
    for (const w of [-2.04, 2.04]) {
      g.box(cream, w, 1.54, z, 1.33, 1.52, 0.082);
      g.box(dream && w>0 ? warm : glass, w, 1.54, z + s * 0.049, 1.161, 1.367, 0.039);
      g.box(cream, w, 1.54, z + s * 0.074, 0.053, 1.385, 0.031);
      g.box(cream, w, 1.63, z + s * 0.076, 1.23, 0.072, 0.038);
      g.box(cream, w, 0.781, z + s * 0.061, 1.46, 0.111, 0.29);
    }
    if (dream) {
      for(const w of [-2.04,2.04]) for(const d of [-1,1]) {
        g.box(blue,w+d*.851,1.557,z+s*.076,.329,1.47,.088);
        for (let j=0; j<8; j++) g.box(slate,w+d*.85,1.04+j*.154,z+s*.125,.276,.033,.028);
      }
      g.box(brass,.333,1.19,z+s*.116,.079,.116,.133);
      g.box(warm,0,2.39,z+s*.552,.21,.113,.106);
    }
    const span = barn ? 2.195 : 0.991;
    g.box(wood, 0, 1.286, z, span, 2.153, 0.104);
    g.box(glass, 0, 1.785, z + s * 0.06, span * 0.685, 0.765, 0.031);
    g.box(slate, 0, 0.161, z + s * 0.32, span + 0.58, 0.322, 0.71);
    g.box(slate, 0, 2.46, z + s * 0.36, span + 0.64, 0.125, 0.99);
    for (const d of [-1, 1]) {
      g.beam(wood, [d * span * 0.56, 1.97, z], [d * span * 0.56, 2.43, z + s * 0.66], 0.075);
    }
  }
  g.box(roof, 0, 4.666, 0, 7.135, 0.149, 0.177);
  if (!barn) {
    g.box(wood, -1.56, 4.486, 0.671, 0.558, 1.414, 0.488);
    g.box(slate, -1.56, 5.171, 0.671, 0.662, 0.135, 0.635);
  }
  const mesh = g.mesh(scene, barn ? "barn.proto" : "cottage.proto", material);
  mesh.isVisible = dream;
  return mesh;
}

/** A broken, slanted stone with a broad foot rather than a balanced crystal. */
export function outcrop(scene: Scene, material: ShaderMaterial) {
  const g = new SceneryMesh();
  for (let i = 0; i < 4; i++) {
    const x = Math.sin(i * 4.2) * 0.76, z = Math.sin(i * 0.53) * 0.66;
    const size = 1 - i * 0.19;
    const point = (j: number, f: number): Vertex => {
      const t = j * Math.PI / 4;
      const r = size * (0.81 + 0.15 * Math.cos(t * 3 + i)) * (1 - 0.54 * f);
      return [x + r * Math.cos(t) - f * 0.15,
        size * (f - 0.066 + 0.13 * Math.sin(t + i + f)), z + 0.8 * r * Math.sin(t)];
    };
    for (let j = 0; j < 8; j++) {
      const tint: Tint = [0.423, 0.388, 0.381];
      g.quad(tint, point(j, 0), point(j + 1, 0), point(j + 1, 0.61), point(j, 0.61), 0.81);
      g.quad(tint, point(j, 0.61), point(j + 1, 0.61), point(j + 1, 1), point(j, 1), 1.02);
      g.triangle(tint, point(j, 1), point(j + 1, 1), [x - 0.15, size, z], 1.18, 1.25);
    }
  }
  const mesh = g.mesh(scene, "outcrop.proto", material);
  mesh.isVisible = false;
  return mesh;
}

export function marker(scene: Scene, material: ShaderMaterial) {
  const g = new SceneryMesh();
  g.box(slate, 0, 0.71, 0, 0.093, 1.42, 0.081);
  g.box(cream, 0, 1.22, 0, 0.46, 0.68, 0.10);
  for (const s of [-1, 1]) {
    g.beam(wood, [-0.141, 1.45, s * 0.054], [0.118, 1.22, s * 0.054], 0.117, 0.013);
    g.beam(wood, [0.118, 1.22, s * 0.054], [-0.141, 0.99, s * 0.054], 0.117, 0.013);
  }
  const mesh = g.mesh(scene, "marker.proto", material);
  mesh.isVisible = false;
  return mesh;
}
