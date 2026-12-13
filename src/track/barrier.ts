import { Mesh, Scene, ShaderMaterial } from "../babylon";
import { SceneryMesh, type Tint } from "../world/sceneryMesh";

/** Concrete safety barrier with recessed joints, weathering and a painted
 * marker band. Keep the two collider rows untouched for Rapier. */
export function buildBarrier(scene: Scene, side: number, rows: number[], material: ShaderMaterial): Mesh {
  const g = new SceneryMesh();
  const concrete: Tint = [0.466, 0.455, 0.489];
  const bands = [
    { h: 0.04, color: [0.19, 0.18, 0.212], gain: 0.7 },
    { h: 0.236, color: concrete, gain: 0.67 },
    { h: 0.326, color: concrete, gain: 1.19 },
    { h: 1.078, color: concrete, gain: 1 },
    { h: 1.245, color: [0.851, 0.31, 0.236], gain: 1 },
    { h: 1.347, color: [0.93, 0.848, 0.734], gain: 1 },
    { h: 1.4, color: [0.21, 0.214, 0.237], gain: 1 },
  ] as const;
  for (let i = 0; i < rows.length; i += 6) {
    const n = (i + 6) % rows.length;
    const x = rows[i], z = rows[i + 2], x2 = rows[n], z2 = rows[n + 2];
    const dx = x2 - x, dz = z2 - z;
    const length = Math.max(0.01, Math.hypot(dx, dz));
    const nx = side * dz / length, nz = -side * dx / length;
    const rise = rows[i+1] - .02, nextRise = rows[n+1] - .02;
    let y = 0.018;
    for (const {h, color, gain} of bands) {
      const tint: Tint = h === 1.245 && i % 120 >= 60 ? [0.885, 0.797, 0.696] : color;
      g.quad(tint, [x, y + rise, z], [x2, y + nextRise, z2], [x2, h + nextRise, z2], [x, h + rise, z], gain * (0.984 + 0.016 * Math.sin(i)));
      y = h;
    }
    g.quad(concrete, [x, y + rise, z], [x2, y + nextRise, z2], [x2 + nx * 0.26, y + nextRise, z2 + nz * 0.26], [x + nx * 0.26, y + rise, z + nz * 0.26], 1.28);
    if (i % 30 === 0) {
      g.beam([0.16, 0.144, 0.174], [x, rise + 0.02, z], [x, y + rise, z], 0.03, 0.03);
      g.box([1, 0.78, 0.241], x - nx * 0.03, rise + 0.97, z - nz * 0.03, 0.108, 0.076, 0.108);
    }
  }
  return g.mesh(scene, `track.wall.${side}`, material);
}
