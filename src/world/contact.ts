import { elevationGLSL } from "./elevation";
import { Mesh, Scene, ShaderMaterial, TransformNode, VertexData } from "../babylon";
import type { Daylight } from "../render/daylight";

/** Soft projections, including a low-resolution silhouette of elevated parts.
 * A single transparent draw per site, no light camera or shadow map. */
export function contactMaterial(scene: Scene, light: Daylight): ShaderMaterial {
  const mat = new ShaderMaterial(
    "memory.contact",
    scene,
    {
      vertexSource: `
      precision highp float;
      ${elevationGLSL}
      attribute vec3 position;
      attribute vec4 color;
      uniform mat4 world, viewProjection;
      uniform vec3 sunDir, cameraPosition;
      varying float alpha;
      void main() {
        vec3 p = (world * vec4(position,1.)).xyz;
        p.xz -= sunDir.xz*position.y*clamp(.28/sunDir.y,.9,1.58);
        p.y = elevation(p.xz) + .035;
        alpha = color.a * .63 * (1.-smoothstep(120.,292.,length(cameraPosition-p)));
        gl_Position = viewProjection * vec4(p,1.);
      }`,
      fragmentSource: `
      precision highp float;
      varying float alpha;
      void main() {
        gl_FragColor = vec4(.033,.024,.055,alpha);
      }`,
    },
    {
      attributes: ["position", "color"],
      uniforms: ["world", "viewProjection", "cameraPosition"],
      needAlphaBlending: true,
    },
  );
  light.bind(mat);
  mat.zOffset = -1;
  mat.backFaceCulling = false;
  return mat;
}

/** Soft, ground-bound footprints, batched per encounter. The shadows stay
 * on the grass even when the object above them drifts or levitates. */
export class Footprints {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  spot(x: number, z: number, width: number, depth: number, strength = 1, elevation = 0): void {
    const n = 20;
    let row = 0;
    for (const [radius, alpha] of [
      [0.001, 1],
      [0.47, 0.81],
      [0.77, 0.25],
      [1, 0],
    ]) {
      const start = this.positions.length / 3;
      for (let j = 0; j < n; j++) {
        const a = (Math.PI * 2 * j) / n;
        this.positions.push(x + Math.cos(a) * width * radius, elevation, z + Math.sin(a) * depth * radius);
        this.colors.push(1, 1, 1, alpha * strength);
        if (row > 0) {
          const i = start + j,
            next = start + ((j + 1) % n);
          this.indices.push(i - n, next - n, i, i, next - n, next);
        }
      }
      row++;
    }
  }

  attach(parent: TransformNode, material: ShaderMaterial): void {
    if (!this.positions.length) return;
    const mesh = new Mesh(parent.name + ".contact", parent.getScene());
    const data = new VertexData();
    data.positions = this.positions;
    data.indices = this.indices;
    data.colors = this.colors;
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.hasVertexAlpha = true;
    mesh.isPickable = false;
    mesh.parent = parent;
  }
}
