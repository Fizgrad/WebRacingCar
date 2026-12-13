import { Mesh, Scene, ShaderMaterial, VertexData } from "../babylon";
import type { Daylight } from "./daylight";

/** A continuous ring of folded ridges beyond the end of the playable fog.
 * Build the silhouettes and scree facets once. Only the color changes at dusk. */
export function buildRanges(scene: Scene, light: Daylight) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const samples = 1152;
  const tau = 2 * Math.PI;
  let seed = 832437;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };
  for (let layer = 0; layer < 3; layer++) {
    const radius = 950 - layer * 144;
    const scale = 1 - layer * 0.317;
    const heights = new Float32Array(samples);
    // Periodic octaves keep the skyline intact across the wraparound seam.
    for (let step = 192; step >= 1; step = Math.floor(step / 2)) {
      const coarse = Float32Array.from({ length: samples / step }, random);
      for (let i = 0; i < samples; i++) {
        const j = Math.floor(i / step), f = (i % step) / step;
        heights[i] += 0.103 * (step / 192) ** 0.59 *
          (coarse[j] * (1 - f) + coarse[(j + 1) % coarse.length] * f);
      }
    }
    const rows = 5;
    const offset = positions.length / 3;
    for (let i = 0; i < samples; i++) {
      const angle = i * tau / samples;
      const h = Math.max(0.037, 0.088 + heights[i] * 0.88 + 0.023 * Math.sin(13 * angle + 2 * layer)) * scale;
      const slope = heights[(i + 1) % samples] - heights[(i + samples - 1) % samples];
      for (let j = 0; j < rows; j++) {
        const f = j / (rows - 1);
        const y = f * h - 0.025 * (1 - f);
        const r = radius - 90 * (1 - f);
        const a = angle + 0.027 * Math.sin(angle * 17 + layer) * (1 - f);
        positions.push(Math.sin(a) * r, y * radius, Math.cos(a) * r);
        const face = Math.min(1, Math.max(0, 0.48 + 21 * slope + 0.42 * random()));
        colors.push(layer, face, Math.max(0, y), f);
        if (j === 0) continue;
        const p = offset + i * rows + j, q = offset + ((i + 1) % samples) * rows + j;
        indices.push(p - 1, q - 1, p, p, q - 1, q);
      }
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.colors = colors;
  data.indices = indices;
  const mesh = new Mesh("sky.ranges", scene);
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.applyFog = false;
  const material = new ShaderMaterial("sky.stone", scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      uniform mat4 worldViewProjection;
      uniform vec3 sunDir, sunColor, skyColor, haze;
      varying vec3 tint;
      void main() {
        float glow = pow(max(0.,dot(sunDir,normalize(position))), 14.);
        vec3 rock = skyColor * vec3(.42,.475,.63);
        vec3 air = haze + .12*glow*sunColor;
        vec3 peak = mix(rock, air, .54 - .166*color.r);
        peak += sunColor * color.g * (.058 + .032*glow);
        peak = mix(peak, skyColor*1.17, .57*smoothstep(.125,.179,color.b+.019*color.g));
        tint = mix(haze, peak, smoothstep(.12,.91,color.a));
        gl_Position = worldViewProjection * vec4(position, 1.);
      }`,
    fragmentSource: `
      precision highp float;
      varying vec3 tint;
      void main() { gl_FragColor = vec4(tint, 1.); }`,
  }, { attributes: ["position", "color"], uniforms: ["worldViewProjection"] });
  material.backFaceCulling = false;
  light.bind(material);
  mesh.material = material;
  return { mesh, material };
}
