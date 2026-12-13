import { Props, brass, rubber } from "./props";
import type { Scene, ShaderMaterial, TransformNode } from "../babylon";
import { Finish, SceneryMesh, type Tint } from "./sceneryMesh";

type Section = [x: number, y: number, z: number, radius: number, depth: number];

/** Tapered elliptical sections perpendicular to a spine in the XY plane. */
function loft(g: SceneryMesh, tint: Tint, path: Section[], sides = 12): void {
  g.surface(tint, sides, path.length - 1, (j,i) => {
    const [x, y, z, r, d] = path[i];
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const t = 2 * Math.PI * j / sides;
    const c = Math.cos(t);
    return [x - r * c * Math.sin(angle), y + r * c * Math.cos(angle), z + d * Math.sin(t)];
  }, (j,i) => .89 + .105*Math.cos(j * 2 * Math.PI / sides) + .016*Math.sin(i*31 + j*17));
}

export function buildSauropod(scene: Scene, parent: TransformNode, material: ShaderMaterial): void {
  const g = new Props();
  const jade: Tint = [0.39, 0.591, 0.477, Finish.hide];
  const shade: Tint = [0.194, 0.314, 0.297, Finish.hide];
  const chalk: Tint = [0.865, 0.838, 0.657];
  loft(g, jade, [
    [-18, 6.73, 0, 0.028, 0.028], [-15, 6.4, 0, 0.269, 0.26], [-12, 6.45, 0, 0.46, 0.38],
    [-9, 6.97, 0, 0.69, 0.55], [-6.6, 7.39, 0, 0.973, 0.94], [-5, 7.31, 0, 1.69, 1.58],
    [-3.1, 6.85, 0, 2.55, 2.11], [-1, 6.39, 0, 2.64, 2.33], [1, 6.14, 0, 2.42, 2.21],
    [2.74, 6.42, 0, 2.12, 1.67], [3.85, 7.63, 0, 1.34, 1.32], [4.52, 9.26, 0, 1.01, 1.03],
    [4.82, 11.28, 0, 0.83, 0.82], [4.98, 13.26, 0, 0.736, 0.75], [5.19, 15, 0, 0.681, 0.65],
    [5.73, 16.26, 0, 0.604, 0.613], [6.23, 16.68, 0, 0.77, 0.74], [6.95, 16.83, 0, 0.849, 0.77],
    [7.55, 16.53, 0, 0.565, 0.627], [8.25, 16.35, 0, 0.382, 0.44], [8.48, 16.29, 0, 0.018, 0.032],
  ], 16);
  for (const s of [-1, 1]) {
    for (const x of [-3.39, 2.64]) {
      const dx = x + s * 0.31;
      const z = 1.22 * s;
      loft(g, jade, [
        [dx, 0.014, z, 0.72, 0.61], [dx, 0.37, z, 0.8, 0.62], [dx - 0.12, 0.93, z, 0.57, 0.53],
        [dx - 0.23, 2.28, z, 0.555, 0.52], [dx + 0.056, 3.33, z, 0.759, 0.675],
        [dx, 4.35, z, 0.744, 0.661], [x, 5.67, z * 0.98, 1.112, 0.998], [x, 6.74, z * 0.77, 0.938, 0.87],
      ]);
      g.soft(shade, dx, .146, z, 1.58, .337, 1.28, .85, 12, 6);
      for (let j=-1;j<=1;j++) g.soft([.48,.432,.312],dx+.663-.1*j*j,.17,z+j*.31,.32,.314,.289,.7,8,5);
    }
    loft(g, shade, [[6.871, 16.933, s * 0.738, 0.05, 0.055], [7.084, 16.984, s * 0.741, 0.224, 0.109], [7.31, 17, s * 0.71, 0.01, 0.01]]);
    loft(g, chalk, [[7, 17.027, s * 0.817, 0.03, 0.015], [7.093, 17.044, s * 0.82, 0.078, 0.04], [7.21, 17.04, s * 0.78, 0.005, 0.005]]);
    g.soft(rubber,8.048,16.538,s*.427,.184,.127,.049,.93,8,5);
    g.pipe(shade,[[7.234,16.213,s*.487],[7.803,16.142,s*.493],[8.347,16.166,s*.249]],.041,5);
    for (let i = 0; i < 11; i++) {
      const t = 0.25 + i * 0.18;
      const x = -1 + 4.3 * Math.cos(t);
      const y = 6.72 + 1.72 * Math.sin(t);
      const z = s * (1.75 + 0.37 * Math.sin(2 * t));
      g.triangle(shade, [x - 0.217, y, z], [x + 0.252, y, z], [x - 0.5, y - 0.74, z + s * 0.17]);
    }
  }
  for (let i = 0; i < 17; i++) {
    const x = -8 + i * 0.689;
    const y = 9.33 - 0.058 * (x + 2.77) ** 2;
    g.triangle(shade, [x - 0.294, y - 0.41, 0], [x + 0.38, y - 0.44, 0], [x - 0.23, y + 0.27, 0]);
  }
  g.mesh(scene, parent.name + ".skin", material).parent = parent;
}

/** The watchers remain faceless. Varied shoulders and bent limbs give the
 * three figures different silhouettes without moving their existing anchors. */
export function buildWatcher(
  scene: Scene, parent: TransformNode, material: ShaderMaterial, i: number,
  style: "watcher" | "bound" | "alabaster" | "violet" = "watcher",
) {
  const g = new Props();
  const coat: Tint = style === "alabaster" ? [0.932, 0.811, 0.731] :
    style === "violet" ? [0.574, 0.471, 0.724] : [0.145, 0.112, 0.167, Finish.cloth];
  const ivory: Tint = [0.951, 0.852, 0.749];
  loft(g, coat, [
    [0, 4.16, 0, 1.127, 0.789], [0, 4.61, 0, 1.168, 0.824], [0, 5.75, 0, 0.996, 0.77],
    [0, 7.68, 0, 0.972, 0.71], [0, 9.35, 0, 1.334, 0.88], [0, 10.868, 0, 1.43, 0.854],
    [0, 11.278, 0, 1.267, 0.75], [0, 11.579, 0, 0.672, 0.649], [0, 12.11, 0, 0.529, 0.537],
  ]);
  for (const s of [-1, 1]) {
    const x = s * 0.598;
    const offset = i * 0.23;
    loft(g, coat, [
      [x, 0.0, -0.33, 0.46, 0.71], [x, 0.31, -0.31, 0.467, 0.672], [x, 0.752, 0, 0.307, 0.33],
      [x, 1.75, 0, 0.37, 0.37], [x, 2.816, -offset, 0.3, 0.327], [x, 4.256, 0, 0.5, 0.51], [x, 5.21, 0, 0.48, 0.494],
    ]);
    loft(g, coat, [
      [s * (1.327 + offset), 3.112, 0.05, 0.08, 0.09], [s * 1.676, 3.76, 0.05, 0.24, 0.36],
      [s * 1.641, 4.571, 0.05, 0.215, 0.235], [s * (1.573 + offset), 6.966, 0.16, 0.332, 0.326],
      [s * (1.647 + offset), 7.598, 0.136, 0.29, 0.277], [s * 1.445, 10, 0, 0.442, 0.443],
      [s * 1.265, 11, 0, 0.416, 0.463], [s * 0.931, 11.345, 0, 0.094, 0.074],
    ]);
  }
  loft(g, ivory, [
    [0, 11.52, -0.08, 0.04, 0.04], [0.04, 11.835, -0.12, 0.486, 0.576], [0.02, 12.454, -0.05, 0.727, 0.789],
    [0, 13.162, 0.05, 0.838, 0.889], [0, 13.657, 0.111, 0.747, 0.728], [0, 13.96, 0.123, 0.498, 0.449],
    [0, 14.132, 0.096, 0.033, 0.038],
  ], 16);
  // Folds fall outward from the collar without hiding the blank mask.
  if (style === "bound" || style === "watcher") {
    const collar: Tint = [.255,.191,.24,Finish.cloth];
    for (const d of [-1,1]) {
      g.triangle(collar,[0,9.6,-.926],[d*1.137,11.022,-.642],[d*.588,11.625,-.611],.69,1.36);
      g.pipe(collar,[[d*1.006,4.216,-.468],[d*.732,7.518,-.501],[d*.849,9.44,-.697]],.064);
    }
    for(let j=0;j<5;j++) g.disc(brass,[0,6.286+j*.719,-.831],.071,.052,"z",8);
  }
  if (style === "bound") {
    loft(g, [0.202, 0.146, 0.245], [[0, 12.826, 0.025, 0.828, 0.896], [0, 13.241, 0.05, 0.871, 0.929]], 24);
    loft(g, [0.549, 0.416, 0.654], [[0, 4.42, 0, 1.271, 0.931], [0, 5.12, 0, 1.214, 0.91]], 16);
  }
  if (style === "violet" || style === "alabaster") {
    // Draped fabric over the sculpted figures.
    loft(g, [0.289, 0.552, 0.424], [
      [0, 2.721, 0, 1.25, 0.981], [0, 4.5, 0, 1.23, 0.948], [0, 5.73, 0, 1.069, 0.824],
    ], 18);
    if (style === "violet") {
      loft(g, [0.147, 0.102, 0.129], [
        [0, 9.661, 0.722, 0.927, 0.252], [0, 11.86, 0.629, 0.81, 0.45],
        [0, 13.32, 0.51, 0.887, 0.56], [0, 13.86, 0.165, 0.673, 0.572], [0, 14.17, 0.133, 0.055, 0.059],
      ]);
    }
  }
  g.mesh(scene, parent.name + ".coat", material).parent = parent;
}

/** An open cross-section lets the driver see the fluorescent corridors
 * on approach, instead of only seeing a featureless exterior wall. */
export function buildCorridor(
  scene: Scene, parent: TransformNode, material: ShaderMaterial, side: number, ordinal: number,
) {
  const g = new Props();
  const plaster: Tint = [0.858, 0.751, 0.421];
  const edge: Tint = [0.449, 0.334, 0.184];
  const light: Tint = [1.64, 1.575, 1.225];
  const tile: Tint = [0.83, 0.754, 0.586];
  const voidColor: Tint = [0.108, 0.082, 0.094];
  const x = 15.5 * side;
  const outside = x + side * 6.65;
  const opening = x - side * 6.65;
  g.box(edge, x, 0.09, 0, 13.5, 0.18, 27);
  g.box(tile, x, 3.5, 0, 13.5, 0.2, 27);
  g.box(plaster, outside, 1.7, 0, 0.24, 3.4, 27);
  g.box(plaster, x, 1.7, 13.4, 13.5, 3.4, 0.24);
  g.box(plaster, x + side * 3.2, 1.7, -13.4, 7.11, 3.4, 0.24);
  g.box(plaster, opening, 1.7, 10.2, 0.24, 3.4, 6.2);
  g.box(plaster, opening, 1.7, -9.37, 0.24, 3.4, 3.1);
  g.box(edge, x, 3.314, -13.51, 13.5, 0.13, 0.14);
  g.box(edge, opening, 3.314, 0, 0.162, 0.13, 27);
  g.box(voidColor, outside - side * 0.14, 1.34, 3.4, 0.08, 2.65, 1.9);
  const casing: Tint = [0.52, 0.392, 0.219];
  for (const z of [2.4, 4.4]) {
    g.box(casing, outside - side * 0.21, 1.43, z, 0.14, 2.58, 0.12);
  }
  g.box(casing, outside - side * 0.21, 2.72, 3.4, 0.14, 0.15, 2.12);
  g.box(edge, outside - side * 0.15, 0.294, 0, 0.11, 0.23, 27);
  g.box(edge, opening, 0.294, 10.2, 0.31, 0.23, 6.24);
  g.box(edge, opening, 0.294, -9.37, 0.31, 0.23, 3.14);
  g.box(edge, x, 0.294, 13.251, 13.5, 0.23, 0.106);
  for (let i = -5; i <= 5; i++) {
    g.box(casing, x + i * 1.214, 3.397, 0, 0.036, 0.021, 27);
  }
  for (let i = -5; i <= 5; i++) {
    const z = 2.49 * i;
    g.box(edge, x, 3.388, z, 13.5, 0.022, 0.035);
    if (i % 2 === 0) {
      g.box(plaster, x - side * 2.7, 1.7, z, 0.487, 3.35, 0.528);
      g.box(edge, x - side * 2.7, 0.315, z, 0.548, 0.293, 0.551);
      for (const dx of [-4.64, 1.57]) {
        g.box(edge, x + dx * side, 3.318, z, 2.849, 0.126, 0.543);
        g.box(light, x + dx * side, 3.241, z, 2.678, 0.052, 0.409);
      }
    }
  }
  for (const z of [-6.9, 6.9]) {
    g.box(plaster, x + side * 3.7, 1.7, z, 6.0, 3.35, 0.24);
    g.box(edge, x + side * 3.7, 0.312, z, 6.0, 0.256, 0.299);
  }
  for (let i = 0; i < 19; i++) {
    g.box([0.731, 0.599, 0.294], x + side * (0.0 + i * 0.361), 1.82, -13.531, 0.031, 2.982, 0.022);
  }
  g.box(edge, x + side * 3.2, 0.31, -13.511, 7.11, 0.24, 0.13);
  g.mesh(scene, `memory.backrooms.${ordinal}.hall`, material).parent = parent;
}
