import type { SceneryBodies } from "../../physics/scenery";
import { Finish, type SceneryMesh, type Tint } from "../sceneryMesh";
import type { Road } from "./network";

const stone: Tint = [.85, .82, .74];
const pale: Tint = [.92, .90, .81];
const pier: Tint = [.63, .64, .61];
const shade: Tint = [.38, .42, .44];
const rail: Tint = [.19, .29, .32];
const ochre: Tint = [.92, .62, .17, Finish.enamel];
const light: Tint = [1, .91, .72, Finish.lamp];

/** Qingshui carries Kuizhou West Road over Shicheng First Road. The
 * two 30 m spans sit between short retained approaches. The lower road
 * crosses the second opening, not the centre support. */
export function qingShui(g: SceneryMesh, road: Road, bodies: SceneryBodies) {
  const { length, half } = road;
  const { x, y, z, yaw } = road.at(length / 2);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const centre = road.crossing - length / 2 - 15;
  for (const side of [-1, 1]) {
    const end = centre + side * 30;
    const width = length / 2 - side * end;
    g.box(pier, 0, -6.6, end + side * width / 2, 22.85, 8.9, width);
    g.box(stone, 0, -2.8, end, 23.5, 1.42, 1.75);
    for (const u of [-8, -2.68, 2.68, 8]) {
      g.box(shade, u, -1.96, end, 1.8, .44, 1.23);
      g.box(pier, u, -5.58, end, 1.45, 6.25, 1.18);
    }
  }
  g.box(stone, 0, -2.6, centre, 21, 1.12, 2.6);
  for (const u of [-7.15, 0, 7.15]) {
    g.box(pier, u, -6.65, centre, 1.95, 7.2, 2);
    g.box(stone, u, -3.32, centre, 2.83, 1.2, 2.4);
    g.box(shade, u, -1.96, centre, 1.92, .46, 1.58);
    for (let j = 0; j < 4; j++) {
      g.box(j % 2 ? rail : ochre, u, -8.67 + j*.32, centre, 2, .32, 2.04);
    }
  }
  const structure = g.collisionData();
  // The running surface is the exact same ribbon used by the tyres.
  g.box(stone, 0, -.4, 0, 24, .7, length);
  g.box(pale, 0, -.17, 0, 24.1, .25, length);
  for (const u of [-8.1, -2.7, 2.7, 8.1]) {
    g.box(shade, u, -1.29, centre, 4.98, 1.18, 60);
    g.box(pier, u, -.98, centre, 5.22, .68, 60);
  }
  for (const side of [-1,1]) {
    const edge = side * (half + .33), rim = side * 11.72;
    g.box(pier, side*9.76, .046, 0, 4.46, .27, length);
    g.box(stone, edge, .38, 0, .49, .74, length);
    g.box(rail, edge, .97, 0, .16, .15, length);
    for (const h of [.5, .8, 1.22]) g.box(rail, rim, h, 0, .13, .11, length);
    bodies.box(x+edge*cos, y+.5, z-edge*sin, .49, 1.13, length, yaw);
    bodies.box(x+rim*cos, y+.64, z-rim*sin, .26, 1.37, length, yaw);
    for (let s=-length/2+.6; s<length/2; s+=2.6) {
      g.box(rail, edge, .87, s, .09, .31, .13);
      g.box(stone, rim, .74, s, .34, 1.25, .36);
      g.box(ochre, edge-side*.257, .57, s, .032, .16, .19);
    }
    for (const t of [-33,0,33]) {
      const a = 10.98*side;
      g.box(rail, a, 3.84, t, .19, 7.6, .19);
      g.box(stone, a, .61, t, .43, .86, .43);
      for (const arm of [-1,1]) {
        g.beam(rail, [a,6.42,t], [a+arm*1.56,7.94,t], .14);
        g.beam(light, [a+arm*1.56,7.94,t], [a+arm*1.96,8.47,t], .33, .38);
      }
    }
  }
  return structure;
}
