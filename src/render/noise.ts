import { RawTexture, Scene } from "../babylon";

/** One repeatable 256² tile for all landscape materials. Channels hold grain,
 * value noise, fractal noise and ridges. Mipmaps filter all scales in motion. */
export function createNoise(scene: Scene): RawTexture {
  const size = 256;
  let seed = 0x52ca331b;
  const grid = Float32Array.from({ length: size * size }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  function noise(x: number, y: number, step: number): number {
    const xi = x - x % step, yi = y - y % step;
    const nx = (xi + step) % size, ny = (yi + step) % size;
    const u = (x - xi) / step, v = (y - yi) / step;
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const top = grid[yi * size + xi] * (1 - a) + grid[yi * size + nx] * a;
    const bottom = grid[ny * size + xi] * (1 - a) + grid[ny * size + nx] * a;
    return top * (1 - b) + bottom * b;
  }
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const a = noise(x, y, 32), b = noise(x, y, 16), c = noise(x, y, 8);
      const d = noise(x, y, 4), e = noise(x, y, 2);
      pixels[4 * i] = 255 * grid[i];
      pixels[4 * i + 1] = 255 * c;
      pixels[4 * i + 2] = 255 * (0.45 * a + 0.255 * b + 0.156 * c + 0.091 * d + 0.048 * e);
      pixels[4 * i + 3] = 255 * Math.abs(2 * (b * 0.57 + d * 0.31 + grid[i] * 0.12) - 1);
    }
  }
  const texture = RawTexture.CreateRGBATexture(new Uint8Array(pixels.buffer), size, size, scene, true, false);
  texture.name = "landscape.noise";
  texture.wrapU = texture.wrapV = RawTexture.WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0 ? 2 : 4;
  return texture;
}
