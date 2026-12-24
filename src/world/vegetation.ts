import type { Scene, ShaderMaterial } from "../babylon";
import { Finish, SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

const steel: Tint = [0.226, 0.228, 0.256];
const cream: Tint = [0.893, 0.829, 0.641];
const plank: Tint = [0.361, 0.232, 0.153];
const rust: Tint = [0.591, 0.213, 0.092];

/** Use the same geometry for an intact billboard and its detached parts.
 * The board sits in front of its uprights, not intersecting them. */
export function billboard(piece?: number) {
  const sign = new SceneryMesh();
  for (const side of [-1, 1]) {
    if (piece === undefined || piece === side) {
      sign.box(plank, 1.68 * side, 1.92, .235, .168, 3.84, .165);
      sign.beam(plank, [1.68 * side, .09, 1.13], [1.68 * side, 2.51, .235], .136);
    }
    if (!piece) sign.box(steel, 0, 3.27 + side * .89, 0, 5.053, .091, .272);
  }
  if (!piece) {
    sign.box(cream, 0, 3.27, 0, 4.99, 1.71, .186);
    for (let k = -4; k <= 4; k++) {
      sign.box(k % 2 ? rust : plank, k * .47, 3.253, -.106, .272, 1.32 - .19 * Math.abs(k), .014);
    }
  }
  return sign;
}

/** Small streamable groups. Each group has one ground-level pivot, so
 * turning a billboard also turns its legs and braces. */
export function fieldProps(scene: Scene, foliage: ShaderMaterial, solid: ShaderMaterial) {
  const guide = new SceneryMesh();
  // A weathered, double-sided delineator with a recessed amber cat's-eye.
  const rubber: Tint = [.081,.084,.096];
  guide.box([.82,.81,.754], 0,.568,0, .159,1.136,.103);
  guide.box(rubber, 0,.088,0, .176,.176,.119);
  guide.box(rubber, 0,.909,0, .163,.277,.109);
  for (const face of [-1,1]) {
    guide.box([.385,.361,.305],0,.906,.057*face,.097,.195,.009);
    guide.box([1,.485,.122,Finish.lamp],0,.906,.064*face,.073,.165,.009);
  }
  const tower = new SceneryMesh();
  const drums = new SceneryMesh();
  const straw = new SceneryMesh();
  const flowers = new SceneryMesh();
  for (const side of [-1, 1]) {
    for (const z of [-1, 1]) {
      const leg: Vertex = [side * 1.48, 0, z * 1.48];
      const top: Vertex = [side * 0.87, 6, z * 0.87];
      tower.beam(steel, leg, top, 0.21);
      tower.beam(steel, leg, [-side * 0.87, 6, z * 0.87], 0.073);
      tower.beam(steel, leg, [side * 0.87, 6, -z * 0.87], 0.073);
    }
  }
  const ring = (g: SceneryMesh, c: Tint, y: number, r0: number, h: number, r1 = r0) => {
    const point = (j: number, r: number, dy: number): Vertex =>
      [r * Math.sin(j * Math.PI / 8), y + dy, r * Math.cos(j * Math.PI / 8)];
    for (let j = 0; j < 16; j++) {
      g.quad(c, point(j, r0, 0), point(j + 1, r0, 0), point(j + 1, r1, h), point(j, r1, h));
    }
  };
  ring(tower, steel, 5.42, 0.86, 0.75, 1.89);
  ring(tower, rust, 6.17, 1.89, 2.332);
  ring(tower, steel, 8.5, 2.153, 0.94, 0);
  for (const y of [6.2, 6.83, 8.37]) ring(tower, cream, y, 1.925, 0.088);
  // One reusable body per drum / bale so a stack can scatter on impact.
  ring(drums, rust, 0, 0.325, 0.933);
  for (const y of [0, .933]) ring(drums, steel, y, .325, 0, 0);
  for (const y of [0.21, 0.659, 0.901]) ring(drums, steel, y, 0.343, 0.046);
  for (let j = 0; j < 18; j++) {
    const point = (k: number, u: number, r = 0.702): Vertex =>
      [u, 0.687 + r * Math.cos(k * Math.PI / 9), r * Math.sin(k * Math.PI / 9)];
    const hay: Tint = [0.764, 0.612, 0.308];
    straw.quad(hay, point(j, -0.69), point(j, 0.69), point(j + 1, 0.69), point(j + 1, -0.69), 0.93 + 0.15 * Math.sin(j * 5));
    for (const d of [-1, 1]) {
      straw.triangle(hay, point(j, d * 0.69), point(j + 1, d * 0.69), point(0, d * 0.69, 0), 1, 0.61);
      straw.quad(plank, point(j, d * 0.43, 0.713), point(j + 1, d * 0.43, 0.713), point(j + 1, d * 0.48, 0.713), point(j, d * 0.48, 0.713));
    }
  }
  for (let i = 1; i < 102; i++) {
    const angle = i*2.39, radius = Math.sqrt(i);
    const x = .189 * radius * Math.cos(angle) + .18*Math.sin(i*3.52);
    const z = .107 * radius * Math.sin(angle) + .19*Math.cos(4*x);
    const h = (.296 + .151*Math.sin(i*4.13))*(1.17-.005*i+.24*Math.cos(x*5-z));
    const leaf: Tint = i % 4 ? [.293, .429, .176] : [.447, .521, .226];
    const tip: Vertex = [x + 0.066, h, z];
    flowers.triangle(leaf, [x - .028, -.09, z - .02], [x + .031, -.09, z + .024], tip, .52, 1.2);
    flowers.triangle(leaf, [x, -.09, z - .02], [x, -.09, z + .028], [x - .15, h * .86, z + .14], .53, 1.21);
    if (i % 5 && i % 7 || h < .18) continue;
    const petal: Tint = i % 19 === 0 ? [.965, .59, .61] : i % 2 ? [1.2, .94, .409] : [1.01, .993, .904];
    flowers.triangle(petal, [x - 0.015, h + 0.058, z - 0.019], [x + 0.129, h + 0.057, z + 0.041], tip, 1.43, 0.91);
  }
  // Narrow irregular ribbons for the flat metre immediately beyond the
  // shoulder. Keep the bases below the sampled grade between triangles.
  const tufts = new SceneryMesh();
  for (let i = 0; i < 49; i++) {
    const z = 2.87*Math.sin(i*4.19), x = .56*Math.cos(i*2.4)+.063*Math.sin(z*2.3);
    const h = .19+.093*Math.sin(5*x+z*1.72)+.067*Math.sin(i*.97);
    const leaf: Tint = i%3 ? [.387,.462,.201] : [.593,.547,.269];
    for (let j=0; j<4; j++) {
      const c = Math.cos(i+j*2.4), s = Math.sin(i+j*2.4);
      const u = x+.064*c, v = z+.079*s, top: Vertex = [u+.093*c,h*(1+.29*s),v+.158*s];
      tufts.triangle(leaf,[u-.021*s,-.078,v+.021*c],[u+.021*s,-.078,v-.021*c],top,.42,1.24);
      if (j===1 && i%6===0) {
        tufts.triangle([.934,.801,.514],[top[0]-.017,top[1]-.015,top[2]],
          [top[0]+.017,top[1]-.015,top[2]],[top[0]+.017,top[1]+.096,top[2]+.02]);
      }
    }
  }
  function proto(g: SceneryMesh, name: string, maxDistance: number, material = solid) {
    const mesh = g.mesh(scene, name + ".proto", material);
    mesh.isVisible = false;
    mesh.addLODLevel(maxDistance, null);
    return mesh;
  }
  return {
    guide: proto(guide, "guide", 217),
    tower: proto(tower, "tower", 485), billboard: proto(billboard(), "billboard", 287),
    drums: proto(drums, "drums", 139), bales: proto(straw, "hay", 189),
    flowers: proto(flowers, "wildflowers", 97, foliage),
    tufts: proto(tufts, "verge-tufts", 68, foliage),
  };
}
