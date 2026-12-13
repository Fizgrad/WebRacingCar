import { Mesh, Scene, ShaderMaterial, SubMesh, VertexData } from "../babylon";
import { daylightGLSL, type Daylight } from "./daylight";
import { crags, noise2 } from "./relief";

/** Mountain faces, foothills and a thin tree line, from the valley floor up
 * to the crest. Sample in Cartesian space so even the normals wrap at 360°. */
export function buildRanges(scene: Scene, light: Daylight) {
  const positions: number[] = [], colors: number[] = [];
  const sectors = Array.from({ length: 12 }, (): number[] => []);
  const layers = [
    { base: 735, range: 282, rows: 19, count: 1536 },
    { base: 545, range: 175, rows: 12, count: 1280 },
    { base: 438, range: 97, rows: 6, count: 1280 },
  ];
  for (const [layer, { base, range, rows, count }] of layers.entries()) {
    const offset = positions.length / 3;
    for (let i = 0; i < count; i++) {
      const indices = sectors[Math.floor(i * sectors.length / count)];
      const angle = i * 2 * Math.PI / count;
      const dx = Math.sin(angle), dz = Math.cos(angle);
      const peak = noise2(dx * 4.5 - 32, dz * 4.5 + 0.35);
      for (let j = 0; j < rows; j++) {
        const f = j / (rows - 1), r = base + f * range;
        const x = dx * r, z = dz * r;
        const stone = crags(x / 185, z / 185);
        const fold = noise2(x / 103, z / 103);
        const elevation = layer === 0
          ? (0.019 + peak * 0.104 + 0.136 * stone) * (1 - 0.14 * Math.cos(angle * 8))
          : layer === 1 ? 0.009 + 0.056 * fold + 0.053 * stone : 0.006 + 0.034 * fold + 0.015 * stone;
        const height = elevation * f ** 0.84 * r - 15 * (1 - f);
        positions.push(x, height, z);
        colors.push(layer, fold, stone, f);
        if (j === 0) continue;
        const p = offset + i * rows + j, q = offset + ((i + 1) % count) * rows + j;
        indices.push(p - 1, p, q - 1, q - 1, p, q);
      }
    }
  }
  // Share normals across the entire panorama. Only draw the angular sectors
  // intersecting the camera frustum, including when looking across north.
  const indices = sectors.flat();
  const data = new VertexData();
  data.positions = positions;
  data.colors = colors;
  data.indices = indices;
  data.normals = [];
  VertexData.ComputeNormals(positions, indices, data.normals, { useRightHandedSystem: true });
  const mesh = new Mesh("sky.ranges", scene);
  data.applyToMesh(mesh);
  mesh.releaseSubMeshes();
  let start = 0;
  for (const sector of sectors) {
    SubMesh.CreateFromIndices(0, start, sector.length, mesh);
    start += sector.length;
  }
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
      ${daylightGLSL}
      uniform vec3 wind;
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
        float sun = smoothstep(-.21, .6, dot(n, sunDir));
        float snow = smoothstep(.126,.172, altitude + .091*(n.y-.64) + .12*(ravine-.47) - s.a*.057);
        float glow = pow(max(0.,dot(sunDir,dir)), 12.);
        // Broad occlusion from the next ridge breaks up the sun-facing
        // slopes. Snow collects on shelves and in the thin channels below.
        vec4 bank = texture2D(noiseMap,pos.xz*.00111+wind.xy*.54);
        float key = sun * (.38+.62*smoothstep(.255,.63,bank.g));
        vec3 rock = skyColor * vec3(.194, .266, .323);
        rock *= .49 + .94 * ravine + .49 * (strata.z - .34);
        rock += sunColor * key * (.137 + .538*ravine);
        vec3 shelf = mix(skyColor * vec3(.61,.67,.76),vec3(.79,.77,.78),.1*daylightStrength());
        rock = mix(rock,shelf + sunColor * (.07+.517*key),snow);
        vec3 forest = skyColor * vec3(.093,.211,.224) * (.42 + 1.05*ravine);
        forest += sunColor * key * vec3(.236,.184,.096) * (.33 + strata.y);
        rock = mix(rock, forest, smoothstep(.36,1.09,layer));

        // Haze settles between foothills instead of whitening their peaks.
        // Small changes of density make overlapping ridges legible at dusk.
        float low = altitude + .021*(s.b-.48) + .027*(bank.g-.5);
        float valley = 1.-smoothstep(-.004, .101-.031*layer, low);
        vec3 air = mix(haze, skyColor, .52-.25*valley);
        air += sunColor * (.293*glow + .018);
        float mist = .31-.106*layer + .41*valley + .054*(s.b-.5);
        float veil = exp(-abs(low-.045)*66.) * smoothstep(.31,.73,bank.b);
        vec3 tint = mix(rock, air, mist+.23*veil);
        tint += sunColor * glow * (.146 + .15*valley + .092*veil);
        gl_FragColor = vec4(mix(haze,softHighlights(tint),smoothstep(-.009,.022,altitude)),1.);
      }`,
  }, { attributes: ["position", "normal", "color"], uniforms: ["worldViewProjection"] });
  material.backFaceCulling = false;
  light.bind(material);
  mesh.material = material;
  return { mesh, material };
}
