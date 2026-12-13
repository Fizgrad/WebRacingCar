import { tangentAt, type Vec2 } from "./spline";

interface Segment {
  x: number;
  z: number;
  dx: number;
  dz: number;
  inverse: number;
}

const CELL = 24;
const cell = (metres: number) => Math.floor(metres / CELL);

/** Index the complete asphalt centreline, not just the local tangent or
 * individual samples. A site inside a hairpin can touch several strips. */
export class RoadClearance {
  private cells = new Map<string, Segment[]>();
  private points: readonly Vec2[] = [];
  private count = 0;

  constructor(
    readonly halfWidth: number,
    readonly closed = false,
    readonly apron = false,
  ) {}

  setCenterline(points: readonly Vec2[]) {
    if (points === this.points && points.length === this.count) return;
    if (points !== this.points || points.length < this.count || this.closed) {
      this.cells.clear();
      this.count = 0;
    }
    this.points = points;
    if (points.length < 2) return;
    if (this.count === 0 && this.apron && !this.closed) {
      const { x, z } = tangentAt(points, 0);
      this.add({ x: points[0].x - 16 * x, z: points[0].z - 16 * z }, points[0]);
    }
    for (let i = Math.max(1, this.count); i < points.length; i++) this.add(points[i - 1], points[i]);
    if (this.closed) this.add(points[points.length - 1], points[0]);
    this.count = points.length;
  }

  private add(a: Vec2, b: Vec2) {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const segment = { ...a, dx, dz, inverse: 1 / Math.max(1e-10, dx * dx + dz * dz) };
    for (let i = cell(Math.min(a.x, b.x)); i <= cell(Math.max(a.x, b.x)); i++) {
      for (let j = cell(Math.min(a.z, b.z)); j <= cell(Math.max(a.z, b.z)); j++) {
        const key = i + ":" + j;
        let bucket = this.cells.get(key);
        if (!bucket) this.cells.set(key, (bucket = []));
        bucket.push(segment);
      }
    }
  }

  allows(x: number, z: number, radius: number, shoulder = 1.35): boolean {
    const r = this.halfWidth + shoulder + radius;
    for (let i = cell(x - r); i <= cell(x + r); i++) {
      for (let j = cell(z - r); j <= cell(z + r); j++) {
        const bucket = this.cells.get(i + ":" + j);
        if (!bucket) continue;
        for (const seg of bucket) {
          const u = x - seg.x,
            v = z - seg.z;
          const t = Math.max(0, Math.min(1, (u * seg.dx + v * seg.dz) * seg.inverse));
          if ((u - t * seg.dx) ** 2 + (v - t * seg.dz) ** 2 < r * r) return false;
        }
      }
    }
    return true;
  }
}
