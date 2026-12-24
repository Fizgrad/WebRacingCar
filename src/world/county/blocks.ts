import { Building } from "./signs";
import { brick, cream, jade, pane, plaster, red, rust, shadow, slate, soot, step, tint, zinc } from "./palette";

export function backdrop(kind: number, near = true) {
  const g = new Building(),
    w = 16,
    h = kind % 3 === 1 ? 8.1 : 16 + kind * 2.4;
  const wall = [plaster, brick, tint(plaster, 0.71), tint(cream, 0.84), slate][kind];
  g.box(wall, 0, h * 0.5 - 0.69, 0, w, h + 1.38, 10);
  g.box(step, 0, h, 0, w + 0.35, 0.34, 10.47);
  for (let y = 2; y < h - 0.95; y += 2.994) {
    for (const d of [-1, 1]) {
      if (near) {
        for (let i = -2; i <= 2; i++) g.box(pane, i * 2.994, y, d * 5.03, 1.77, 1.62, 0.126);
        g.box(soot, d * 8.02, y, 1.62, 0.11, 1.61, 1.48);
      } else {
        const z = d * 5.09;
        g.quad(pane, [-6.8, y - .54, z], [6.8, y - .54, z], [6.8, y + .54, z], [-6.8, y + .54, z]);
      }
    }
  }
  if (kind === 1) {
    g.turn(
      brick,
      [3.77, h, 2.12],
      [
        [0, 1.56],
        [21, 0.821],
        [21.34, 0.98],
        [21.98, 0.98],
        [22, 0.64],
        [21, 0.62],
      ],
      "y",
      10,
    );
    for (let i = 0; i < 3; i++) g.disc(cream, [3.77, h + 15.75 + 1.64 * i, 2.12], 1.09 - i * 0.046, 0.752);
  } else {
    g.box(wall, 1, h + 1.368, 2, 4.56, 2.84, 3.874);
    g.box(zinc, -4, h + 2.2, 3, 0.111, 4.61, 0.111);
    g.box(slate, -4, h + 4.11, 3, 2.01, 0.088, 0.074);
  }
  return g;
}

export function lane(kind: number) {
  const g = new Building();
  const wall = kind % 2 === 0 ? brick : tint(cream, 0.74);
  g.box(wall, 0, 1.17, 2.64, 11.85, 3.32, 5.42);
  g.box(tint(slate, 0.91), 0, 2.782, 2.64, 12.27, 0.171, 5.72);
  for (const s of [-1, 1]) {
    g.quad(
      kind === 0 ? rust : slate,
      [-6.112, 2.73, 2.64 + s * 2.91],
      [6.112, 2.73, 2.64 + s * 2.91],
      [6.112, 3.951, 2.64],
      [-6.112, 3.951, 2.64],
    );
    const x = s * 5.92;
    g.triangle(wall, [x, 2.79, -0.091], [x, 2.79, 5.36], [x, 3.96, 2.64]);
  }
  g.box(soot, 1.51, 1.22, -0.129, 2.29, 2.44, 0.26);
  g.box(kind === 0 ? jade : red, 1.51, 1.137, -0.24, 2.162, 2.22, 0.093);
  g.box(slate, 1.51, 1.137, -0.305, 0.071, 2.22, 0.076);
  g.box(shadow, -2.56, 1.52, -0.135, 2.55, 1.66, 0.27);
  g.box(pane, -2.56, 1.52, -0.273, 2.34, 1.48, 0.081);
  for (let i = -3; i <= 3; i++) g.box(zinc, -2.56 + i * 0.35, 1.52, -0.356, 0.047, 1.63, 0.101);
  g.sign(kind === 0 ? 55 : 48, 4.117, 1.596, -0.095, 2.001, 0.681);
  return g;
}

export function sidewalk() {
  const g = new Building();
  // Only the top of each paver and the street edge of the kerb are
  // exposed. A single slab closes the underside across all the joints.
  g.box(tint(step, 0.92), 0, 0.024, 0, 12.13, 0.112, 4.86);
  for (let j = -7; j <= 7; j++) {
    const x = j * 0.807;
    const a = x-.392, b = x+.392;
    const kerb = tint(plaster, .84+.12*Math.sin(j*19));
    g.quad(kerb,[a,.138,-2.43],[b,.138,-2.43],[b,.138,-2.08],[a,.138,-2.08]);
    g.quad(kerb,[a,.07,-2.432],[b,.07,-2.432],[b,.138,-2.432],[a,.138,-2.432]);
    g.quad(tint(cream,.72),[a,.105,-2],[b,.105,-2],[b,.105,-1.28],[a,.105,-1.28]);
    if (j%2 === 0) g.quad(tint(slate,1.22),[x,.09,-1.38],[x+.031,.09,-1.38],[x+.031,.09,1.72],[x,.09,1.72]);
  }
  g.box(tint(slate, 0.76), 0, 0.083, 1.35, 12.021, 0.021, 0.64);
  g.box(shadow, 0, 0.078, 1.62, 12.029, 0.039, 0.229);
  return g;
}
