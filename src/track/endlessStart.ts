import { Color3, Scene, TransformNode } from "../babylon";
import { SceneryMesh, sceneryMaterial, type Tint } from "../world/sceneryMesh";
import type { SceneryExclusion } from "../world/sceneryExclusion";

export interface EndlessStartArea {
  /** Protected clearing used by the procedural scenery system. */
  sceneryExclusion: SceneryExclusion;
  dispose(): void;
}

/**
 * Build a minimalist rally start gantry and grid.
 *
 * Everything is visual-only: the posts sit outside the road and no colliders
 * are created, so the starting area can never trap the vehicle.
 */
export function buildEndlessStartArea(
  scene: Scene,
  parent: TransformNode,
  center: { x: number; z: number },
  yaw: number,
): EndlessStartArea {
  const root = new TransformNode("endless.start.root", scene);
  root.position.set(center.x, 0, center.z);
  root.rotation.y = yaw;
  root.parent = parent;

  const frame = new SceneryMesh();
  const shadow = new SceneryMesh();
  const steel: Tint = [0.31, 0.33, 0.39];
  const dark: Tint = [0.095, 0.097, 0.134];
  const silver: Tint = [0.68, 0.675, 0.67];
  const ivory: Tint = [0.83, 0.79, 0.705];
  const coral: Tint = [0.96, 0.217, 0.14];
  const concrete: Tint = [0.493, 0.46, 0.47];

  // Trussed steel columns on weighted feet. Lights sit forward of the
  // cross-bracing, leaving the road and the horizon unobstructed.
  for (const s of [-1, 1]) {
    const x = 5.12 * s;
    frame.box(concrete, x, 0.155, 0, 1.04, 0.31, 1.75);
    frame.box(steel, x, 0.335, 0, 0.89, 0.053, 1.27);
    for (const z of [-0.42, 0.42]) {
      for (const d of [-0.31, 0.31]) {
        frame.box(steel, x + d, 2.868, z, 0.095, 5.01, 0.095);
        frame.box(dark, x + d, 0.515, z, 0.155, 0.31, 0.155);
      }
      for (let i = 0; i < 8; i++) {
        const d = i % 2 ? 0.30 : -0.30;
        const y = 0.37 + i * 0.621;
        frame.beam(silver, [x + d, y, z], [x - d, y + 0.62, z], 0.052);
        frame.beam(steel, [x - 0.30, y, z], [x + 0.30, y, z], 0.049);
      }
      frame.box(steel, s * 2.73, 5.35, z, 5.46, 0.102, 0.092);
      frame.box(steel, s * 2.73, 4.48, z, 5.46, 0.102, 0.092);
      // The upper crosspiece is shared; each side extends from the centre.
      for (let i = 0; i < 7; i++) {
        const y = i % 2 ? 4.49 : 5.35;
        frame.beam(silver, [s * 0.69 * i, y, z], [s * 0.69 * (i + 1), 9.84 - y, z], 0.064);
      }
    }
    frame.box(dark, x, 1.383, 0, 0.78, 1.99, 1.04);
    for (let i = 0; i < 4; i++) {
      const y = 0.68 + 0.448 * i;
      frame.beam(i === 3 ? ivory : coral, [x - 0.37, y - 0.155, -0.531], [x + 0.37, y + 0.155, -0.531], 0.196, 0.023);
    }
    frame.beam(steel, [x, 4.9, -0.41], [x, 4.9, 0.41], 0.089);
    frame.box(coral, s * 3.699, 0.099, -4.76, 0.067, 0.004, 7.84);
    // Project the column and the footing onto the ground.
    shadow.quad(dark, [x - 0.45, 0.074, 0.3], [x + 0.4, 0.074, 0.3], [x - 1.25, 0.074, -5], [x - 1.84, 0.074, -5]);
  }
  frame.box(dark, 0, 4.914, -0.516, 4.034, 0.876, 0.327);
  frame.box(steel, 0, 5.374, -0.648, 4.114, 0.068, 0.49);
  frame.box(silver, 0, 4.505, -0.704, 4.063, 0.037, 0.064);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.748;
    const lens: Tint = i === 0 ? [1, 0.68, 0.21] : i < 0 ? [1, 0.091, 0.098] : [0.232, 0.986, 0.597];
    frame.box(steel, x, 4.951, -0.697, 0.615, 0.615, 0.047);
    frame.box(dark, x, 4.951, -0.73, 0.572, 0.572, 0.025);
    frame.box(dark, x, 5.248, -0.814, 0.65, 0.039, 0.249);
    for (let j = 0; j < 20; j++) {
      const a = j * Math.PI / 10, b = (j + 1) * Math.PI / 10;
      frame.triangle(lens,
        [x + 0.227 * Math.sin(a), 4.947 + 0.227 * Math.cos(a), -0.757],
        [x + 0.227 * Math.sin(b), 4.947 + 0.227 * Math.cos(b), -0.757],
        [x, 4.947, -0.794], 0.7, 2.9);
    }
  }
  for (let row = 0; row < 2; row++) {
    const z = 0.48 * row;
    for (let col = 0; col < 16; col++) {
      const x = (col - 8) * 0.47;
      frame.quad((col + row) % 2 ? ivory : dark,
        [x, 0.099, z], [x, 0.099, z + 0.48], [x + 0.47, 0.099, z + 0.48], [x + 0.47, 0.099, z]);
    }
  }
  const frameMat = sceneryMaterial(scene, "endless.start.steel");
  frame.mesh(scene, "endless.start.structure", frameMat).parent = root;
  const shadowMat = sceneryMaterial(scene, "endless.start.shadow");
  shadowMat.emissiveColor = Color3.Black();
  shadowMat.alpha = 0.41;
  shadowMat.zOffset = -3;
  shadow.quad(dark, [-7, 0.074, -5], [3.63, 0.074, -5], [3.63, 0.074, -4.33], [-7, 0.074, -4.33]);
  shadow.mesh(scene, "endless.start.projection", shadowMat).parent = root;

  // Shift the clearing slightly forward so the spawn, gantry and first
  // acceleration zone all remain free of generated props.
  const forwardX = Math.sin(yaw);
  const forwardZ = Math.cos(yaw);
  const sceneryExclusion: SceneryExclusion = {
    x: center.x + forwardX * 16,
    z: center.z + forwardZ * 16,
    radius: 76,
  };

  return {
    sceneryExclusion,
    dispose(): void {
      root.dispose(false, false);
      frameMat.dispose();
      shadowMat.dispose();
    },
  };
}
