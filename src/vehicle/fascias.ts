import type { CarSpec } from "./cars";
import { alloy, carbon, Coachwork, glass, grille, lens, mix, recess, reverse, running, tail, type Finish, type Point } from "./coachwork";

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
  strip(grille, 1, -0.38, 0.38, -0.243, -0.243, 0.218, 0.018);
  for (let i = 0; i < 5; i++) {
    const y = -0.225 + i * 0.041;
    strip(carbon, 1, -0.374, 0.374, y, y, 0.011, 0.029);
  }
  strip(carbon, -1, -0.805, 0.805, -0.278, -0.278, 0.127, 0.026);
  strip(grille, -1, -0.63, 0.63, -0.25, -0.25, 0.088, 0.043);
  if (retro) strip(grille, -1, -0.824, 0.824, 0.103, 0.103, 0.244, 0.012);
  if (apex) {
    strip([0.149, 0.131, 0.154, 3], -1, -0.838, 0.838, 0.204, 0.204, 0.111, 0.014);
    strip(lens, -1, -0.83, 0.83, 0.212, 0.212, 0.096, 0.015);
    strip([.34,.335,.328,3], -1, -.819, .819, .296,.296,.007,.02);
    strip(tail, -1, -0.793, 0.793, 0.255, 0.255, 0.026, 0.028);
  }
  for (const s of [-1, 1]) {
    strip(grille, 1, s * 0.427, s * 0.775, -0.246, -0.23, 0.242, 0.036, s * 0.052);
    strip([0.126, 0.134, 0.148, 3], -1, s * 0.449, s * 0.754, -0.131, -0.106, 0.175, 0.018, s * 0.05);
    strip(grille, -1, s * 0.46, s * 0.746, -0.124, -0.099, 0.159, 0.022, s * 0.05);
    for (let i = 0; i < 4; i++) {
      strip(carbon, 1, s * 0.476, s * 0.759, -0.216 + i * 0.053, -0.205 + i * 0.053, 0.014, 0.051);
      const y = -0.1 + i * 0.031;
      strip(carbon, -1, s * 0.49, s * 0.75, y, y + .023, .012, .038);
      strip([.235,.249,.261,3], -1, s*.49, s*.75, y+.009, y+.032, .004, .039);
    }
    // Headlamp housings and daytime running lights wrap onto the hood.
    const headlamp = (u: number, v: number, lift: number): Point => {
      const x = 0.53 + 0.38 * u + 0.032 * v;
      const z = length - 0.094 - (retro ? 0.055 : 0.192) * u - 0.266 * v;
      const p = top(s * x, z);
      return [p[0], p[1] + lift, p[2]];
    };
    body.patch(recess, 12, 6, (u, v) => headlamp(u, v, 0.009));
    body.patch(glass, 12, 6, (u, v) => headlamp(0.027 + 0.946 * u, 0.035 + 0.93 * v, 0.013));
    // Recessed projector bowls with a glass dome, above the light guides.
    for (const x of (retro ? [0.29, 0.687] : [0.27, 0.563, 0.8])) {
      const r = (retro ? 0.185 : x < 0.7 ? 0.138 : 0.089);
      for (const metal of [true, false]) {
        body.patch(metal ? alloy : glass, 16, metal ? 1 : 3, (u, v) => {
          const a = u * 2 * Math.PI;
          const d = metal ? r * (0.77 + 0.23 * v) : r * 0.77 * v;
          const dx = Math.sin(a) * d;
          const dy = Math.cos(a) * d * 1.16 - dx * (retro ? 0.2 : 0.528);
          return headlamp(x + dx, 0.595 + dy, 0.025 + (metal ? -0.009 * v : 0.019 * (1 - v * v)));
        });
      }
    }
    body.patch(running, 10, 2, (u, v) => headlamp(0.053 + 0.89 * u, 0.096 + 0.116 * v, 0.024));
    body.patch(running, 2, 5, (u, v) => headlamp(0.884 + 0.059 * u, 0.21 + 0.55 * v, 0.023));
    strip(running, 1, s * 0.51, s * 0.754, 0.053, 0.067, 0.019, 0.023);

    if (retro) {
      for (const x of [0.49, 0.706]) {
        const z = -length + bend * (x / rearWidth) ** 4 - 0.05;
        body.ring(carbon, s * x, 0.226, z, 0.105, 0.104, 0.052);
        body.ring([.253,.235,.239,3], s*x,.226,z-.004,.098,.105,.004);
        body.ring(lens, s * x, 0.226, z, 0, 0.105);
        body.ring([0.42, 0.015, 0.022, 4], s * x, 0.226, z - 0.005, 0.035, 0.095, 0.003);
        body.ring(tail, s * x, 0.226, z - 0.011, 0.073, 0.087, 0.005);
        body.ring(tail, s * x, 0.226, z - 0.01, 0.044, 0.059, -0.004);
        body.ring(reverse, s * x, 0.226, z - 0.008, 0, 0.031);
      }
    } else if (apex) {
      strip(lens, -1, s * 0.406, s * 0.829, 0.177, 0.21, 0.108, 0.031);
      strip(tail, -1, s * 0.389, s * 0.802, 0.253, 0.273, 0.026, 0.04);
      for (let i = 0; i < 7; i++) {
        const x = 0.487 + i * 0.04;
        const y = 0.208 + i * 0.003;
        strip(tail, -1, s * x, s * (x + 0.022), y, y, 0.036, 0.044, s * 0.015);
      }
      strip(reverse, -1, s * 0.38, s * 0.462, 0.211, 0.211, 0.023, 0.045);
    } else {
      strip(lens, -1, s * 0.135, s * 0.835, 0.139, 0.2, 0.133, 0.018);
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
      // A rolled lip, inner sleeve and recessed bore stay distinct as the
      // camera moves, instead of a black cap sitting on a silver tube.
      body.ring(alloy, s * x, -0.184, z, 0.079, 0.076, 0.174);
      body.ring([0.815, 0.831, 0.804, 3], s * x, -0.184, z - 0.006, 0.074, 0.079, 0.006);
      body.ring([0.46, 0.41, 0.38, 3], s * x, -0.184, z - 0.006, 0.074, 0.065, 0.004);
      body.ring(carbon, s * x, -0.184, z - 0.002, 0.065, 0.06, 0.071);
      body.ring(recess, s * x, -0.184, z + 0.069, 0, 0.06);
    }
    for (const x of [0.243, 0.448, 0.66]) {
      body.fin(carbon, s * x, 0.026, [[-0.349, -length - 0.122], [-0.16, -length - 0.043], [-0.306, -length + 0.369]]);
    }
    strip(carbon, -1, s * 0.28, s * 0.365, -0.037, 0.084, 0.036, 0.019);
    // Painted shoulders sweep down into a second, recessed reflector.
    strip(carbon, -1, s*.565, s*.743, -.202, -.19, .041, .038);
    strip(lens, -1, s*.578, s*.733, -.196, -.184, .028, .043);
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
  strip([0.91, 0.878, 0.777, 7], -1, -0.242, 0.242, -0.07, -0.07, 0.137, 0.039);
  for (const sign of [-1, 1]) {
    body.ring(recess, sign * 0.202, 0.028, -length - 0.045, 0, 0.011);
    body.ring(alloy, sign * 0.202, 0.028, -length - 0.048, 0, 0.007);
  }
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
  if (!retro) {
    const satin: Finish = [0.239, 0.244, 0.265, 3];
    body.patch(satin, 22, 2, (u, v) => wing(2 * u - 1, 0.962 + 0.038 * v, 0.002));
    for (const s of [-1, 1]) {
      const [x, y, z0] = wing(s * 0.39, 0.78, 0);
      body.ring(alloy, x, y - 0.012, z0 - 0.102, 0, 0.014);
    }
  }
  for (const s of [-1, 1]) {
    if (retro) {
      body.fin(foil, s * 0.835, 0.097, [[0.231, z - 0.027], [h + 0.119, z - 0.139], [h + 0.066, z + 0.273], [0.361, z + 0.633]]);
    } else {
      // Foot plates, exposed stays and a folded trailing cap keep the wing
      // attached to the deck in the low chase view.
      body.fin(carbon, s*.393, .081, [[.472,z+.086],[.511,z+.086],[.528,z+.346],[.469,z+.346]]);
      body.fin([.217,.224,.246,3], s*.393, .019, [
        [.528,z+.116],[h-.017,z+.026],[h-.014,z+.053],[.528,z+.15],
      ]);
      body.ring(alloy,s*.393,h-.01,z-.196,.004,.012,.006);
      body.fin(foil, s * 0.393, 0.046, [[0.417, z + 0.316], [h + 0.053, z + 0.116], [h + 0.042, z + 0.013], [0.456, z + 0.155]]);
      body.fin(foil, s * w, 0.027, [[h - 0.091, z - 0.131], [h + 0.15, z - 0.181], [h + 0.128, z + 0.221], [h + 0.035, z + 0.251]]);
    }
  }
}
