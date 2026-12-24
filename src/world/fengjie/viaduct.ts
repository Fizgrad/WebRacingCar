import { Finish, type SceneryMesh, type Tint, type Vertex } from "../sceneryMesh";
import type { Road } from "./network";
import { section } from "./roads";

const stone: Tint = [.79, .78, .72];
const fascia: Tint = [.92, .90, .82];
const soffit: Tint = [.49, .50, .48];
const steel: Tint = [.26, .35, .38];
const gold: Tint = [.97, .61, .19, Finish.enamel];
const warm: Tint = [1, .83, .52, Finish.lamp];

/** Sweep a cross-section along the identical normals used for the tyre
 * surface. A single straight, level box would cut across these two bends. */
export function curvedBridge(g: SceneryMesh, road: Road) {
  const { length, half, viaduct } = road;
  if (!viaduct) throw new Error("Missing viaduct geometry");
  const origin = road.at(length / 2);
  const rim = viaduct.width / 2;
  const frames = road.points.map(p => section(road, p));
  function strip(u: number, v: number, low: number, high: number, color: Tint) {
    let previous: Vertex[] | undefined;
    for (const p of frames) {
      const point = (w: number, h: number): Vertex =>
        [p.x - origin.x + p.nx * w, p.y - origin.y + h, p.z - origin.z + p.nz * w];
      const next = [point(u, low), point(u, high), point(v, high), point(v, low)];
      if (previous) {
        for (let i = 0; i < 4; ++i) {
          const j = (i + 1) % 4;
          g.quad(color, previous[i], previous[j], next[j], next[i], i === 3 ? .61 : 1);
        }
      }
      if (!previous || p.s === length) g.quad(color, next[0], next[1], next[2], next[3]);
      previous = next;
    }
  }
  function place(s: number, draw: () => void) {
    const p = section(road, road.at(s));
    g.place(p.x - origin.x, p.y - origin.y, p.z - origin.z, Math.atan2(-p.nz, p.nx), draw);
  }

  // A single triangle collider for both barriers, sidewalks and supports.
  // The centre ribbon stays exclusively in the road collision group.
  for (const side of [-1, 1]) {
    strip(side * (half + .06), side * (half + .57), -.41, 1.09, stone);
    strip(side * (half + .57), side * rim, -.42, .19, fascia);
  }
  for (const end of [6, length - 6]) place(end, () => {
    g.box(soffit, 0, -4.57, 0, viaduct.width - .4, 8, 1.95);
    g.box(stone, 0, -1.13, 0, viaduct.width, 1.32, 2.51);
  });
  let s = 0;
  for (const span of viaduct.spans.slice(0, -1)) {
    s += span;
    place(s, () => {
      g.box(stone, 0, -2.78, 0, viaduct.width - 2.78, 1.41, 2.22);
      for (const side of [-1, 1]) {
        const x = side * 5.77;
        g.box(stone, x, -3 - viaduct.drop / 2, 0, 2.06, viaduct.drop + 1, 1.92);
        g.box(fascia, x, -3.68, 0, 2.73, .88, 2.14);
        g.box(soffit, x, -1.96, 0, 2.26, .34, 1.78);
      }
    });
  }
  const collision = g.collisionData();
  strip(-rim, rim, -.58, -.11, fascia);
  for (const x of [-7.5, -2.5, 2.5, 7.5]) {
    strip(x-2.22, x+2.22, -1.9, -.58, soffit);
    strip(x-2.39, x+2.39, -1.24, -.52, stone);
  }
  for (const side of [-1, 1]) {
    const edge = side * (half + .06), outer = side * (rim-.2);
    strip(edge, edge + side * .5, 1.09, 1.16, fascia);
    strip(outer - .13, outer + .13, .19, .42, stone);
    for (const h of [.74, 1.28]) strip(outer - .075, outer + .075, h, h+.1, steel);
    const count = Math.ceil(length / 3.3);
    for (let j = 0; j <= count; ++j) place(length * j / count, () => {
      g.box(steel, outer, .89, 0, .13, .94, .13);
      if (j % 2 === 0) g.box(j % 4 ? gold : fascia, edge - side*.035, .82, 0, .095, .18, .42);
    });
    for (let m = 14; m < length - 5; m += 34) place(m, () => {
      const x = side * (rim - .94);
      g.box(steel, x, 4.67, 0, .17, 9.02, .17);
      g.box(stone, x, .84, 0, .43, 1.52, .43);
      for (const k of [-1, 1]) {
        g.beam(steel, [x, 7.53, 0], [x - side * 1.95, 9.26, k*.85], .13);
        g.beam(warm, [x - side * 1.81, 9.18, k*.72], [x - side * 2.58, 9.54, k*1.16], .38);
      }
    });
  }
  return { origin, collision };
}
