import type { InstancedMesh, Scene, ShaderMaterial } from "../../babylon";
import type { SceneryBodies } from "../../physics/scenery";
import { pane, red, shadow, slate, soot, step, tile, zinc } from "../county/palette";
import { Finish, SceneryMesh, type Tint } from "../sceneryMesh";

const white: Tint = [.87, .855, .801];
const beam: Tint = [.403, .221, .118, Finish.wood];
const roof: Tint = [.188, .211, .237];
const stone: Tint = [.331, .312, .281];

/** Road faces local -Z. The masonry base extends into the hillside so the
 * small forecourt stays level even where the verge falls away. */
export function farmstead(scene: Scene, material: ShaderMaterial, style: "gable" | "terrace" | "flat") {
  const g = new SceneryMesh();
  const modern = style !== "gable";
  g.box(stone, 0, -.65, 0, 8.6, 1.72, 8);
  g.box(step, 0, .27, 0, 8.66, .12, 8.06);
  g.box(step, 0, -.78, -4.182, 2.96, 1.83, .36);
  g.box(stone, 0, -.88, -4.54, 3.1, 1.83, .36);
  g.box(modern ? tile : white, 0, 1.88, 1, 8, 3.1, 5);
  if (style === "terrace") g.box([.784, .624, .562], -1.74, 4.92, 1, 4.52, 2.98, 5);
  // Keep the courtyard entrance open, including in the collision shell.
  for (const side of [-1, 1]) g.box(slate, 3.05*side, .66, -3.87, 2.5, .66, .23);
  const [vertices, indices] = g.collisionData();
  for (const side of [-1, 1]) {
    g.box(step, 3.05*side, 1.04, -3.87, 2.56, .1, .28);
    g.box(pane, 4.015*side, 2.04, 1.23, .04, 1.32, 1.27);
    g.box(soot, 4.045*side, 2.04, 1.23, .04, 1.32, .07);
    g.box(pane, 2.57*side, 2.04, 3.52, 1.41, 1.32, .06);
    g.box(soot, 2.57*side, 2.04, 3.565, .07, 1.32, .04);
  }
  g.box(stone, 0, .563, 1, 8.06, .466, 5.06);
  function window(x: number, y: number, barred = false) {
    g.box(soot, x, y, -1.54, 1.84, 1.68, .11);
    g.box(pane, x, y, -1.61, 1.66, 1.49, .05);
    g.box(soot, x, y+.37, -1.66, 1.72, .062, .05);
    g.box(soot, x, y, -1.66, .067, 1.56, .05);
    g.box(step, x, y-.88, -1.61, 2.01, .1, .26);
    if (!barred) return;
    for (let i=-5; i<=5; ++i) g.box(zinc, x+i*.187, y, -1.83, .026, 1.79, .025);
    for (const dy of [-.87, -.2, .87]) g.box(zinc, x, y+dy, -1.71, 1.91, .048, .28);
  }
  // Narrow paper couplets beside the double doors.
  const door = style === "terrace" ? .54 : 0;
  g.box(shadow, door, 1.595, -1.54, 1.77, 2.53, .12);
  for (const side of [-1, 1]) {
    g.box(modern ? slate : beam, door+.393*side, 1.455, -1.63, .748, 2.25, .075);
    g.box(red, door+1.014*side, 1.821, -1.536, .17, 1.89, .081);
  }
  window(2.61, 2.018, style === "flat");
  if (modern) g.box(white, 0, 3.46, .91, 8.36, .2, 5.56);
  if (style === "terrace") {
    // Hefeng: tiled lower storey, roller shutter and a stepped roof terrace.
    g.box(white, -1.74, 6.47, 1, 4.94, .21, 5.53);
    g.box(white, -1.74, 6.737, -1.47, 4.55, .33, .15);
    g.box(slate, -2.21, 1.67, -1.56, 3.029, 2.68, .133);
    g.box([.737, .68, .557], -2.21, 1.646, -1.65, 2.83, 2.626, .078);
    for (let i=0; i<12; i++) g.box(step, -2.21, .43+i*.213, -1.706, 2.83, .034, .04);
    window(-2.21, 4.988, true);
    g.box(tile, -.416, 4.76, -1.741, .972, .644, .48);
    g.box(zinc, -.54, 4.76, -1.987, .558, .527, .035);
    g.box(pane, -1.74, 5, 3.52, 1.78, 1.49, .07);
    g.box(pane, -4.019, 5, 1.23, .07, 1.49, 1.78);
    g.box(white, 2.27, 3.872, -1.496, 3.615, .666, .166);
    g.box(white, 3.979, 3.872, 1.023, .18, .666, 4.883);
    g.beam(roof, [2.21, 3.483, -1.764], [2.21, 3.128, -2.39], 3.95, .126);
  } else if (style === "flat") {
    // Low courtyard wing with a tiled awning and ventilated brick parapet.
    window(-2.61, 2.018, true);
    g.beam(roof, [0, 3.48, -1.76], [0, 3.09, -2.55], 8.54, .139);
    for (let i=-9; i<=9; ++i) g.box(slate, i*.428, 3.722, -1.467, .246, .34, .163);
    g.box(step, 0, 3.92, -1.467, 8.12, .111, .21);
    for (const side of [-1,1]) g.box(slate, 3.966*side, 3.729, .997, .158, .355, 5.032);
  } else {
    // Kouqian: limewashed gables, exposed timber posts and purlin ends
    // below a projecting, blue-grey tile roof.
    window(-2.61, 2.018);
    for (const x of [-3.94, -1.38, 1.38, 3.94]) g.box(beam, x, 1.89, -1.55, .158, 3.12, .185);
    g.box(beam, 0, 3.264, -1.558, 8.27, .188, .232);
    for (const side of [-1, 1]) {
      const x = 4*side;
      g.triangle(white, [x, 3.43, -1.5], [x, 3.43, 3.5], [x, 4.583, 1]);
      g.beam(roof, [0, 4.64, 1], [0, 3.247, 1+3.12*side], 8.82, .18);
      g.box(slate, 0, 3.237, 1+3.12*side, 8.89, .184, .165);
      for (let i=1; i<=3; ++i) {
        g.box(beam, 0, 4.44-i*.411, 1+side*i*.918, 8.58, .168, .167);
      }
    }
    g.box(slate, 0, 4.706, 1, 8.97, .202, .256);
  }

  const mesh = g.mesh(scene, (modern ? "hefeng." : "kouqian.") + style + ".home.proto", material);
  mesh.isVisible = false;
  return {
    mesh,
    collide(node: InstancedMesh, bodies: SceneryBodies) {
      bodies.mesh(node, vertices.slice(), indices);
    },
  };
}
