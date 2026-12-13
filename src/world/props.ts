import { Vector3 } from "../babylon";
import { Finish, SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

// Faded paint, old upholstery and tarnished hardware recur across the memories.
export const chalk: Tint = [0.84, 0.77, 0.66];
export const blue: Tint = [0.26, 0.54, 0.61, Finish.enamel];
export const blush: Tint = [0.86, 0.36, 0.43, Finish.enamel];
export const ivory: Tint = [0.95, 0.86, 0.72, Finish.enamel];
export const brass: Tint = [0.72, 0.49, 0.23, Finish.metal];
export const steel: Tint = [0.47, 0.51, 0.53, Finish.metal];
export const iron: Tint = [0.165, 0.144, 0.18, Finish.metal];
export const rubber: Tint = [0.052, 0.042, 0.06, Finish.cloth];
export const oak: Tint = [0.55, 0.317, 0.183, Finish.wood];
export const walnut: Tint = [0.305, 0.164, 0.118, Finish.wood];
export const warm: Tint = [1.15, 0.91, 0.61, Finish.lamp];
export const tau = 2 * Math.PI;
const power = (x: number, p: number) => Math.sign(x) * Math.pow(Math.abs(x), p);

/** Curved details baked into their parent's mesh, never one draw per screw. */
export class Props extends SceneryMesh {
  soft(
    tint: Tint,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    powerXY = 0.34,
    sides = 16,
    rings = 8,
  ) {
    this.surface(
      tint,
      sides,
      rings,
      (i, j) => {
        const a = (tau * i) / sides,
          b = Math.PI * (j / rings - 0.5);
        const r = power(Math.cos(b), powerXY);
        return [
          x + w * 0.5 * r * power(Math.cos(a), powerXY),
          y + h * 0.5 * power(Math.sin(b), powerXY),
          z + d * 0.5 * r * power(Math.sin(a), powerXY),
        ];
      },
      (_, j) => 0.79 + 0.21 * Math.min(1, (j * 2) / rings),
    );
  }

  /** Round profile, with a fixed orientation even through a 90° bend. */
  pipe(tint: Tint, points: Vertex[], r: number, sides = 8, loop = false) {
    const n = points.length;
    const path = points.map((p) => Vector3.FromArray(p));
    const up = path.map((p, j) => {
      const prev = path[j - 1] ?? (loop ? path[n - 1] : p);
      return (path[j + 1] ?? (loop ? path[0] : p)).subtract(prev).normalize();
    });
    let across = Math.abs(up[0].z) < 0.95 ? Vector3.Forward() : Vector3.Right();
    this.surface(
      tint,
      sides,
      loop ? n : n - 1,
      (i, j) => {
        const t = (tau * i) / sides;
        const normal = Vector3.Cross(up[j], across).normalize();
        if (!i) across = Vector3.Cross(normal, up[j]).normalize();
        return path[j]
          .add(across.scale(r * Math.cos(t)))
          .addInPlace(normal.scale(r * Math.sin(t)))
          .asArray() as Vertex;
      },
      undefined,
      loop,
    );
  }

  /** Turn a profile of [height, radius] around the vertical (or X/Z) axis. */
  turn(tint: Tint, center: Vertex, profile: [number, number][], axis: "x" | "y" | "z" = "y", sides = 16) {
    this.surface(tint, sides, profile.length - 1, (i, j) => {
      const a = (tau * i) / sides;
      const [h, r] = profile[j];
      const u = r * Math.cos(a),
        v = r * Math.sin(a);
      const [x, y, z] = center;
      if (axis === "x") return [x + h, y + u, z + v];
      if (axis === "z") return [x + v, y + u, z + h];
      return [x + u, y + h, z + v];
    });
  }

  disc(tint: Tint, center: Vertex, radius: number, depth: number, axis: "x" | "y" | "z" = "y", sides = 16) {
    const h = depth / 2,
      r = radius;
    this.turn(
      tint,
      center,
      [
        [-h, 0],
        [-h, r * 0.93],
        [-h * 0.87, r],
        [h * 0.87, r],
        [h, r * 0.93],
        [h, 0],
      ],
      axis,
      sides,
    );
  }
}
