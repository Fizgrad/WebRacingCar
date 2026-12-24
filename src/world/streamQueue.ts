import type { Vec2 } from "../track/spline";

interface Job {
  x: number;
  z: number;
  distance: number;
  run: () => void;
}

/** One list per layer. A fresh spatial query replaces that layer's outdated
 * work, including jobs left behind by a map jump, without disturbing others. */
export class StreamJobs {
  arriving = false;
  readonly list: Job[] = [];

  clear() {
    this.list.length = 0;
  }

  add(p: Vec2, distance: number, run: () => void) {
    this.list.push({ x: p.x, z: p.z, distance, run });
  }
}

export class StreamQueue {
  private readonly layers: StreamJobs[] = [];

  layer() {
    const jobs = new StreamJobs();
    this.layers.push(jobs);
    return jobs;
  }

  set arriving(value: boolean) {
    for (const jobs of this.layers) jobs.arriving = value;
  }

  get pending() {
    let count = 0;
    for (const layer of this.layers) count += layer.list.length;
    return count;
  }

  clear() {
    for (const jobs of this.layers) jobs.clear();
  }

  /** Contacts are installed synchronously by each layer. Only the outer
   * ring consumes this budget. At a standstill after a jump, fill the
   * driver's view first. Once moving, follow the actual velocity. */
  run(p: Vec2 & { yaw?: number }, velocity?: Vec2, budgetMs = 2.3, limit = 4) {
    const vx = velocity?.x ?? 0, vz = velocity?.z ?? 0;
    const speed = Math.hypot(vx, vz);
    const lead = Math.min(1.8, 90 / Math.max(1, speed));
    const facing = p.yaw === undefined ? 0 : 48 * Math.max(0, 1 - speed / 4);
    const lookX = lead * vx + facing * Math.sin(p.yaw ?? 0);
    const lookZ = lead * vz + facing * Math.cos(p.yaw ?? 0);
    const deadline = performance.now() + budgetMs;
    for (let n = 0; n < limit; n++) {
      let best = Infinity, index = 0;
      let source: Job[] | undefined;
      for (const { list } of this.layers) {
        for (let i = 0; i < list.length; i++) {
          const { x, z, distance } = list[i];
          const dx = x - p.x, dz = z - p.z;
          const ahead = (dx * lookX + dz * lookZ) / Math.max(1, Math.hypot(dx, dz));
          const cost = distance - .74 * ahead;
          if (cost < best) {
            best = cost;
            source = list;
            index = i;
          }
        }
      }
      if (!source) break;
      const job = source[index];
      source[index] = source[source.length - 1];
      source.pop();
      job.run();
      if (performance.now() >= deadline) break;
    }
  }
}
