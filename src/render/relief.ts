/** Smooth deterministic lattice independent of the camera and of track seeds. */
function value(x: number, z: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function noise2(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const a = x - xi, b = z - zi;
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const lo = value(xi, zi) * (1 - u) + value(xi + 1, zi) * u;
  const hi = value(xi, zi + 1) * (1 - u) + value(xi + 1, zi + 1) * u;
  return lo * (1 - v) + hi * v;
}

/** Rotating each octave and folding the valleys produces continuous, branching
 * ridgelines. Domain warping keeps the drainage off the axes of the grid. */
export function crags(x: number, z: number): number {
  let u = x + 0.51 * noise2(x + 39, z);
  let v = z + 0.45 * noise2(z + 73, x);
  let gain = 0.51;
  let height = 0;
  for (let i = 0; i < 6; i++) {
    const crest = 1 - Math.abs(2 * noise2(u, v) - 1);
    height += gain * crest * crest;
    gain *= 0.55;
    const next = u * 1.61 + v * 1.27;
    v = v * 1.61 - u * 1.27;
    u = next;
  }
  return height;
}
