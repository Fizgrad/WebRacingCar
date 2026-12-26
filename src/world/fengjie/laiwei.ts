import { Building } from "../county/signs";
import { cream, jade, pane, random, red, slate, soot, tint } from "../county/palette";
import type { Tint, Vertex } from "../sceneryMesh";

const stone: Tint = [.466, .472, .438];
const spring = 2.48, radius = 2.4, ring = 2.66, depth = 2.8;
const arch = (angle: number, r: number, z: number): Vertex =>
  [r * Math.cos(angle), spring + r * Math.sin(angle), z];

// The two streetside houses frame the historic stone wall. All the trim
// shares the same shopfront material and fits inside the old gate footprint.
const roof = (side: number) => side > 0 ? 7.73 : 8.62;
function wing(g: Building, side: number) {
  const x = side * 7.25, h = roof(side);
  const wood = side > 0 ? tint(red, .57) : soot;
  for (const z of [-2.85, 2.85]) {
    for (let i = -2; i <= 2; i++) {
      g.box(wood, x + i*1.15, h/2, z, .125, h, .14);
      if (i === 2) continue;
      const u = x + (i+.5)*1.15;
      const front = z < 0;
      if (i === -2 || i === 1) {
        g.box(wood, u, .91, z, 1, 1.01, .06);
        g.box(pane, u, 2.33, z, 1, 1.76, .06);
      } else {
        g.box(pane, u, 1.83, z, 1, 2.82, .06);
        if (front) g.box(cream, u - Math.sign(i+.5)*.41, 1.45, -2.91, .042, .49, .07);
      }
      if (front) g.panel("window", tint(pane,1.46), u, 5.68, -2.89, 1.03, 2.12);
      else g.box(pane, u, 5.68, z, 1, 2.12, .06);
    }
    for (const y of [.4, 3.32, 4.57, 6.78, h-.16]) g.box(wood, x, y, z, 4.89, .135, .16);
    for (const y of [2.62, 5.14, 6.22]) g.box(wood, x, y, z*1.021, 4.83, .065, .07);
    const edge = z * 1.18;
    g.quad(slate, [x-2.6,h,edge], [x+2.6,h,edge], [x+2.5,h+1.05,0], [x-2.5,h+1.05,0]);
    g.box(wood, x, h-.06, edge, 5.26, .14, .15);
  }
  for (const end of [x-2.45, x+2.45]) {
    g.triangle(cream, [end,h,-2.83], [end,h,2.83], [end,h+1.05,0]);
  }
  g.box(slate, x, h+1.05, 0, 5.35, .15, .2);
  g.box(slate, x, 3.92, -3.12, 5.02, .16, 1.03);
  g.box(wood, x, 3.81, -3.61, 5.02, .12, .14);
  if (side > 0) {
    g.sign(10, x, 3.42, -3.03, 4.43, .66);
    for (let i = -4; i <= 4; i++) {
      const a = x + (i-.5)*.506, b = a + .506;
      const stripe = tint(jade, i%2 ? 1.27 : .94);
      g.quad(stripe, [a,3.09,-2.98], [b,3.09,-2.98], [b,2.78,-4.26], [a,2.78,-4.26]);
      g.box(stripe, (a+b)/2, 2.69, -4.26, .506, .18, .033);
    }
  }
}

/** Laiwei Gate, Baotaping. A round masonry opening, a stone name tablet
 * and pierced battlements. The passage is 4.8 m wide in game units. */
export function laiweiGate() {
  const g = new Building(), rand = random(116);
  const mortar = tint(stone, .65);
  for (const side of [-1, 1]) {
    g.box(mortar, 3.6*side, 2.14, 0, 2.4, 8.28, 2*depth);
    const h = roof(side);
    g.box(cream, side*7.25, h/2-1, 0, 4.9, h+2, 5.66);
  }
  g.box(mortar, 0, 5.58, 0, 4.8, 1.4, 2*depth);

  for (const face of [-1, 1]) {
    const z = depth * face;
    for (let i = 0; i < 18; i++) {
      const a = i*Math.PI/18, b = (i+1)*Math.PI/18;
      const p = arch(a, radius, z), q = arch(b, radius, z);
      g.quad(mortar, p, q, [q[0],4.89,z], [p[0],4.89,z]);
      if (face === 1) {
        g.quad(tint(slate, .77 + rand()*.16), p, q, arch(b,radius,-z), arch(a,radius,-z));
      }
    }
  }
  // Keep the curved soffit in the collider. The bed joints, trim and
  // lettering added below never need to be sent to Rapier.
  const collision = g.collisionData();
  for (const face of [-1, 1]) {
    wing(g, face);
    const z = depth * face;
    for (let i = 0; i < 18; i++) {
      const a = i*Math.PI/18, b = (i+1)*Math.PI/18;
      const front = face*2.866;
      g.quad(tint(stone, 1.16+rand()*.24), arch(a+.003,radius,front), arch(b-.003,radius,front),
        arch(b-.003,ring,front), arch(a+.003,ring,front));
    }
    // Stagger the joints and clip each course against the arch. Keep
    // the centre free of flat decals that would close off the opening.
    const bound = (y: number) => Math.sqrt(Math.max(0,ring*ring - Math.max(0,y-spring)**2));
    for (let row = 0; row < 20; row++) {
      const y = row * .314, top = y + .302;
      for (const side of [-1, 1]) {
        const point = (x: number, h: number): Vertex => [side*Math.max(bound(h), x), h, z*1.011];
        for (let x = row % 2 ? -.46 : 0; x < 4.8; x += .94) {
          const end = Math.min(4.795,x+.924);
          if (end < bound(top)) continue;
          const shade = (.82 + rand()*.32)*(.75 + .25*Math.min(1,y/2));
          g.quad(tint(stone, shade), point(x,y), point(end,y), point(end,top), point(x,top));
        }
      }
    }
    g.box(tint(stone,1.25), 0, 6.29, z, 9.61, .16, .34);
    for (let i = -3; i <= 3; i++) {
      const x = i*1.36;
      g.box(stone, x, 6.48, z, .9, .28, .38);
      for (const side of [-1,1]) g.box(tint(stone,.88), x+side*.276, 6.725, z, .348, .21, .38);
      g.box(stone, x, 6.965, z, .9, .27, .38);
      g.box(tint(stone,1.2), x, 7.132, z, .93, .085, .43);
    }
  }
  g.box(tint(stone, 1.26), 0, 5.68, -2.88, 2.12, .86, .145);
  g.box(slate, 0, 5.68, -2.96, 1.979, .71, .04);
  g.tablet("gate", 0, 5.68, -2.99, 1.9, .64);
  return { model: g, collision };
}
