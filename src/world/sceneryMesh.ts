import { Color3, Mesh, Scene, StandardMaterial, Vector3, VertexData } from "../babylon";

export type Vertex = [number, number, number];
export type Tint = readonly [number, number, number];

/** Batch a fixed piece of scenery into one vertex-colored draw. */
export class SceneryMesh {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  private vertex(p: Vertex, tint: Tint, value: number): void {
    this.positions.push(...p);
    this.colors.push(tint[0] * value, tint[1] * value, tint[2] * value, 1);
  }

  triangle(tint: Tint, a: Vertex, b: Vertex, c: Vertex, base = 1, tip = 1): void {
    const i = this.positions.length / 3;
    this.vertex(a, tint, base);
    this.vertex(b, tint, base);
    this.vertex(c, tint, tip);
    this.indices.push(i, i + 1, i + 2);
  }

  quad(tint: Tint, a: Vertex, b: Vertex, c: Vertex, d: Vertex, value = 1): void {
    const i = this.positions.length / 3;
    for (const p of [a, b, c, d]) this.vertex(p, tint, value);
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** Square or rectangular section between arbitrary endpoints. */
  beam(tint: Tint, start: Vertex, end: Vertex, width: number, depth = width): void {
    const a = Vector3.FromArray(start), b = Vector3.FromArray(end);
    const axis = b.subtract(a).normalize();
    const across = Vector3.Cross(Math.abs(axis.z) > 0.99 ? Vector3.Up() : Vector3.Forward(), axis).normalize();
    const up = Vector3.Cross(axis, across);
    function corner(p: Vector3, x: number, y: number): Vertex {
      return p.add(across.scale(0.5 * x * width)).addInPlace(up.scale(0.5 * y * depth)).asArray() as Vertex;
    }
    const ring = (p: Vector3) => [corner(p, -1, -1), corner(p, 1, -1), corner(p, 1, 1), corner(p, -1, 1)];
    const left = ring(a), right = ring(b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(tint, left[i], left[j], right[j], right[i]);
    }
    this.quad(tint, left[3], left[2], left[1], left[0]);
    this.quad(tint, right[0], right[1], right[2], right[3]);
  }

  box(tint: Tint, x: number, y: number, z: number, w: number, h: number, d: number): void {
    this.beam(tint, [x, y - h / 2, z], [x, y + h / 2, z], w, d);
  }

  mesh(scene: Scene, name: string, material: StandardMaterial): Mesh {
    const mesh = new Mesh(name, scene);
    const data = new VertexData();
    data.positions = this.positions;
    data.colors = this.colors;
    data.indices = this.indices;
    data.normals = [];
    VertexData.ComputeNormals(this.positions, this.indices, data.normals, { useRightHandedSystem: true });
    data.applyToMesh(mesh);
    mesh.isPickable = false;
    mesh.material = material;
    return mesh;
  }
}

export function sceneryMaterial(scene: Scene, name: string, unlit = false): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  material.twoSidedLighting = true;
  material.disableLighting = unlit;
  material.emissiveColor = unlit ? Color3.White() : new Color3(0.12, 0.115, 0.15);
  return material;
}
