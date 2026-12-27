import { VertexData, type Mesh } from "../babylon";
import type { Impact } from "./damage";

/** Plastic deformation of the player's render shell. Always sample the
 * undeformed coordinates so adjacent patches fold together at their seams.
 * Keep the safety cell, wheels and Rapier mass properties independent. */
export class Crumple {
  private original?: Float32Array;
  private normals?: Float32Array;
  private deformed?: Float32Array;
  private finishes?: Float32Array;
  private scratched?: Float32Array;

  constructor(private readonly shell: Mesh, private readonly panelVertices: number, private readonly endZ: number) {}

  dent(hit: Impact, loss: number) {
    if (!this.original) {
      this.original = Float32Array.from(this.shell.getVerticesData("position")!);
      this.finishes = Float32Array.from(this.shell.getVerticesData("color")!);
      this.normals = Float32Array.from(this.shell.getVerticesData("normal")!);
    }
    const src = this.original;
    const out = this.deformed ??= src.slice();
    const colors = this.scratched ??= this.finishes!.slice();
    const depth = Math.sqrt(loss);
    const end = Math.abs(hit.z) > this.endZ;
    const roof = hit.y > .4;
    const radius = .46 + depth * .94;
    // The rider shares a draw call with the bike but never dents with it.
    for (let i = 0; i < this.panelVertices * 3; i += 3) {
      const x = src[i], y = src[i + 1], z = src[i + 2];
      const dx = x - hit.x, dy = y - hit.y, dz = z - hit.z;
      const w = Math.max(0, 1 - (dx * dx + dy * dy + dz * dz) / (radius * radius));
      if (!w) continue;
      // Preserve all earlier scuffs. A fractional weight within the paint
      // finish follows the dent even where adjacent patches share a seam.
      const kColor = i/3*4 + 3;
      if (this.finishes![kColor] === 1) {
        colors[kColor] = Math.max(colors[kColor], 1 + .4 * w * Math.min(1, depth*2.7));
      }
      const fold = Math.sin((end ? z : x) * 32 + 3 * y + (end ? x : z) * 4);
      const crush = depth * w * w * (1 + .19 * fold);
      if (roof) {
        out[i + 1] = Math.max(y - .24, out[i + 1] - .21 * crush);
      } else {
        const k = end ? i + 2 : i;
        const limit = end ? .48 : .21;
        const sign = Math.sign(end ? hit.z : hit.x);
        out[k] = src[k] - sign * Math.min(limit, (src[k] - out[k]) * sign + limit * crush);
        const lift = (.035 + .096 * fold) * crush;
        out[i + 1] = Math.max(y - .08, Math.min(y + .19, out[i + 1] + lift));
      }
    }
    const normals = new Float32Array(out.length);
    VertexData.ComputeNormals(out, this.shell.getIndices()!, normals, { useRightHandedSystem: true });
    // Keep the model's hand-blended normals away from the dent.
    for (let i = 0; i < src.length; i += 3) {
      if (out[i] === src[i] && out[i + 1] === src[i + 1] && out[i + 2] === src[i + 2]) {
        for (let k = i; k < i + 3; k++) normals[k] = this.normals![k];
      }
    }
    this.shell.setVerticesData("position", out);
    this.shell.setVerticesData("normal", normals);
    this.shell.setVerticesData("color", colors);
  }

  restore() {
    if (!this.deformed) return;
    this.shell.setVerticesData("position", this.original!);
    this.shell.setVerticesData("normal", this.normals!);
    this.shell.setVerticesData("color", this.finishes!);
    this.deformed = this.scratched = undefined;
  }
}
