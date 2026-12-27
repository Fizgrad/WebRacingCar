import { Mesh, Scene, ShaderMaterial, VertexData } from "../babylon";
import { uploadGeometry } from "../render/geometry";

export type Point = [number, number, number];
// The fourth channel selects one finish for the entire patch. The first
// three hold colour on opaque parts or panel UV and type on clear parts.
export type Finish = readonly [number, number, number, number];
export const carbon: Finish = [0.083, 0.092, 0.112, 0];
export const composite: Finish = [0.083, 0.092, 0.112, 14];
export const recess: Finish = [0.022, 0.025, 0.037, 0];
export const alloy: Finish = [0.42, 0.44, 0.46, 3];
export const glass: Finish = [0.026, 0.047, 0.072, 2];
export const tail: Finish = [0.97, 0.02, 0.025, 4];
export const running: Finish = [0.88, 0.96, 1, 5];
export const grille: Finish = [0.084, 0.094, 0.104, 8];
export const lens: Finish = [0.246, 0.019, 0.024, 9];
export const reverse: Finish = [0.36, 0.39, 0.41, 6];

export function mix(a: number, b: number, f: number): number {
  return a + (b - a) * f;
}

/** Indexed patches share normals internally, but not across panel seams.
 * One draw for the complete body, plus one per moving wheel. */
export class Coachwork {
  private positions: number[] = [];
  private indices: number[] = [];
  private colors: number[] = [];
  private shellEdges: number[] = [];
  private shellClosed = false;

  // Wheel radii occupy the fractional part of a separate finish range.
  constructor(private readonly wheelRadius = 0) {}

  get vertexCount() { return this.positions.length / 3; }

  /** Only the painted body shell shares its edges. Panel gaps, wings and
   * trim added afterwards intentionally keep sharp, separate normals. */
  closeShell(): void {
    this.shellClosed = true;
  }

  private blendEdges(normals: number[]): void {
    const edges = new Map<string, number>();
    for (const i of this.shellEdges) {
      const j = i * 3;
      const key = this.positions.slice(j, j + 3).map(x => Math.round(x * 100000)).join(":");
      const k = edges.get(key);
      if (k === undefined) {
        edges.set(key, j);
        continue;
      }
      const dot = normals[k] * normals[j] + normals[k + 1] * normals[j + 1] + normals[k + 2] * normals[j + 2];
      const sign = dot < 0 ? -1 : 1;
      const x = normals[k] + sign * normals[j];
      const y = normals[k + 1] + sign * normals[j + 1];
      const z = normals[k + 2] + sign * normals[j + 2];
      const len = Math.hypot(x, y, z) || 1;
      normals[k] = x / len;
      normals[k + 1] = y / len;
      normals[k + 2] = z / len;
      for (let a = 0; a < 3; a++) normals[j + a] = normals[k + a] * sign;
    }
  }

  patch(
    surface: Finish | ((u: number, v: number) => Finish),
    columns: number,
    rows: number,
    sample: (u: number, v: number) => Point,
  ): void {
    const stride = columns + 1;
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= columns; x++) {
        const finish = typeof surface === "function" ? surface(x/columns,y/rows) : surface;
        const i = this.positions.length / 3;
        if (!this.shellClosed && finish[3] === 1 && (!x || !y || x === columns || y === rows)) {
          this.shellEdges.push(i);
        }
        this.positions.push(...sample(x / columns, y / rows));
        this.colors.push(finish[0], finish[1], finish[2], finish[3] + (this.wheelRadius ? 16 + this.wheelRadius : 0));
        if (x && y) this.indices.push(i - stride - 1, i - stride, i, i - stride - 1, i, i - 1);
      }
    }
  }

  quad(finish: Finish, a: Point, b: Point, c: Point, d: Point): void {
    this.patch(finish, 1, 1, (x, y) => y ? (x ? c : d) : (x ? b : a));
  }

  /** Extrude a polygon in the YZ plane, for fins and wing supports. */
  fin(finish: Finish, x: number, thickness: number, yz: [number, number][]): void {
    const face = (side: number, i: number): Point => [x + side * thickness / 2, ...yz[i]];
    for (let i = 0; i < yz.length; i++) {
      const next = (i + 1) % yz.length;
      this.quad(finish, face(-1, i), face(1, i), face(1, next), face(-1, next));
    }
    for (const side of [-1, 1]) {
      for (let i = 2; i < yz.length; i++) {
        this.quad(finish, face(side, 0), face(side, i - 1), face(side, i), face(side, i));
      }
    }
  }

  /** Revolve a cross-section around the longitudinal axis. */
  ring(finish: Finish, x: number, y: number, z: number, r0: number, r1: number, depth = 0): void {
    this.patch(finish, 24, 1, (u, v) => {
      const r = mix(r0, r1, v);
      const angle = u * 2 * Math.PI;
      return [x + r * Math.cos(angle), y + r * Math.sin(angle), z + depth * v];
    });
  }

  mesh(name: string, scene: Scene, material: ShaderMaterial): Mesh {
    const data = new VertexData();
    data.positions = this.positions;
    data.indices = this.indices;
    data.colors = this.colors;
    const normals: number[] = [];
    VertexData.ComputeNormals(this.positions, this.indices, normals, { useRightHandedSystem: true });
    this.blendEdges(normals);
    data.normals = normals;
    const mesh = new Mesh(name, scene);
    uploadGeometry(mesh, data);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.hasVertexAlpha = false;
    return mesh;
  }
}

/** Smooth tube with parallel cross-sections perpendicular to the centreline. */
export function tube(body: Coachwork, mat: Finish, radius: number, a: Point, b: Point, tip = radius) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const h = Math.hypot(dx, dz), len = Math.hypot(h, dy);
  const x = h ? dx / h : 1, z = h ? dz / h : 0;
  body.patch(mat, 12, 1, (u, v) => {
    const r = mix(radius, tip, v), f = u * Math.PI * 2;
    const along = Math.sin(f) * r / len, side = Math.cos(f) * r;
    return [
      a[0] + v * dx + side * z - x * dy * along,
      a[1] + v * dy + h * along,
      a[2] + v * dz - side * x - z * dy * along,
    ];
  });
}
