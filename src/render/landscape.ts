import { Scene, ShaderMaterial } from "../babylon";
import { Daylight, daylightGLSL } from "./daylight";

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 world, worldViewProjection;
varying vec3 worldPos;
varying vec2 road;
void main() {
  road = uv;
  worldPos = (world * vec4(position, 1.)).xyz;
  gl_Position = worldViewProjection * vec4(position, 1.);
}
`;

const shared = `
precision highp float;
${daylightGLSL}
uniform vec3 cameraPosition;
uniform sampler2D noiseMap;
uniform vec3 turf, asphalt, lineColor;
uniform vec4 vFogInfos;
varying vec3 worldPos;
varying vec2 road;

vec3 field(vec2 p) {
  float patches = texture2D(noiseMap, p * .0041).b;
  vec4 detail = texture2D(noiseMap, p * .055);
  float grain = texture2D(noiseMap, p * .198).r;
  vec3 green = turf * vec3(.40, .56, .48);
  vec3 dry = turf * vec3(1.17, .93, .733);
  float f = smoothstep(.02,1., patches + .38 * (detail.b-.5));
  vec3 grass = mix(green, dry, f);
  grass *= .82 + .29 * detail.g + .39 * (grain-.5) + .18 * (detail.a-.25);
  return grass;
}
vec3 aerial(vec3 color, float dist) {
  float fog = smoothstep(6., vFogInfos.z, dist);
  return mix(color, haze, clamp(fog + .21 * smoothstep(1., vFogInfos.y, dist), 0., 1.));
}
`;

const groundSource = `${shared}
void main() {
  vec2 p = worldPos.xz;
  float dist = length(cameraPosition - worldPos);
  gl_FragColor = vec4(aerial(field(p), dist), 1.);
}
`;

const roadSource = `${shared}
uniform float halfWidth;
void main() {
  vec3 view = normalize(cameraPosition - worldPos);
  float dist = length(cameraPosition - worldPos);
  float x = abs(road.x);
  float edge = x - halfWidth;
  vec2 p = worldPos.xz;
  vec4 fine = texture2D(noiseMap, p * .15);
  vec4 slab = texture2D(noiseMap, p * .018);
  vec4 dust = texture2D(noiseMap, p * .40);
  float grit = fine.r-.5 + .48 * (dust.r-.5);
  float streak = texture2D(noiseMap, road * vec2(.22, .0033)).b - .5;
  float track = abs(abs(x - halfWidth * .5) - .84 + .17 * (slab.b-.5));
  float worn = 1. - smoothstep(.05, .67, track);
  float scuff = (fine.g-.5)*.041 + grit*.104 + (slab.b-.5)*.12 + streak*.115;
  vec3 tar = mix(asphalt, vec3(asphalt.g), .60) * vec3(.79,.846,.833);
  tar += scuff - .034 * worn;
  float light = max(0., dot(reflect(-view, vec3(0.,1.,0.)), sunDir));
  float sheen = pow(light, 36.) * (.56 + .52 * slab.b + .32 * grit);
  tar += sunColor * sheen * (.168 + .052 * worn);
  tar += skyColor * .093 * pow(1. - view.y, 5.);

  // Broken paint with soft subpixel edges in the distance. Dash lengths are
  // in metres, independent of the spline density and chunk boundaries.
  float aa = clamp(.00083 * dist, .003, .15);
  float centre = (1.-smoothstep(.073-aa, .073+aa, x)) *
    (1. - smoothstep(1.58 - aa, 1.58 + aa, abs(mod(road.y, 9.) - 4.5)));
  float border = 1. - smoothstep(.084-aa, .084+aa, abs(edge + .22));
  float flecks = .79 + .34 * grit + .13 * (fine.g-.5) - .28 * smoothstep(.67, .96, fine.a);
  vec3 paint = mix(vec3(.94,.775,.51), lineColor, .27 + .66 * border);
  tar = mix(tar, paint, max(centre, border) * flecks * (1.-smoothstep(72.,181.,dist)));

  if (edge > -.13) {
    vec3 dirt = mix(turf * vec3(.91,.729,.66), tar, .26) + grit*.23 + (fine.g-.5)*.113;
    float jagged = edge + (fine.g-.5)*.143 + (slab.g-.5)*.095;
    tar = mix(tar, dirt, smoothstep(.0,.26,jagged));
    tar = mix(tar, field(p), smoothstep(.32,.95,jagged + .3*(slab.b-.5)));
  }
  gl_FragColor = vec4(aerial(tar, dist), 1.);
}
`;

export function createLandscape(scene: Scene, light: Daylight) {
  function surface(name: string, fragmentSource: string): ShaderMaterial {
    const mat = new ShaderMaterial(name, scene, { vertexSource, fragmentSource }, {
      attributes: ["position", "uv"],
      uniforms: ["world", "worldViewProjection", "cameraPosition"],
    });
    light.bind(mat);
    mat.setColor3("turf", light.ground);
    mat.setColor3("asphalt", light.road);
    mat.setColor3("lineColor", light.roadEdge);
    return mat;
  }
  const ground = surface("landscape.meadow", groundSource);
  ground.zOffset = 4;
  const road = surface("landscape.asphalt", roadSource);
  road.backFaceCulling = false;
  road.zOffset = -1;
  return { ground, road };
}
