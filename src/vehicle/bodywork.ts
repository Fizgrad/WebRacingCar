import type { CarSpec } from "./cars";
import { carbon, Coachwork, glass, mix, recess, type Finish, type Point } from "./coachwork";
import { addFascias, addWing } from "./fascias";

const sides = [-1, 1];

function bump(x: number): number {
  return Math.exp(-x * x);
}

/** Loft the body from sill to shoulder to hood. The lower edge of each
 * quarter panel follows the swept wheel opening, not a painted-on arch. */
export function buildBody(car: CarSpec): Coachwork {
  const body = new Coachwork();
  const { x: width, z: length } = car.chassisHalf;
  const { frontZ, rearZ } = car.wheelLocalPos;
  const apex = car.id === "apex-rs";
  const retro = car.id === "retro-wedge";
  const paint: Finish = [car.bodyColor.r, car.bodyColor.g, car.bodyColor.b, 1];
  const bend = apex ? 0.205 : retro ? 0.076 : 0.15;
  const nose = (z: number) => Math.max(0, (z - frontZ) / (length - frontZ));
  const end = (z: number) => Math.max(0, (Math.abs(z) - 1.68) / (length - 1.68));
  const fenders = (z: number) => bump((z - frontZ) / 0.53) + bump((z + rearZ) / 0.66);
  const half = (z: number) => width - 0.067 + 0.091 * fenders(z) - 0.055 * end(z) ** 2;
  const belt = (z: number) => 0.307 - 0.052 * (z / length) + 0.065 * fenders(z)
    - (retro ? 0.11 : 0.14) * nose(z) ** 1.7;
  const deck = (z: number) => 0.426 - 0.078 * (z / length) - 0.17 * nose(z) ** 1.5;
  const sweep = (x: number, z: number) => z - Math.sign(z) * bend * x ** 4 * end(z) ** 2;
  const top = (x: number, z: number): Point => {
    const f = Math.abs(x);
    const rise = (apex ? 0.125 : 0.062) * fenders(z) * bump((f - 0.83) / 0.20);
    const roll = (retro ? 0.029 : 0.075) * end(z) ** 6;
    return [x * half(z), mix(deck(z) + rise, belt(z), f ** (retro ? 20 : 9)) - roll, sweep(x, z)];
  };
  const floor = (z: number) => {
    const dz = z > 0 ? z - frontZ : z + rearZ;
    const radius = (z > 0 ? car.wheelRadiusFront : car.wheelRadiusRear) + 0.067;
    const dy = radius * radius - dz * dz;
    return dy >= 0 ? -0.094 + Math.sqrt(dy) : -0.286;
  };
  const sidePoint = (s: number, z: number, f: number, offset = 0): Point => {
    const cover = 1 - Math.min(1, 1.7 * fenders(z));
    const crease = 0.024 * Math.sin(Math.PI * f) - 0.041 * (1 - f) ** 3 - 0.027 * bump((f - 0.274) / 0.185) * Math.sin(Math.PI * f);
    return [s * (half(z) + cover * crease + offset), mix(floor(z), top(1, z)[1], f), sweep(1, z)];
  };
  body.quad(recess, [-0.74, -0.287, -length], [0.74, -0.287, -length], [0.74, -0.287, length], [-0.74, -0.287, length]);

  // More samples at the nearly vertical edges of the arch.
  const stations = [-length, -0.999 * length, -0.991 * length, 0.991 * length, 0.999 * length, length];
  for (let i = 1; i < 48; i++) stations.push(mix(-length, length, i / 48));
  for (const [z, r] of [[frontZ, car.wheelRadiusFront], [-rearZ, car.wheelRadiusRear]]) {
    const radius = r + 0.067;
    stations.push(z - radius - 0.008, z + radius + 0.008);
    for (let i = 0; i <= 26; i++) stations.push(z + (radius - 0.0001) * Math.cos(i * Math.PI / 26));
  }
  stations.sort((a, b) => a - b);
  const count = stations.length - 1;
  const station = (u: number) => stations[Math.round(u * count)];
  // Identical samples around the silhouette prevent hairline openings
  // between the hood and the arch on a close three-quarter view.
  body.patch(paint, 36, count, (u, v) => top(2 * u - 1, station(v)));
  for (const s of sides) {
    body.patch(paint, count, 12, (u, v) => sidePoint(s, station(u), v));
    body.patch(carbon, count, 1, (u, v) => sidePoint(s, station(u), 0, -v * 0.395));
    body.patch(recess, count, 1, (u, v) => {
      const p = sidePoint(s, station(u), 0, -0.395);
      p[1] = mix(-0.285, p[1], v);
      return p;
    });
    for (const z of [frontZ, -rearZ]) {
      // Rolled arch lip and a dark liner just inside the wheel opening.
      const radius = (z > 0 ? car.wheelRadiusFront : car.wheelRadiusRear) + 0.067;
      body.patch(carbon, 26, 2, (u, v) => {
        const a = u * Math.PI;
        const p = sidePoint(s, z + (radius - 0.0001) * Math.cos(a), 0, 0.004);
        p[1] += 0.014 * v;
        return p;
      });
      body.patch(recess, 26, 1, (u, v) => {
        const a = u * Math.PI;
        const p = sidePoint(s, z + (radius - 0.0001) * Math.cos(a), 0, -0.022);
        p[1] -= 0.035 * v;
        return p;
      });
    }
    // Sculpted rocker and a tapered intake ahead of the rear wheel.
    body.fin(carbon, s * 0.89, 0.155, [[-0.327, -0.79], [-0.202, -0.72], [-0.26, 0.75], [-0.322, 0.802]]);
    body.patch(carbon, 12, 4, (u, v) =>
      sidePoint(s, mix(-0.735, apex ? -0.51 : 0.18, u), mix(0.12 + u * 0.18, 0.83 - 0.44 * u, v), 0.007));
    body.patch(recess, 12, 3, (u, v) =>
      sidePoint(s, mix(-0.702, apex ? -0.54 : 0.075, u), mix(0.21 + 0.12 * u, 0.74 - 0.36 * u, v), 0.012));
    for (const z of [-0.43, 0.63]) {
      body.patch(carbon, 1, 8, (u, v) => sidePoint(s, z + 0.009 * u + 0.07 * v, v, 0.005));
    }
    body.patch(carbon, 5, 1, (u, v) => sidePoint(s, -0.325 + u * 0.176, 0.87 + v * 0.036, 0.006));
  }

  // Close the nose and tail using exactly the same outline as the upper loft.
  for (const s of sides) {
    body.patch(paint, 36, 12, (u, v) => {
      const [x, y, z] = top(u * 2 - 1, s * length);
      const bevel = 0.056 * (1 - v) ** 4 - 0.012 * Math.sin(v * Math.PI) + 0.019 * bump((v - 0.34) / 0.139);
      const corner = sidePoint(1, s * length, v)[0];
      return [x * corner / half(s * length),
        mix(-0.286, y, v), z - s * bevel * (1 - (2 * u - 1) ** 4)];
    });
  }
  body.closeShell();
  addCabin(body, car, paint);
  addFascias(body, car, bend, half(length), half(-length), top);
  addWing(body, car, paint);
  return body;
}

function addCabin(body: Coachwork, car: CarSpec, paint: Finish): void {
  const apex = car.id === "apex-rs";
  const retro = car.id === "retro-wedge";
  const roofY = apex ? 0.91 : retro ? 0.79 : 0.75;
  const front = apex ? 0.23 : 0.36;
  const back = apex ? -0.53 : -0.385;
  const rearDeck = apex ? -1.66 : -1.5;
  const windshield = apex ? 1.04 : retro ? 1.16 : 1.39;
  const roof = (x: number, z: number): Point => [
    x * 0.635, roofY - 0.057 * x ** 4 - 0.024 * ((z - 0.5) * 2) ** 2, mix(back, front, z),
  ];
  body.patch(retro ? paint : carbon, 20, 10, (u, v) => roof(2 * u - 1, v));
  for (const s of sides) {
    const end = s > 0 ? windshield : rearDeck;
    const windowPoint = (x: number, v: number): Point => {
      const [rx, ry, rz] = roof(x, s > 0 ? 1 : 0);
      const flare = 0.06 * Math.sin(Math.PI * v) * (1 - 0.4 * x ** 2);
      return [
        mix(rx, 0.816 * x, v),
        mix(ry, (s > 0 ? 0.358 : 0.448) - 0.115 * x ** 6, v) + flare,
        mix(rz, end - s * 0.16 * x ** 2, v),
      ];
    };
    body.patch(glass, 24, 10, (u, v) => windowPoint(2 * u - 1, v));
    for (const from of [0, 0.977]) {
      body.patch(recess, 24, 1, (u, v) => {
        const [x, y, z] = windowPoint(2 * u - 1, from + 0.022 * v);
        return [x, y + 0.003, z + s * 0.004];
      });
    }
    for (const edge of sides) {
      // Bridge the different curvature of the windshield and side glass.
      body.patch(paint, 1, 10, (u, v) => {
        const p = windowPoint(edge, v);
        return [p[0] + edge * 0.018 * Math.sin(Math.PI * v) * u, p[1], p[2]];
      });
      body.patch(paint, 4, 12, (u, v) => {
        const p = windowPoint(edge * (1 - u * (s > 0 ? 0.066 : 0.148)), v);
        return [p[0] + edge * 0.005, p[1] + 0.009, p[2] + s * 0.009];
      });
    }
    if (s < 0) {
      const slots = apex ? 5 : retro ? 9 : 6;
      for (let i = 0; i < slots; i++) {
        const start = apex ? 0.68 + i * 0.05 : 0.18 + i * 0.083;
        body.patch(carbon, 14, 2, (u, v) => {
          const p = windowPoint((2 * u - 1) * 0.823, start + v * (apex ? 0.032 : 0.059));
          return [p[0], p[1] + 0.012 + 0.014 * v, p[2]];
        });
      }
    }

    const side = (u: number, v: number): Point => {
      const [x, y, z] = roof(s, u);
      return [
        mix(x, s * 0.816, v) + s * 0.018 * Math.sin(Math.PI * v),
        mix(y, 0.333 - 0.09 * u, v) + 0.036 * Math.sin(Math.PI * v),
        mix(z, mix(rearDeck + 0.16, windshield - 0.16, u), v),
      ];
    };
    body.patch(glass, 10, 10, side);
    for (const from of [0, 0.943]) {
      body.patch(carbon, 22, 2, (u, v) => {
        const [x, y, z] = side(u, from + 0.057 * v);
        return [x + s * 0.004, y + 0.005, z];
      });
    }
    for (const [from, to] of [[0, 0.21], [0.344, 0.375], [0.953, 1]]) {
      body.patch(from === 0.344 ? carbon : paint, 3, 10, (u, v) => {
        const p = side(mix(from, to, u), v);
        return [p[0] + s * 0.009, p[1] + 0.003, p[2]];
      });
    }
    // Stalks and streamlined mirror caps.
    body.quad(carbon, [s * 0.78, 0.41, 0.60], [s * 1.04, 0.493, 0.53], [s * 1.02, 0.53, 0.61], [s * 0.78, 0.48, 0.65]);
    body.patch(apex ? carbon : paint, 18, 8, (u, v) => {
      const a = u * 2 * Math.PI;
      const b = v * Math.PI;
      return [s * (1.008 + 0.145 * Math.cos(a) * Math.sin(b)),
        0.531 + 0.063 * Math.cos(b), 0.56 + 0.089 * Math.sin(a) * Math.sin(b)];
    });
    // Inset rear-facing glass inside the painted mirror cap.
    body.patch(glass, 20, 4, (u, v) => {
      const a = u * Math.PI * 2;
      return [s * (1.016 + 0.118 * v * Math.cos(a)), 0.531 + 0.049 * v * Math.sin(a), 0.467 + 0.039 * v * v];
    });
  }
}
