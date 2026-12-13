import { Mesh, Scene, ShaderMaterial, VertexData } from "../babylon";
import type { Daylight } from "./daylight";
import { crags, noise2 } from "./relief";

/** Mountain faces, foothills and a thin tree line, from the valley floor up
 * to the crest. Sample in Cartesian space so even the normals wrap at 360°. */
export function buildRanges(scene: Scene, light: Daylight) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const layers = [
    { base: 735, range: 282, rows: 19, count: 1536 },
    { base: 545, range: 175, rows: 12, count: 1280 },
    { base: 438, range: 97, rows: 6, count: 1280 },
  ];
  for (const [layer, { base, range, rows, count }] of layers.entries()) {
    const offset = positions.length / 3;
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count;
      const dx = Math.sin(angle), dz = Math.cos(angle);
      const peak = noise2(dx * 4.5 - 32, dz * 4.5 + 0.35);
      for (let j = 0; j < rows; j++) {
        const f = j / (rows - 1), r = base + f * range;
        const x = dx * r, z = dz * r;
        const stone = crags(x / 185, z / 185);
        const fold = noise2(x / 103, z / 103);
        const elevation = layer === 0
          ? (0.023 + peak * 0.095 + 0.128 * stone) * (1 - 0.14 * Math.cos(angle * 8))
          : layer === 1 ? 0.009 + 0.052 * fold + 0.053 * stone : 0.006 + 0.032 * fold + 0.012 * stone;
        const height = elevation * f ** 0.84 * r - 15 * (1 - f);
        positions.push(x, height, z);
        colors.push(layer, fold, stone, f);
        if (j === 0) continue;
        const p = offset + i * rows + j, q = offset + ((i + 1) % count) * rows + j;
        indices.push(p - 1, p, q - 1, q - 1, p, q);
      }
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.colors = colors;
  data.indices = indices;
  data.normals = [];
  VertexData.ComputeNormals(positions, indices, data.normals, { useRightHandedSystem: true });
  const mesh = new Mesh("sky.ranges", scene);
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.applyFog = false;
  const material = new ShaderMaterial("sky.stone", scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 color;
      uniform mat4 worldViewProjection;
      varying vec3 pos, slope, strata;
      void main() {
        pos = position;
        slope = normal.y < 0. ? -normal : normal;
        strata = color.rgb;
        gl_Position = worldViewProjection * vec4(position, 1.);
      }`,
    fragmentSource: `
      precision highp float;
      uniform vec3 sunDir, sunColor, skyColor, haze;
      uniform sampler2D noiseMap;
      varying vec3 pos, slope, strata;
      void main() {
        vec3 dir = normalize(pos);
        float layer = strata.x;
        float altitude = dir.y;
        // Small rock faces and snow gullies follow the tilt of the ridges.
        vec2 uv = pos.xz * .0057 + pos.y * vec2(.0021,-.0014);
        vec4 s = texture2D(noiseMap, uv);
        vec4 t = texture2D(noiseMap, uv * 4.1 + s.b * .076);
        float ravine = .53*s.b + .25*t.b + .22*t.g;
        vec3 n = normalize(slope + .31 * vec3(s.g - .5, t.g - .5, s.a - .32));
        float sun = smoothstep(-.09, .58, dot(n, sunDir));
        float snow = smoothstep(.123,.187, altitude + .058*(n.y-.7) + .108*(ravine-.47) - s.a*.04);
        float glow = pow(max(0.,dot(sunDir,dir)), 12.);
        vec3 rock = skyColor * vec3(.27, .36, .47);
        rock *= .54 + .79 * ravine + .44 * (strata.z - .34);
        rock += sunColor * sun * (.13 + .42*ravine);
        rock = mix(rock, skyColor * .83 + sunColor * (.10 + .33*sun), snow);
        vec3 forest = skyColor * vec3(.16,.289,.312) * (.63 + .81*ravine);
        forest += sunColor * sun * vec3(.19,.18,.104) * (.39 + strata.y);
        rock = mix(rock, forest, smoothstep(.4,1.35,layer));
        vec3 air = mix(haze, skyColor, .32);
        air += sunColor * (.33*glow + .036);
        float valley = 1.-smoothstep(-.002, .092-.029*layer, altitude + .021*(s.b-.48));
        float mist = .32-.093*layer + .47*valley + .09*(s.b-.5);
        vec3 tint = mix(rock, air, mist);
        tint += sunColor * glow * (.127 + .054 * valley);
        gl_FragColor = vec4(mix(haze,tint,smoothstep(-.008,.016,altitude)),1.);
      }`,
  }, { attributes: ["position", "normal", "color"], uniforms: ["worldViewProjection"] });
  material.backFaceCulling = false;
  light.bind(material);
  mesh.material = material;
  return { mesh, material };
}
