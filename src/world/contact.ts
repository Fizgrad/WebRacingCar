import { Color3, Mesh, Scene, StandardMaterial, TransformNode, VertexData } from "../babylon";

export function contactMaterial(scene: Scene): StandardMaterial {
  const mat = new StandardMaterial("memory.contact", scene);
  mat.disableLighting = true;
  mat.emissiveColor = new Color3(0.038, 0.026, 0.069);
  mat.backFaceCulling = false;
  mat.zOffset = -1;
  mat.alpha = 0.56;
  return mat;
}

/** Soft, ground-bound footprints, batched per encounter. The shadows stay
 * on the grass even when the object above them drifts or levitates. */
export class Footprints {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  spot(x: number, z: number, width: number, depth: number, strength = 1): void {
    const n = 20;
    let row = 0;
    for (const [radius, alpha] of [[0.001, 1], [0.47, 0.81], [0.77, 0.25], [1, 0]]) {
      const start = this.positions.length / 3;
      for (let j = 0; j < n; j++) {
        const a = Math.PI * 2 * j / n;
        this.positions.push(x + Math.cos(a) * width * radius, 0.026, z + Math.sin(a) * depth * radius);
        this.colors.push(1, 1, 1, alpha * strength);
        if (row > 0) {
          const i = start + j, next = start + (j + 1) % n;
          this.indices.push(i - n, next - n, i, i, next - n, next);
        }
      }
      row++;
    }
  }

  attach(parent: TransformNode, material: StandardMaterial): void {
    if (!this.positions.length) return;
    const mesh = new Mesh(parent.name + ".contact", parent.getScene());
    const data = new VertexData();
    data.positions = this.positions;
    data.indices = this.indices;
    data.colors = this.colors;
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.hasVertexAlpha = true;
    mesh.isPickable = false;
    mesh.parent = parent;
  }
}
