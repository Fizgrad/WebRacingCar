import { Mesh, Scene, ShaderMaterial, StandardMaterial, Vector3, VertexData } from "../babylon";
import { uploadGeometry } from "../render/geometry";

export type Vertex = [number, number, number];
// Opaque meshes can use the fourth vertex colour component as a finish id.
export const Finish = { stone: 1, enamel: 2, metal: 3, cloth: 4, wood: 5, lamp: 6, hide: 7 } as const;
export type Tint = readonly [number, number, number, finish?: (typeof Finish)[keyof typeof Finish]];

/** Batch a fixed piece of scenery into one vertex-colored draw. */
export class SceneryMesh {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  protected uvs?: number[];

  /** Attach a common value to the vertices added since the last group. */
  groupUV(u: number, v: number): void {
    this.uvs ??= [];
    while (this.uvs.length < (this.positions.length / 3) * 2) this.uvs.push(u, v);
  }

  /** Leave unprinted surfaces at the (0,0) sentinel in UV-enabled batches. */
  protected mapLastQuad(u0: number, v0: number, u1: number, v1: number): void {
    this.uvs ??= [];
    while (this.uvs.length < (this.positions.length / 3 - 4) * 2) this.uvs.push(0, 0);
    this.uvs.push(u0, v1, u1, v1, u1, v0, u0, v0);
  }

  private vertex(p: Vertex, tint: Tint, value: number): void {
    this.positions.push(p[0], p[1], p[2]);
    this.colors.push(tint[0] * value, tint[1] * value, tint[2] * value, tint[3] ?? Finish.stone);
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
    this.vertex(a, tint, value);
    this.vertex(b, tint, value);
    this.vertex(c, tint, value);
    this.vertex(d, tint, value);
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** A welded surface shares normals across both sides of its seam. */
  surface(
    tint: Tint,
    around: number,
    rows: number,
    at: (i: number, j: number) => Vertex,
    shade?: (i: number, j: number) => number,
    loopRows = false,
  ): void {
    const start = this.positions.length / 3;
    for (let j = 0; j < rows + (loopRows ? 0 : 1); j++) {
      for (let i = 0; i < around; i++) {
        this.vertex(at(i, j), tint, shade?.(i, j) ?? 1);
        if (j === rows) continue;
        const a = start + j * around,
          b = loopRows && j === rows - 1 ? start : a + around;
        const k = (i + 1) % around;
        this.indices.push(a + i, a + k, b + k, a + i, b + k, b + i);
      }
    }
  }

  /** A closed surface with one shared vertex at either pole. Only the
   * interior rings need a full complement of vertices and normals. */
  ovoid(
    tint: Tint, around: number, rows: number,
    at: (i: number, j: number) => Vertex,
    shade: (i: number, j: number) => number,
  ): void {
    const lower = this.positions.length / 3;
    this.surface(tint, around, rows-2, (i,j) => at(i,j+1), (i,j) => shade(i,j+1));
    const upper = lower + (rows-2)*around;
    const bottom = upper + around, top = bottom+1;
    this.vertex(at(0,0), tint, shade(0,0));
    this.vertex(at(0,rows), tint, shade(0,rows));
    for (let i = 0; i < around; i++) {
      const next = (i+1)%around;
      this.indices.push(bottom,lower+next,lower+i, upper+i,upper+next,top);
    }
  }

  /** Square or rectangular section between arbitrary endpoints. */
  beam(tint: Tint, start: Vertex, end: Vertex, width: number, depth = width): void {
    const a = Vector3.FromArray(start),
      b = Vector3.FromArray(end);
    const axis = b.subtract(a).normalize();
    const across = Vector3.Cross(Math.abs(axis.z) > 0.99 ? Vector3.Up() : Vector3.Forward(), axis).normalize();
    const up = Vector3.Cross(axis, across);
    function corner(p: Vector3, x: number, y: number): Vertex {
      return p
        .add(across.scale(0.5 * x * width))
        .addInPlace(up.scale(0.5 * y * depth))
        .asArray() as Vertex;
    }
    const ring = (p: Vector3) => [corner(p, -1, -1), corner(p, 1, -1), corner(p, 1, 1), corner(p, -1, 1)];
    this.prism(tint, ring(a), ring(b));
  }

  private prism(tint: Tint, left: Vertex[], right: Vertex[]): void {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(tint, left[i], left[j], right[j], right[i]);
    }
    this.quad(tint, left[3], left[2], left[1], left[0]);
    this.quad(tint, right[0], right[1], right[2], right[3]);
  }

  box(tint: Tint, x: number, y: number, z: number, w: number, h: number, d: number): void {
    const low = y-h/2, high = y+h/2;
    if (high <= low) return this.beam(tint, [x, low, z], [x, high, z], w, d);
    // The vertical beam's local axes are -X and +Z. Reuse that winding
    // without constructing a basis or allocating Babylon vectors per box.
    const a = x+w/2, b = x-w/2, c = z-d/2, e = z+d/2;
    this.prism(tint,
      [[a,low,c], [b,low,c], [b,low,e], [a,low,e]],
      [[a,high,c], [b,high,c], [b,high,e], [a,high,e]]);
  }

  /** Capture the solid structure before adding decorative details. */
  collisionData(): [Float32Array, Uint32Array] {
    return [new Float32Array(this.positions), new Uint32Array(this.indices)];
  }

  /** Place a local building in a shared district mesh. Normals are
   * computed afterwards, so the building and its trim only rotate once. */
  place(x: number, y: number, z: number, yaw: number, draw: () => void) {
    const start = this.positions.length, c = Math.cos(yaw), s = Math.sin(yaw);
    draw();
    for (let i=start; i<this.positions.length; i+=3) {
      const u = this.positions[i], v = this.positions[i+2];
      this.positions[i] = x + u*c + v*s;
      this.positions[i+1] += y;
      this.positions[i+2] = z - u*s + v*c;
    }
  }

  mesh(scene: Scene, name: string, material: StandardMaterial | ShaderMaterial): Mesh {
    const mesh = new Mesh(name, scene);
    const data = new VertexData();
    data.positions = this.positions;
    data.colors = this.colors;
    if (this.uvs) {
      while (this.uvs.length < this.positions.length / 3 * 2) this.uvs.push(0, 0);
      data.uvs = this.uvs;
    }
    data.indices = this.indices;
    data.normals = new Array<number>(this.positions.length);
    VertexData.ComputeNormals(this.positions, this.indices, data.normals, { useRightHandedSystem: true });
    uploadGeometry(mesh, data);
    mesh.isPickable = false;
    mesh.material = material;
    return mesh;
  }
}
