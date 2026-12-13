import type { Vec2 } from "../../track/spline";
import type { RoadClearance } from "../../track/clearance";

export interface Frame extends Vec2 {
  yaw: number;
}

export function move(p: Frame, lateral: number, along = 0): Frame {
  const sn = Math.sin(p.yaw),
    cs = Math.cos(p.yaw);
  return { x: p.x + cs * lateral + sn * along, z: p.z - sn * lateral + cs * along, yaw: p.yaw };
}

/** Measure in road metres, not spline points. Endlessly appended routes
 * keep their existing plots; periodic streets wrap cleanly at the seam. */
export class Street {
  private path: readonly Vec2[] = [];
  private lengths: number[] = [];
  length = 0;
  block = 56;

  constructor(readonly clearance: RoadClearance) {}
  setCenterline(points: readonly Vec2[]) {
    if (points !== this.path || points.length < this.lengths.length) this.lengths = [0];
    this.path = points;
    this.clearance.setCenterline(points);
    if (points.length < 2) return;
    const dist = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.z - a.z);
    for (let i = this.lengths.length; i < points.length; i++) {
      this.lengths.push(this.lengths[i - 1] + dist(points[i - 1], points[i]));
    }
    this.length = this.lengths.at(-1)!;
    if (this.clearance.closed) {
      this.length += dist(points.at(-1)!, points[0]);
      this.block = this.length / Math.max(1, Math.round(this.length / 56));
    }
  }
  at(s: number): Frame {
    const { length, path, lengths } = this;
    if (this.clearance.closed) s = ((s % length) + length) % length;
    let lo = 0,
      hi = this.clearance.closed ? path.length : path.length - 1;
    while (lo + 1 < hi) {
      const m = (lo + hi) >>> 1;
      if (lengths[m] <= s) lo = m;
      else hi = m;
    }

    const a = path[lo],
      b = path[hi % path.length],
      yaw = Math.atan2(b.x - a.x, b.z - a.z);
    return move({ ...a, yaw }, 0, s - lengths[lo]);
  }
  // Z is monotone on the endless highway. Use a bounded part of the
  // cumulative length array even after a long drive.
  range(p: Vec2, streaming: boolean, radius: number): [number, number] {
    const max = Math.ceil(this.length / this.block - 1e-8) - 1;
    if (!streaming) return [0, max];
    const index = (z: number) => {
      let lo = 0,
        hi = this.path.length - 1;
      while (lo + 1 < hi) {
        const m = (lo + hi) >>> 1;
        if (this.path[m].z <= z) lo = m;
        else hi = m;
      }
      return Math.floor(this.lengths[lo] / this.block);
    };
    return [Math.max(0, index(p.z - radius) - 1), Math.min(max, index(p.z + radius) + 1)];
  }
}

export interface Lot extends Frame {
  w: number;
  d: number;
}

export function available(plot: Lot, clearance: RoadClearance, occupied: readonly Lot[], shoulder = 0.64) {
  const { w, d } = plot;
  // Disks cover adjacent slices of the entire footprint, not just its centre.
  // On a hairpin the far wall may be closer to another lane than the shopfront.
  const nx = Math.ceil(w / 3),
    nz = Math.ceil(d / 3);
  const r = 0.5 * Math.hypot(w / nx, d / nz);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const p = move(plot, ((i + 0.5) / nx - 0.5) * w, ((j + 0.5) / nz - 0.5) * d);
      if (!clearance.allows(p.x, p.z, r, shoulder)) return false;
    }

  for (const b of occupied) {
    const x = plot.x - b.x,
      z = plot.z - b.z;
    if (Math.abs(x) > w + d + b.w + b.d || Math.abs(z) > w + d + b.w + b.d) continue;
    const separated = (angle: number) => {
      const projection = (p: Lot) => Math.abs(Math.cos(angle - p.yaw)) * p.w + Math.abs(Math.sin(angle - p.yaw)) * p.d;
      return 2 * Math.abs(x * Math.cos(angle) - z * Math.sin(angle)) > projection(b) + projection(plot) + 0.08;
    };
    if (![b.yaw, plot.yaw, b.yaw + Math.PI / 2, plot.yaw + Math.PI / 2].some(separated)) return false;
  }
  return true;
}
