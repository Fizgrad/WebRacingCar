import { Props } from "../props";
import type { Tint, Vertex } from "../sceneryMesh";

/** The running track and the two planted loops are visible anchors in the
 * west exit reference. Keep parcels, parked cars and market stalls out. */
export const field = { x: -752, z: -265, yaw: .605, kind: "field" as const, radius: 0 };

export function fieldEdge(x: number, z: number) {
  const dx = x - field.x, dz = z - field.z;
  if (Math.abs(dx) > 130 || Math.abs(dz) > 130) return Infinity;
  const c = Math.cos(field.yaw), s = Math.sin(field.yaw);
  return Math.hypot(dx * c - dz * s, Math.max(0, Math.abs(dx * s + dz * c) - 25)) - 29;
}

export function planted(x: number, z: number, pad = 0) {
  if (x < -1425 - pad || z < -711 - pad || x > -598 + pad || z > -180 + pad) return false;
  if (x < -1250) {
    // Two triangular islands separate the departures from the returns.
    // Taper their north tips and leave the sight lines at the noses clear.
    if (z < -669 + pad && z > -711 - pad) {
      const t = z + 711;
      if (Math.abs(x+1383-.045*t) < .32*t + pad ||
          Math.abs(x+1370-.59*t) < .26*t + pad) return true;
    }
    const w = z + 613, e = z + 620;
    return ((x + 1374 - w * .23) / (21 + pad)) ** 2 + (w / (52 + pad)) ** 2 < 1 ||
      ((x + 1327 - e * .16) / (26 + pad)) ** 2 + (e / (49 + pad)) ** 2 < 1;
  }
  // The school slope and low shoulder beside the second crossing remain
  // wooded even where the procedural urban mask reaches the viaduct.
  if (x < -960) {
    const t = x + 1142;
    return (t/(104+pad))**2 + ((z+477+.13*t)/(32+pad))**2 < 1 ||
      ((x+1079)/(67+pad))**2 + ((z+392)/(39+pad))**2 < 1;
  }
  return ((x + 789) / (138 + pad)) ** 2 + ((z + 339) / (124 + pad)) ** 2 < 1;
}

// One low-poly mesh, laid on the same flat terrace as the ground collider.
export function runningTrack() {
  const g = new Props();
  const grass: Tint = [.24, .50, .32], clay: Tint = [.78, .348, .246], chalk: Tint = [.97, .89, .72];
  const lap = (inside: number, outside: number, h: number, tint: Tint) => {
    for (const side of [-1, 1]) {
      const point = (j: number, radius: number): Vertex => {
        const a = Math.PI * j / 18;
        return [side * radius * Math.cos(a), h, side * (25 + radius * Math.sin(a))];
      };
      for (let i = 0; i < 18; i++) {
        if (inside) g.quad(tint, point(i,inside), point(i,outside), point(i+1,outside), point(i+1,inside));
        else g.triangle(tint, point(i,0), point(i,outside), point(i+1,outside));
      }
      const x = side * inside, u = side * outside;
      g.quad(tint,[x,h,-25],[u,h,-25],[u,h,25],[x,h,25]);
    }
  };
  lap(0, 21, .061, grass);
  lap(21, 29, .061, clay);
  for (let lane = 0; lane <= 6; ++lane) lap(21 + lane * 1.3, 21.115 + lane * 1.3, .087, chalk);
  for (let i = 0; i < 14; i++) {
    const z = -35 + i * 5;
    g.quad(i % 2 ? [.275,.55,.34] : [.245,.505,.305],[-16,.08,z],[16,.08,z],[16,.08,z+5],[-16,.08,z+5]);
  }
  g.box(chalk, 0,.1,0,32,.028,.16);
  for (const side of [-1,1]) {
    g.box(chalk, side*16,.1,0,.16,.028,70);
    g.box(chalk, 0,.1,side*35,32,.028,.16);
    g.box(chalk, 0,.1,side*25,17,.028,.16);
    for (const u of [-1,1]) g.box(chalk, u*8.5,.1,side*30,.16,.028,10);
  }
  for (let i = 0; i < 24; ++i) {
    const a = i * Math.PI / 12, b = a + Math.PI / 12;
    const p = (angle: number, r: number): Vertex => [Math.sin(angle)*r,.093,Math.cos(angle)*r];
    g.quad(chalk, p(a,5), p(a,5.16), p(b,5.16), p(b,5));
  }
  return g;
}
