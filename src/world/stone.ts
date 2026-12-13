import type { Scene, ShaderMaterial, TransformNode } from "../babylon";
import { SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

/** Pockets of scree and dry tufts stay on the ground when a ruin drifts.
 * Each pocket has a shallow buried rim, so there is no circular decal edge. */
export function ruinGround(
  scene: Scene, parent: TransformNode, material: ShaderMaterial, ground: ShaderMaterial,
  site: "stonehenge" | "pyramid" | "moai" | "sun-idol", side: number,
) {
  const g = new SceneryMesh(), bank = new SceneryMesh();
  let seed = 1931;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const desert = site === "pyramid";
  const soil: Tint = desert ? [0.669, 0.515, 0.306] : [0.334, 0.304, 0.194];
  const stone: Tint = desert ? [0.819, 0.682, 0.466] : [0.486, 0.418, 0.396];
  const straw: Tint = [0.649, 0.557, 0.303];
  const moss: Tint = [0.286, 0.358, 0.148];
  function pocket(x: number, z: number, scale: number) {
    const reach = scale * (1.35 + rand() * 1.84);
    const rim = (i: number): Vertex => {
      const a = i * Math.PI / 6;
      const r = reach * (1 + 0.27 * Math.sin(5 * a + x));
      return [x + r * Math.cos(a), -0.078, z + r * Math.sin(a)];
    };
    for (let j = 0; j < 12; j++) {
      bank.triangle(soil, rim(j), rim(j + 1), [x, 0.15 * scale, z], 0.98, 0.76);
    }
    for (let i = 0; i < 24; i++) {
      const a = 2.399 * i, d = reach * (0.42 + 0.84 * rand());
      const px = x + d * Math.cos(a), pz = z + d * Math.sin(a);
      if (desert && Math.abs(pz) < 1.68 && px * side < 20.1) continue;
      if (rand() < (desert ? 0.82 : 0.36)) {
        const r = (0.105 + 0.47 * rand() ** 3) * scale;
        const h = r * (0.35 + 0.62 * rand());
        const top: Vertex = [px + 0.21 * r, h, pz - 0.12 * r];
        const edge = (j: number, k: number): Vertex => {
          const t = a + j * Math.PI / 3;
          const radius = r * (1 + 0.19 * Math.sin(3 * t) - k * 0.38);
          return [px + radius * Math.cos(t) + k * r * 0.13,
            k ? h * (0.71 + 0.16 * Math.sin(t)) : -0.037, pz + 0.77 * radius * Math.sin(t)];
        };
        for (let j = 0; j < 6; j++) {
          const b = edge(j, 1), c = edge(j + 1, 1);
          g.quad(stone, edge(j, 0), edge(j + 1, 0), c, b, 0.73 + 0.25 * rand());
          g.triangle(stone, b, c, top, 0.91, 1.19);
        }
      } else {
        const h = 0.21 + 0.43 * rand();
        for (let j = 0; j < 12; j++) {
          const u = px + (rand() - 0.5) * 0.46, v = pz + (rand() - 0.5) * 0.45;
          g.triangle(rand() < 0.31 ? straw : moss, [u - 0.051, 0, v], [u + 0.051, 0, v + 0.071],
            [u + 0.52 * (u - px), h * (0.52 + rand()), v + 0.61 * (v - pz)], 0.44, 1.49);
        }
      }
    }
  }
  if (site === "moai") {
    for (let i = 0; i < 4; i++) {
      const z = -13.5 + i * 9;
      const x = side * (23 + (i % 2 ? 1.1 : -1.1) - 0.06 * z);
      for (const d of [-1, 1]) pocket(x - 1.72 * side, z + 1.7 * d, 1.12);
    }
  } else if (site === "pyramid") {
    for (const d of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        pocket(side * (28 + i * 4.08), d * 8.63, 1.5);
        if (i !== 0) pocket(side * (28 + d * 8.67), i * 3.48, 1.45);
      }
      pocket(side * 29.6, d * 12.43, 1.33);
    }
  } else {
    const ring = site === "stonehenge";
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9 - side * 0.08;
      const r = ring ? 7.86 : 4.69;
      pocket(side * (ring ? 24 : 25) + r * Math.cos(a), r * Math.sin(a), 1.32);
    }
  }
  g.mesh(scene, parent.name + ".scree", material).parent = parent;
  bank.mesh(scene, parent.name + ".earth", ground).parent = parent;
}

/** Weathered monoliths with clipped corners, taper and a slightly irregular cap. */
export function stoneRing(scene: Scene, parent: TransformNode, material: ShaderMaterial): void {
  const g = new SceneryMesh();
  const count = 9, radius = 7.2;
  const chalk: Tint = [0.814, 0.754, 0.68];
  const slate: Tint = [0.537, 0.478, 0.562];
  const dark: Tint = [0.353, 0.284, 0.373];
  const rock = (
    tint: Tint, x: number, y: number, z: number, yaw: number,
    width: number, height: number, depth: number,
  ) => {
    const corners = [[1, 0.62], [0.66, 1], [-0.79, 1], [-1, 0.67], [-1, -0.63], [-0.74, -1], [0.73, -1], [1, -0.71]];
    let last: Vertex[] = [];
    for (const f of [0, 0.096, 0.483, 0.87, 1]) {
      const ring = corners.map(([a, b], i): Vertex => {
        const phase = 19 * f + 2.881 * i + x + z;
        const scale = 0.5 - 0.046 * f - 0.069 * f ** 8 + 0.052 * Math.sin(phase);
        const u = scale * a * width, v = scale * b * depth;
        return [x + u * Math.cos(yaw) - v * Math.sin(yaw), y + height * f + 0.074 * Math.cos(phase),
          z + u * Math.sin(yaw) + v * Math.cos(yaw)];
      });
      for (let j = 0; j < ring.length; j++) {
        const k = (j + 1) % ring.length;
        if (last.length) g.quad(tint, last[k], last[j], ring[j], ring[k], 0.71 + 0.27 * f + 0.12 * Math.sin(j));
        if (f === 1 || f === 0) g.triangle(tint, ring[j], ring[k], [x, y + height * f, z], 1, 1);
      }
      last = ring;
    }
  };
  const step = Math.PI * 2 / count;
  for (let i = 0; i < count; i++) {
    const a = i * step;
    const b = a + step / 2;
    const color = i % 3 === 0 ? chalk : slate;
    rock(color, radius * Math.cos(a), -0.21, radius * Math.sin(a), a + .092*Math.cos(i*4), 1.96+.21*Math.sin(i), 6.45, 2.03);
    const r = radius * Math.cos(step / 2);
    rock(color, r * Math.cos(b), 6.01, r * Math.sin(b), b + Math.PI / 2, 5.47, .92+.11*Math.sin(3.84*i), 1.87);
  }
  for (const s of [-1, 1]) rock(dark, 0, -0.24, s * 2.45, 0, 1.98, 8.27, 1.87);
  rock(dark, 0, 7.86, 0, 0, 2.09, 1.08, 6.88);
  g.mesh(scene, parent.name + ".ring", material).parent = parent;
}

export function pyramidCourses(scene: Scene, parent: TransformNode, material: ShaderMaterial, side: number): void {
  const g = new SceneryMesh();
  const limestone: Tint = [0.87, 0.731, 0.501];
  const terraces = (x: number, z: number, r: number, h: number, count: number, color: Tint) => {
    for (let i = 0; i < count; i++) {
      const y = h * i / count, top = h * (i + 1) / count;
      const width = r * (1 - i / count), inner = width - r / count;
      const blocks = Math.ceil(width * 1.126);
      for (let j = 0; j < 4; j++) {
        const angle = j * Math.PI / 2;
        const p = (u: number, v: number, a: number): Vertex => [
          x + u * Math.cos(angle) + v * Math.sin(angle), a, z + v * Math.cos(angle) - u * Math.sin(angle),
        ];
        for (let k = 0; k < blocks; k++) {
          const left = width * (k * 2 / blocks - 1), right = width * ((k + 1) * 2 / blocks - 1);
          // Short, dark returns give each block a tapered mortar joint.
          const seam = .023 * width/blocks;
          g.quad(color,p(left,width,y),p(left+seam,width,y),p(left+seam,width,top),p(left,width,top),.52);
          const shade = 0.81 + 0.094 * Math.sin(11.8 * i + 17 * k + 3 * j) + 0.094 * (i / count);
          g.quad(color, p(left+seam, width, y), p(right, width, y), p(right, width, top), p(left+seam, width, top), shade);
        }
        g.quad(color, p(-width, width, top), p(width, width, top), p(inner, inner, top), p(-inner, inner, top), 1.13);
      }
    }
  };
  terraces(0, 0, 8.64, 15.8, 34, limestone);
  terraces(side * 4.3, -12.5, 3, 5.4, 13, [0.925, 0.853, 0.718]);
  terraces(side * 5.3, 12.5, 2.67, 4.95, 12, [0.68, 0.605, 0.681]);
  g.box([0.13, 0.077, 0.091], -side * 8.695, 1.58, 0, 0.121, 3.15, 2.25);
  g.box(limestone, -side * 8.117, 3.36, 0, 2.17, 0.475, 3.49);
  for (const s of [-1, 1]) g.box(limestone, -side * 8.06, 1.59, s * 1.331, 2.114, 3.18, 0.451);
  g.mesh(scene, parent.name + ".courses", material).parent = parent;
}

/** Tuff bust in horizontal cross-sections. Build in facial coordinates
 * (forward, height, lateral) so both sides of the road face the driver. */
export function moai(scene: Scene, parent: TransformNode, material: ShaderMaterial, side: number, index: number) {
  const g = new SceneryMesh();
  const basalt: Tint = [0.438, 0.385, 0.362];
  const tuff: Tint = [0.627 - 0.034 * index, 0.54 - 0.026 * index, 0.484 - 0.014 * index];
  const crevice: Tint = [0.196, 0.157, 0.155];
  const point = (x: number, y: number, z: number): Vertex => [-side * x, y, z];
  type Profile = [y:number, front:number, back:number, halfWidth:number];
  function sculpt(c: Tint, profile: Profile[], offset = 0) {
    const n = 16;
    let last: Vertex[] = [];
    for (const [y, front, back, width] of profile) {
      const row: Vertex[] = [];
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n;
        const x = (front + back) * 0.5 + (front - back) * 0.5 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.69;
        const z = width * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.79;
        row.push(point(x, y + 0.051 * Math.sin(i * 29.3 + y + index), offset + z));
      }
      if (last.length) {
        for (let j = 0; j < n; j++) {
          const k = (j + 1) % n;
          g.quad(c, last[j], last[k], row[k], row[j], 0.929 + 0.102 * Math.cos(j * 17 + y * 7.4));
        }
      }
      last = row;
    }
    const [y, front, back] = profile[profile.length - 1];
    for (let j = 0; j < n; j++) g.triangle(c, last[j], last[(j + 1) % n], point((front + back) * 0.5, y, offset));
  }
  sculpt(basalt, [[-0.19, 2.44, -2.41, 2.76], [0.56, 2.31, -2.26, 2.56], [0.72, 2.12, -1.95, 2.45]]);
  sculpt(tuff, [
    [0.51, 1.73, -1.92, 2.07], [1.65, 1.64, -1.71, 2.06],
    [3.88, 1.36, -1.34, 2.22], [4.52, 1.16, -1.15, 1.82],
    [4.92, 1.04, -1.22, 1.14], [5.81, 0.996, -1.33, 1.16],
  ]);
  sculpt(tuff, [
    [5.24, 1.56, -1.11, 1.12], [5.72, 2.02, -1.32, 1.108],
    [6.29, 1.945, -1.59, 1.176], [6.95, 1.89, -1.731, 1.27],
    [8.62, 1.73, -1.83, 1.42], [9.08, 1.434, -1.94, 1.5],
    [9.64, 2.045, -1.92, 1.61], [10.13, 1.83, -1.865, 1.587],
    [11.92, 1.36, -1.694, 1.365], [12.24, 1.16, -1.561, 1.216],
  ]);
  sculpt(tuff, [[7.39, 2.256, 1.51, 0.561], [7.75, 2.77, 1.68, 0.464], [9.81, 1.98, 1.335, 0.232]]);
  for (const d of [-1, 1]) {
    sculpt(tuff, [[6.56, -0.268, -0.94, 0.084], [7.02, 0.285, -0.89, 0.264], [9.81, -0.14, -0.67, 0.202]], d * 1.431);
    sculpt(basalt, [[8.835, 1.705, 1.42, 0.409], [9.065, 1.746, 1.329, 0.554], [9.4, 1.862, 1.317, 0.44]], d * 0.782);
    g.beam(tuff, point(2.119, 9.73, d * 0.147), point(1.69, 9.48, d * 1.32), 0.317, 0.385);
    g.beam(tuff, point(1.402, 4.09, d * 1.717), point(1.553, 1.904, d * 1.453), 0.368, 0.277);
    g.beam(tuff, point(1.553, 1.904, d * 1.453), point(1.736, 1.438, d * 0.382), 0.292, 0.245);
    g.beam(basalt, point(1.961, 6.517, d * 0.705), point(2.146, 6.647, 0), 0.32, 0.195);
    g.beam(crevice, point(1.999, 6.436, d * 0.68), point(2.259, 6.589, 0), 0.084, 0.086);
  }
  g.mesh(scene, parent.name + ".tuff", material).parent = parent;
}
