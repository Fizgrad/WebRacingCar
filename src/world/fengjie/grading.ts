import type { MapData, Network } from "./network";

// Streets have a gentler longitudinal grade than the survey. Spread each
// cut or fill over the slope before adding the flat road shoulder. Using
// upper and lower bounds handles neighbouring streets at different heights
// without cutting a trench around every bend in a mountain pass.
function coarse(relief: MapData["relief"], network: Network) {
  const { west, north, heights } = relief;
  const step = relief.step / 3;
  const rows = (heights.length - 1) * 3 + 1, cols = (heights[0].length - 1) * 3 + 1;
  const low = new Float32Array(rows * cols);
  const high = new Float32Array(rows * cols).fill(Infinity);
  const radius = Math.ceil(420 / step);
  for (const road of network.roads) {
    if (road.zone === "bridge") continue;
    for (const { x, y, z } of road.points) {
      const u = (x - west) / step, v = (z - north) / step;
      const a = Math.max(0, Math.round(u) - radius), b = Math.min(cols - 1, Math.round(u) + radius);
      const c = Math.max(0, Math.round(v) - radius), d = Math.min(rows - 1, Math.round(v) + radius);
      for (let j = c; j <= d; ++j) {
        const dz = (j - v) * step;
        for (let i = a; i <= b; ++i) {
          const dx = (i - u) * step, k = j * cols + i;
          const r = Math.sqrt(dx * dx + dz * dz);
          const rise = r * (.38 + .0018 * r);
          low[k] = Math.max(low[k], y - rise);
          high[k] = Math.min(high[k], y + rise);
        }
      }
    }
  }
  for (let j = 0; j < rows; ++j) {
    const a = Math.min(heights.length - 2, Math.floor(j / 3)), v = j / 3 - a;
    for (let i = 0; i < cols; ++i) {
      const b = Math.min(heights[0].length - 2, Math.floor(i / 3)), u = i / 3 - b;
      const near = (1 - u) * heights[a][b] + u * heights[a][b + 1];
      const far = (1 - u) * heights[a + 1][b] + u * heights[a + 1][b + 1];
      // Preserve the surveyed vertical scale above the game's reservoir
      // datum. Only the shoreline and the local road cut change the slope.
      const natural = 6 + Math.max(0, near * (1 - v) + far * v - 161);
      const k = j * cols + i;
      low[k] = low[k] > high[k] ? (low[k] + high[k]) / 2 : Math.max(low[k], Math.min(high[k], natural));
    }
  }
  return { west, north, rows, cols, step, grid: low };
}

// Interpolate the continuous ground through the sample centres. Catmull–Rom
// keeps the grade continuous where the mesh crosses a survey cell boundary.
function cubic(a: number, b: number, c: number, d: number, t: number) {
  return b + .5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (3*(b - c) + d - a)));
}

function row(grid: Float32Array, k: number, u: number) {
  return cubic(grid[k - 1], grid[k], grid[k + 1], grid[k + 2], u);
}

/** Bake one shared surface between terraces. In a hairpin the nearest
 * centreline can change by a whole storey from one sample to the next.
 * Blend road heights by distance and length before fitting the shoulders. */
export function grade(relief: MapData["relief"], network: Network) {
  const base = coarse(relief, network);
  const { west, north, grid, step, rows, cols } = base;
  function survey(x: number, z: number) {
    const u = Math.max(1, Math.min(cols - 2.01, (x - west) / step));
    const v = Math.max(1, Math.min(rows - 2.01, (z - north) / step));
    const i = Math.floor(u), j = Math.floor(v), k = i + j * cols;
    return cubic(row(grid, k - cols, u-i), row(grid, k, u-i), row(grid, k + cols, u-i),
      row(grid, k + 2 * cols, u-i), v-j);
  }

  const spacing = 8, reach = 84;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const road of network.roads) for (const p of road.points) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
  }
  const left = Math.floor((x0 - reach) / spacing) * spacing - 24;
  const top = Math.floor((z0 - reach) / spacing) * spacing - 24;
  const width = Math.ceil((x1 + reach - left) / spacing) + 4;
  const height = Math.ceil((z1 + reach - top) / spacing) + 4;
  const correction = new Float32Array(width * height);
  const weights = new Float32Array(width * height);
  for (const road of network.roads) {
    if (road.zone === "bridge") continue;
    // Equal-distance samples keep dense bend vertices from outweighing
    // the long straight on the other side of a valley.
    const n = Math.ceil(road.length / spacing);
    const stride = road.length / n;
    for (let l = 0; l < n; l++) {
      const { x, y, z } = road.at((l + .5) * stride);
      const a = Math.ceil((x - reach - left) / spacing), b = Math.floor((x + reach - left) / spacing);
      const c = Math.ceil((z - reach - top) / spacing), d = Math.floor((z + reach - top) / spacing);
      for (let j = c; j <= d; j++) {
        const dz = top + j * spacing - z;
        for (let i = a; i <= b; i++) {
          const dx = left + i * spacing - x;
          const r2 = dx * dx + dz * dz;
          const falloff = 1 - r2 / (reach * reach);
          if (falloff <= 0) continue;
          // Millions of samples at startup. Keep the cube as multiplies
          // so the hot loop doesn't call a general power function.
          const weight = stride * (falloff * falloff * falloff) / (1 + r2 / 240) ** 2;
          const k = j * width + i;
          correction[k] += y * weight;
          weights[k] += weight;
        }
      }
    }
  }
  for (let k = 0; k < correction.length; k++) {
    if (!weights[k]) continue;
    const x = left + k % width * spacing, z = top + Math.floor(k / width) * spacing;
    const w = weights[k];
    correction[k] = (correction[k] - w * survey(x, z)) / (w + .24);
  }
  return (x: number, z: number) => {
    const h = survey(x, z);
    const u = (x - left) / spacing, v = (z - top) / spacing;
    if (u < 1 || u >= width - 2 || v < 1 || v >= height - 2) return h;
    const i = Math.floor(u), j = Math.floor(v), k = i + j * width;
    return h + cubic(row(correction, k - width, u-i), row(correction, k, u-i),
      row(correction, k + width, u-i), row(correction, k + 2*width, u-i), v-j);
  };
}
