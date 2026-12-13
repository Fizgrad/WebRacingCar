import type { CarSpec } from "./cars";
import { alloy, carbon, Coachwork, glass, mix, recess, reverse, running, tail, type Finish, type Point } from "./coachwork";

export function addFascias(
  body: Coachwork, car: CarSpec, bend: number,
  frontWidth: number, rearWidth: number, top: (x: number, z: number) => Point,
): void {
  const apex = car.id === "apex-rs";
  const retro = car.id === "retro-wedge";
  const length = car.chassisHalf.z;
  // Follow the rolled corners of the nose and bumper, including lamp lenses.
  function strip(
    mat: Finish, face: number, x0: number, x1: number, y0: number, y1: number,
    h: number, lift = 0.008, rake = 0,
  ): void {
    const width = face > 0 ? frontWidth : rearWidth;
    body.patch(mat, Math.max(1, Math.ceil(16 * Math.abs(x1 - x0))), 1, (u, v) => {
      const x = mix(x0, x1, u) + v * rake;
      return [x, mix(y0, y1, u) + v * h, face * (length - bend * (x / width) ** 4 + lift)];
    });
  }
  for (const face of [-1, 1]) {
    const w = face > 0 ? frontWidth : rearWidth;
    body.patch(carbon, 24, 2, (u, v) => {
      const x = (2 * u - 1) * (w + 0.072);
      return [x, -0.295, face * (length - bend * (x / w) ** 4 + mix(-0.26, 0.085, v))];
    });
    strip(carbon, face, -w - 0.072, w + 0.072, -0.327, -0.327, 0.044, 0.085);
  }

  // Recessed intakes and engine grille.
  strip(recess, 1, -0.38, 0.38, -0.243, -0.243, 0.218);
  for (let i = 0; i < 5; i++) {
    const y = -0.225 + i * 0.041;
    strip(carbon, 1, -0.374, 0.374, y, y, 0.011, 0.017);
  }
  strip(carbon, -1, -0.805, 0.805, -0.278, -0.278, 0.127, 0.026);
  strip(recess, -1, -0.63, 0.63, -0.25, -0.25, 0.088, 0.043);
  if (retro) strip(recess, -1, -0.824, 0.824, 0.103, 0.103, 0.244, 0.012);
  if (apex) {
    strip(glass, -1, -0.83, 0.83, 0.212, 0.212, 0.096, 0.015);
    strip(tail, -1, -0.793, 0.793, 0.255, 0.255, 0.023, 0.028);
  }
  for (const s of [-1, 1]) {
    strip(recess, 1, s * 0.427, s * 0.775, -0.246, -0.23, 0.242, 0.015, s * 0.052);
    strip(recess, -1, s * 0.46, s * 0.746, -0.124, -0.099, 0.159, 0.022, s * 0.05);
    for (let i = 0; i < 4; i++) {
      strip(carbon, 1, s * 0.476, s * 0.759, -0.216 + i * 0.053, -0.205 + i * 0.053, 0.014, 0.035);
      strip(carbon, -1, s * 0.49, s * 0.75, -0.1 + i * 0.031, -0.077 + i * 0.031, 0.012, 0.038);
    }
    // Headlamp housings and daytime running lights wrap onto the hood.
    const headlamp = (u: number, v: number, lift: number): Point => {
      const x = 0.53 + 0.38 * u + 0.032 * v;
      const z = length - 0.094 - (retro ? 0.055 : 0.192) * u - 0.266 * v;
      const p = top(s * x, z);
      return [p[0], p[1] + lift, p[2]];
    };
    body.patch(glass, 12, 6, (u, v) => headlamp(u, v, 0.009));
    for (let i = 0; i < (retro ? 1 : 2); i++) {
      body.patch(running, 10, 2, (u, v) => headlamp(0.08 + 0.84 * u, 0.14 + 0.37 * i + 0.112 * v, 0.016));
    }
    strip(running, 1, s * 0.51, s * 0.754, 0.053, 0.067, 0.019, 0.023);

    if (retro) {
      for (const x of [0.49, 0.706]) {
        const z = -length + bend * (x / rearWidth) ** 4 - 0.05;
        body.ring(carbon, s * x, 0.226, z, 0.105, 0.104, 0.052);
        body.ring(glass, s * x, 0.226, z, 0, 0.105);
        body.ring(tail, s * x, 0.226, z - 0.004, 0.037, 0.089);
        body.ring(reverse, s * x, 0.226, z - 0.008, 0, 0.031);
      }
    } else if (apex) {
      strip(glass, -1, s * 0.406, s * 0.829, 0.177, 0.21, 0.108, 0.031);
      strip(tail, -1, s * 0.389, s * 0.802, 0.253, 0.273, 0.026, 0.04);
      for (let i = 0; i < 7; i++) {
        const x = 0.487 + i * 0.04;
        const y = 0.208 + i * 0.003;
        strip(tail, -1, s * x, s * (x + 0.022), y, y, 0.036, 0.044, s * 0.015);
      }
      strip(reverse, -1, s * 0.38, s * 0.462, 0.211, 0.211, 0.023, 0.045);
    } else {
      strip(glass, -1, s * 0.135, s * 0.835, 0.139, 0.2, 0.133, 0.018);
      for (let i = 0; i < 3; i++) {
        const x = 0.218 + i * 0.183;
        const y = 0.194 + i * 0.016;
        strip(tail, -1, s * x, s * (x + 0.087), y + 0.052, y, 0.024, 0.034);
        strip(tail, -1, s * (x + 0.087), s * (x + 0.175), y, y + 0.073, 0.024, 0.034);
      }
      strip(reverse, -1, s * 0.146, s * 0.23, 0.163, 0.17, 0.021, 0.038);
    }
    const exhaust = apex ? 0.091 : retro ? 0.548 : 0.318;
    for (const x of (apex ? [exhaust] : [exhaust, exhaust + 0.152])) {
      const z = -length + bend * (x / rearWidth) ** 4 - 0.122;
      body.ring(alloy, s * x, -0.184, z, 0.079, 0.081, 0.18);
      body.ring(alloy, s * x, -0.184, z, 0.061, 0.079);
      body.ring(recess, s * x, -0.184, z + 0.002, 0, 0.061);
    }
    for (const x of [0.243, 0.448, 0.66]) {
      body.fin(carbon, s * x, 0.026, [[-0.349, -length - 0.122], [-0.16, -length - 0.043], [-0.306, -length + 0.369]]);
    }
    strip(carbon, -1, s * 0.28, s * 0.365, -0.037, 0.084, 0.036, 0.019);
    // Panel shut lines along the hood and rear deck.
    for (const face of [-1, 1]) {
      body.patch(carbon, 1, 22, (u, v) => {
        const p = top(s * (0.472 + v * 0.24 + u * 0.009), face * mix(length - 0.045, 0.78, v));
        return [p[0], p[1] + 0.004, p[2]];
      });
    }
  }

  // Enamel 07 plate, cut into simple strokes so no font texture is needed.
  strip(carbon, -1, -0.265, 0.265, -0.088, -0.088, 0.173, 0.036);
  strip([0.8, 0.79, 0.68, 0], -1, -0.242, 0.242, -0.07, -0.07, 0.137, 0.039);
  for (const x of [-0.089, 0.026]) strip(recess, -1, x, x + 0.064, 0.034, 0.034, 0.014, 0.044);
  for (const x of [0.026, 0.077]) strip(recess, -1, x, x + 0.014, -0.046, -0.046, 0.08, 0.044);
  strip(recess, -1, 0.026, 0.091, -0.047, -0.047, 0.014, 0.044);
  strip(recess, -1, -0.058, -0.041, -0.046, -0.046, 0.08, 0.044, -0.03);
  for (let i = -2; i <= 2; i++) strip(alloy, -1, i * 0.063 - 0.021, i * 0.063 + 0.021, 0.132, 0.132, 0.021, 0.032, 0.012);

  // Slats across the engine cover and nose ducts.
  for (const face of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      body.patch(carbon, 16, 1, (u, v) => {
        const p = top((2 * u - 1) * 0.44, face * (length - 0.155 - i * 0.064 - v * 0.038));
        return [p[0], p[1] + 0.01 + v * 0.009, p[2]];
      });
    }
  }
  strip(tail, -1, -0.17, 0.17, 0.375, 0.375, 0.022, 0.018);
}

export function addWing(body: Coachwork, car: CarSpec, paint: Finish): void {
  const retro = car.id === "retro-wedge";
  const apex = car.id === "apex-rs";
  const h = retro ? 0.765 : apex ? 0.867 : 0.665;
  const w = retro ? 0.899 : apex ? 1.01 : 0.96;
  const z = -car.chassisHalf.z + 0.167;
  const foil = retro ? paint : carbon;
  const wing = (x: number, v: number, offset: number): Point => [
    x * w, h + 0.042 * v ** 2 + (apex ? 0.025 : 0.049) * x ** 4 + offset,
    z + 0.145 - 0.34 * v + (apex ? 0.035 : 0.106) * x ** 2,
  ];
  for (const lift of [0, -0.043]) body.patch(foil, 22, 6, (u, v) => wing(2 * u - 1, v, lift));
  for (const v of [0, 1]) body.patch(foil, 22, 1, (u, t) => wing(2 * u - 1, v, -0.043 * t));
  for (const s of [-1, 1]) {
    if (retro) {
      body.fin(foil, s * 0.835, 0.097, [[0.231, z - 0.027], [h + 0.119, z - 0.139], [h + 0.066, z + 0.273], [0.361, z + 0.633]]);
    } else {
      body.fin(foil, s * 0.393, 0.046, [[0.417, z + 0.316], [h + 0.053, z + 0.116], [h + 0.042, z + 0.013], [0.456, z + 0.155]]);
      body.fin(foil, s * w, 0.027, [[h - 0.091, z - 0.131], [h + 0.15, z - 0.181], [h + 0.128, z + 0.221], [h + 0.035, z + 0.251]]);
    }
  }
}
