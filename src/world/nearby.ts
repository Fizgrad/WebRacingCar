import type { Vec2 } from "../track/spline";

/** Read-only index of road samples. A drive only visits the cells within
 * range. Nothing generated at a sample is retained here. */
export function indexSamples(points: readonly Vec2[]) {
  const cells = new Map<number, number[]>();
  const cell = (v: number) => Math.floor(v / 128);
  const key = (x: number, z: number) => x + 1024 * z;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], k = key(cell(p.x), cell(p.z));
    let list = cells.get(k);
    if (!list) cells.set(k, list = []);
    list.push(i);
  }
  const found: number[] = [];
  return ({ x, z }: Vec2, radius: number) => {
    found.length = 0;
    for (let u = cell(x - radius); u <= cell(x + radius); u++) {
      for (let v = cell(z - radius); v <= cell(z + radius); v++) {
        const list = cells.get(key(u, v));
        if (!list) continue;
        for (const i of list) {
          const p = points[i];
          if ((p.x - x) ** 2 + (p.z - z) ** 2 <= radius * radius) found.push(i);
        }
      }
    }
    return found;
  };
}
