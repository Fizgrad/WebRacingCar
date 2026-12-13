import type { Scene, ShaderMaterial } from "../babylon";
import { SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Straight central leader with staggered, drooping branches. The outer
 * sprays break up the silhouette even in the small distant instances. */
export function pine(scene: Scene, mat: ShaderMaterial) {
  const g = new SceneryMesh();
  const far = new SceneryMesh();
  const rng = generator(416);
  for (const tree of [g, far]) tree.beam([0.257, 0.171, 0.123], [0, 0, 0], [0, 4.89, 0], 0.139);
  const colors: Tint[] = [[0.11, 0.23, 0.181], [0.138, 0.287, 0.214], [0.192, 0.34, 0.236], [0.263, 0.396, 0.263]];
  for (let i = 0; i < 111; i++) {
    const f = i / 111;
    const a = i * 2.399 + rng() * 0.37;
    const radius = (1.19 + 0.44 * rng()) * (1 - 0.91 * f) ** 0.77;
    const y = 0.74 + 4.29 * f;
    const dy = 0.24 - radius * (0.41 + 0.21 * rng());
    const color = colors[Math.floor(f * 2.6 + 1.34 * rng())];
    const point = (t: number, w: number, h: number): Vertex => [
      radius * (Math.cos(a) * t - Math.sin(a) * w),
      y + dy * t + h * radius,
      radius * (Math.sin(a) * t + Math.cos(a) * w),
    ];
    const tip = point(1, 0, 0.025);
    const inner = point(0, 0, 0.25);
    for (const sign of [-1, 1]) {
      const flank = point(0.42, 0.34 * sign, -0.17);
      far.triangle(color, inner, point(0.42, 0.48 * sign, -0.176), tip, 0.611, 1.29);
      g.triangle(color, inner, flank, tip, 0.55, 1.29);
      g.triangle(color, flank, point(0, 0, -0.257), tip, 0.48, 0.75);
      for (let j = 0; j < 4; j++) {
        const u = 0.21 + j * 0.168;
        g.triangle(color, point(u - 0.22, 0, 0.129), point(u + 0.18, 0, 0),
          point(u + 0.19, sign * (0.5 - u * 0.34), -0.238 + 0.33 * rng()), 0.73, 1.36);
      }
    }
  }
  const mesh = g.mesh(scene, "pine.proto", mat);
  const small = far.mesh(scene, "pine.proto.far", mat);
  small.parent = mesh;
  small.isVisible = mesh.isVisible = false;
  mesh.addLODLevel(94, small);
  return mesh;
}

/** A crooked trunk, tiered boughs and clumps of foliage. The distant mesh
 * has the same arrangement of branches, but skips the small leaf sprays. */
export function broadleaf(scene: Scene, mat: ShaderMaterial, type: "tree" | "shrub" | "orchard" = "tree") {
  const shrub = type === "shrub";
  const near = new SceneryMesh(), far = new SceneryMesh();
  const rng = generator(shrub ? 133 : 293);
  const trunk: Tint = [0.226, 0.148, 0.113];
  const width = shrub ? 0.88 : 1.88;
  const count = shrub ? 16 : 31;
  if (!shrub) {
    for (const g of [near, far]) {
      g.beam(trunk, [0, -0.1, 0], [0.124, 1.64, 0.08], 0.288);
      g.beam(trunk, [0.124, 1.52, 0.08], [-0.21, 3.72, 0.12], 0.192);
    }
    for (let i = 0; i < 5; i++) {
      near.beam(trunk, [0, 0.75, 0], [0.47 * Math.sin(i * 1.25), -0.11, 0.44 * Math.cos(i * 1.25)], 0.114);
    }
  }
  for (let i = 0; i < count; i++) {
    const a = i * 2.399 + rng() * 0.4;
    const f = i / count;
    const radial = width * (0.72 + 0.32 * rng()) * Math.sqrt(1 - f * f);
    const x = Math.sin(a) * radial - f * width * 0.13;
    const z = Math.cos(a) * radial + f * width * 0.08;
    const y = (shrub ? 0.16 : 2.21) + width * (f * (shrub ? 0.56 : 1.13) + 0.34 * rng());
    const r = width * (0.27 + rng() * 0.26);
    if (!shrub && i % 2 === 0) {
      const elbow: Vertex = [x * 0.66, y * 0.76, z * 0.45];
      near.beam(trunk, [0.091 - 0.246 * f, 1.16 + f * 1.81, 0.071], elbow, 0.105);
      near.beam(trunk, elbow, [x, y, z], 0.068);
      far.beam(trunk, [0.091 - 0.246 * f, 1.16 + f * 1.81, 0.071], [x, y, z], 0.096);
    }
    const tone = rng() * 0.63 + 0.37 * f;
    const leaf: Tint = [0.141 + 0.203 * tone, 0.226 + 0.232 * tone, 0.113 + 0.103 * tone];
    const edge = (t: number, h: number): Vertex => {
      const d = r * (1 + 0.184 * Math.cos(4 * t + a)) * Math.sqrt(1 - h * h);
      return [x + d * Math.cos(t), y + 0.89 * r * h + 0.12 * r * Math.sin(3 * t), z + d * Math.sin(t)];
    };
    for (const g of [near, far]) {
      const n = g === near ? 8 : 5;
      if (g === near) {
        // Share normals across the crown. The lower surface stays in
        // shade, but small sprays can still catch the sky independently.
        g.surface(leaf, n, 4, (j,k) => {
          const h = [-.995,-.57,-.11,.59,.995][k];
          return edge(2 * Math.PI * j / n + a + k*.167, h);
        }, (j,k) => .57 + k*.176 + .071*Math.sin(a+j*4.82));
      }
      const top: Vertex = [x, y + 0.75 * r, z];
      const low: Vertex = [x, y - 0.78 * r, z];
      for (let j = 0; j < n; j++) {
        const t = 2 * Math.PI * j / n + a;
        const t2 = 2 * Math.PI * (j + 1) / n + a;
        const b = edge(t, -0.22), c = edge(t2, -0.22);
        if (g === far) {
          g.triangle(leaf, b, c, low, 0.68, 0.37);
          g.triangle(leaf, b, c, top, 0.78, 1.43);
        } else {
          // Short, splayed tufts to break the edge without giant spikes.
          for (let k = 0; k < 4; k++) {
            const bough = t + rng() * 0.72;
            const h = rng() * 1.42 - 0.59;
            const tip = edge(bough, h);
            const reach = r * (.144 + .086 * Math.cos(bough * 3.0 + h * 13));
            tip[0] += reach * Math.cos(bough);
            tip[2] += reach * Math.sin(bough);
            tip[1] += (.112 + .169 * Math.sin(4*bough)) * r;
            const end = edge(bough + .186, h - .135);
            g.triangle(leaf, edge(bough - .204, h - .16), end, tip, .68, 1.16 + .45 * rng());
            const fork: Vertex = [tip[0]+r*.14*Math.sin(bough), tip[1]+r*.085, tip[2]-r*.14*Math.cos(bough)];
            g.triangle(leaf, end, edge(bough+.103,h+.145), fork, .84, 1.31);
          }
        }
      }
    }
  }
  const name = shrub ? "bush.proto" : "tree.proto";
  const mesh = near.mesh(scene, name, mat);
  if (type === "orchard") return mesh;
  const small = far.mesh(scene, name + ".far", mat);
  small.parent = mesh;
  small.isVisible = mesh.isVisible = false;
  mesh.addLODLevel(shrub ? 32 : 67, small);
  if (shrub) mesh.addLODLevel(188, null);
  return mesh;
}

/** A whole nine-metre strip is one instance. Vary clump spacing and use
 * slender tapered blades, pale seed heads and darker roots for backlighting. */
export function grassPatch(scene: Scene, mat: ShaderMaterial) {
  const g = new SceneryMesh();
  const rng = generator(7919);
  const colors: Tint[] = [
    [0.42, 0.48, 0.219], [0.68, 0.584, 0.304],
    [0.27, 0.367, 0.19], [0.555, 0.51, 0.214],
  ];
  const mobile = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
  for (let i = 0; i < (mobile ? 102 : 176); i++) {
    const x = rng() ** 1.36 * 2.83;
    const z = 10.8 * (rng() - 0.5);
    const sway = 0.065 * Math.sin(z * 1.5 + x);
    const color = colors[Math.floor(rng() * colors.length)];
    const cluster = .812 + .175*Math.cos(2.18*z+x) + .18*Math.cos(3.18*x-z);
    const h = (.114 + .318*rng()) * Math.min(1.19,.64+x) * cluster;
    const stalks = 6;
    for (let j = 0; j < stalks; j++) {
      const px = x + rng() * 0.38, pz = z + rng() * 0.46;
      const a = rng() * Math.PI;
      const w = Math.min(0.026, 0.008 + 0.004 * x + rng() * 0.007);
      const dx = w * Math.cos(a), dz = w * Math.sin(a);
      const tip: Vertex = [px + sway + 0.23 * (rng() - 0.35), h * (0.53 + 0.81 * rng()), pz + 0.26 * (rng() - 0.5)];
      g.triangle(color, [px - dx, -0.032, pz - dz], [px + dx, -0.032, pz + dz], tip, 0.43, 1.39);
      if (j === 0 && h > 0.31) {
        const [u, y, v] = tip;
        g.triangle([0.93, 0.82, 0.49], [u - 0.014, y - 0.026, v], [u + 0.014, y - 0.026, v], [u + 0.028, y + 0.094, v], 0.87, 1.24);
      }
    }
  }
  const mesh = g.mesh(scene, "grass.proto", mat);
  mesh.isVisible = false;
  mesh.addLODLevel(83, null);
  return mesh;
}
