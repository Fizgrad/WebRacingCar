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
uniform vec3 turf, asphalt, lineColor, wind;
uniform vec4 carPose;
uniform vec4 vFogInfos;
varying vec3 worldPos;

// The same broad dapple crosses the gravel and the asphalt. Sample in
// metres, so the material stays put when the ground snaps to a new tile.
float sunlight(vec2 p) {
  float shade = texture2D(noiseMap, p * .00175 + wind.xy + vec2(.18,.6)).b;
  return smoothstep(.34,.66,shade);
}
vec3 field(vec2 p) {
  vec2 uv = mat2(.87,.49,-.49,.87) * p;
  vec4 patches = texture2D(noiseMap, uv * .0023);
  vec4 tufts = texture2D(noiseMap, p * .021 + .013 * patches.a);
  vec4 detail = texture2D(noiseMap, uv * .162);
  vec3 green = turf * vec3(.27,.397,.299);
  vec3 straw = turf * vec3(1.021,.792,.477);
  float density = .51 * patches.b + .35 * tufts.b + .14 * detail.g;
  vec3 grass = mix(green, straw, smoothstep(.27,.837,density));
  grass *= .88 + .24*tufts.a + .24*(detail.g-.5) + .33*(detail.r-.5);
  return grass * mix(vec3(.74,.81,.925),vec3(1.06,1.,.92),sunlight(p));
}
vec3 aerial(vec3 color, float dist) {
  float fog = smoothstep(6., vFogInfos.z, dist);
  return mix(color, haze, clamp(fog + .24 * smoothstep(3., .28 * vFogInfos.z, dist), 0., 1.));
}
// Project the low beams onto the same asphalt and verge as the daylight.
// The soft far cutoff and weak spill keep the centre line legible at dusk.
vec3 lowBeams(vec3 surface) {
  float dusk = 1. - smoothstep(.39,.708,skyColor.g);
  if (dusk < .005) return surface;
  vec2 offset = worldPos.xz - carPose.xy;
  float z = dot(offset,carPose.zw) - 2.;
  if (z < 0. || z > 43.) return surface;
  float x = abs(dot(offset,vec2(carPose.w,-carPose.z)));
  float u = abs(x-.689-.039*z) / (1.34+.139*z);
  float wash = smoothstep(.17,3.4,z)*(1.-smoothstep(6.,42.,z));
  float reach = wash*(1.-smoothstep(.18,1.22,u));
  float core = exp(-2.14*u*u) * wash;
  return surface + (vec3(.068,.072,.079)+surface*.44) * dusk*(.67*reach+.62*core);
}
`;

const groundSource = `${shared}
void main() {
  vec2 p = worldPos.xz;
  float dist = length(cameraPosition - worldPos);
  gl_FragColor = vec4(aerial(lowBeams(field(p)), dist), 1.);
}
`;

/** Blend shallow banks around ruins into the very same grass below them.
 * A noise-broken edge avoids alpha sorting against the projected shadows. */
export function soilSurface(scene: Scene, light: Daylight) {
  const mat = new ShaderMaterial("memory.ground", scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      uniform mat4 world, worldViewProjection;
      varying vec3 worldPos, soil;
      void main() {
        soil = color.rgb;
        worldPos = (world * vec4(position,1.)).xyz;
        gl_Position = worldViewProjection * vec4(position,1.);
      }`,
    fragmentSource: `${shared}
      varying vec3 soil;
      void main() {
        vec2 p = worldPos.xz;
        vec4 grit = texture2D(noiseMap,p*.24);
        vec4 silt = texture2D(noiseMap,p*.137);
        float d = worldPos.y + .158*(silt.b-.5) + .053*(grit.r-.5);
        float edge = smoothstep(.017,.135,d) * smoothstep(.0,.025,worldPos.y);
        vec3 dirt = soil * (.46+.37*grit.r+.46*silt.g) * (.39+.69*skyColor);
        vec3 surface = mix(field(p),dirt,edge);
        gl_FragColor = vec4(aerial(surface,length(cameraPosition-worldPos)),1.);
      }`,
  }, { attributes: ["position", "color"], uniforms: ["world", "worldViewProjection", "cameraPosition"] });
  mat.backFaceCulling = false;
  light.bind(mat);
  mat.setColor3("turf", light.ground);
  return mat;
}

const roadSource = `${shared}
uniform float halfWidth;
varying vec2 road;
void main() {
  vec3 view = normalize(cameraPosition - worldPos);
  float dist = length(cameraPosition - worldPos);
  float x = abs(road.x);
  float edge = x - halfWidth;
  vec2 p = worldPos.xz;
  vec4 fine = texture2D(noiseMap, p * .293);
  vec4 slab = texture2D(noiseMap, p * .0119);
  vec4 dust = texture2D(noiseMap, p * .671);
  vec4 seams = texture2D(noiseMap, p * .033 + .012 * slab.gb);
  float grit = fine.r-.5 + .63 * (dust.r-.5);
  vec4 grooves = texture2D(noiseMap, road * vec2(.174, .0019));
  float track = abs(abs(x - halfWidth * .5) - .84 + .104 * (slab.b-.5));
  float worn = (1.-smoothstep(.06,.62,track)) * (.67+.53*grooves.g);
  float scuff = (fine.g-.5)*.044 + grit*.147 + (slab.b-.5)*.119 + (grooves.b-.5)*.095;
  vec3 tar = mix(asphalt, vec3(asphalt.g), .71) * vec3(.59,.692,.707);
  tar += scuff - .032 * worn;
  // Occasional bitumen seams and spalling, band-limited with distance.
  float cut = abs(seams.g-.5 + (fine.b-.5)*.112);
  float crack = (1.-smoothstep(.003,.026,cut)) * smoothstep(.43,.73,slab.g);
  tar *= 1. - .56 * crack * (1.-smoothstep(8.,38.,dist));
  float wet = smoothstep(.492,.654,.58*slab.b + .28*seams.b + .14*fine.b + .059*worn);
  float graze = pow(1.-view.y,3.);
  vec3 n = normalize(vec3((fine.g-.5)*.063,1.,(fine.b-.5)*.126));
  vec3 reflected = reflect(-view, n);
  float facing = max(0., dot(reflected,sunDir));
  float dapple = sunlight(p);
  float sheen = pow(facing, 16.)*(.22+.49*wet+.18*worn);
  float sparkle = pow(facing, 137.)*(.41+.62*wet);
  tar *= (.84+.21*dapple) * (1.-.23*wet);
  vec3 skyLight = mix(haze, zenith(reflected), .69);
  tar += skyLight * graze * (.197 + .316*wet + .068*worn);
  tar += sunColor * (sheen + sparkle) * (.319+.475*dapple) * (1.+.4*grit);

  // Broken paint with soft subpixel edges in the distance. Dash lengths are
  // in metres, independent of the spline density and chunk boundaries.
  float aa = clamp(.00083 * dist, .003, .15);
  float centre = (1.-smoothstep(.073-aa, .073+aa, x)) *
    (1. - smoothstep(1.58 - aa, 1.58 + aa, abs(mod(road.y, 9.) - 4.5)));
  float border = 1. - smoothstep(.084-aa, .084+aa, abs(edge + .22));
  float flecks = .74 + .46*grit + .27*(fine.g-.5) - .47*smoothstep(.52,.893,fine.a);
  vec3 paint = mix(vec3(.946,.714,.363), mix(vec3(.88,.878,.825),lineColor,.35), .064 + .92 * border);
  tar = mix(tar, paint, max(centre, border) * clamp(flecks+.074*dapple,0.,1.) * (1.-smoothstep(72.,181.,dist)));

  if (edge > -.13) {
    vec3 dirt = mix(turf * vec3(.74,.565,.56), tar, .26) + grit*.269 + (fine.g-.5)*.14;
    float jagged = edge + (fine.g-.5)*.183 + (slab.g-.5)*.116 + (seams.b-.5)*.197;
    tar = mix(tar, dirt, smoothstep(.0,.26,jagged));
    tar = mix(tar, field(p), smoothstep(.32,.95,jagged + .3*(slab.b-.5)));
  }
  gl_FragColor = vec4(aerial(lowBeams(tar), dist), 1.);
}
`;

export function createLandscape(scene: Scene, light: Daylight) {
  const pose = [0, 0, 0, 0];
  function surface(name: string, fragmentSource: string): ShaderMaterial {
    const mat = new ShaderMaterial(name, scene, { vertexSource, fragmentSource }, {
      attributes: ["position", "uv"],
      uniforms: ["world", "worldViewProjection", "cameraPosition"],
    });
    light.bind(mat);
    mat.setArray4("carPose", pose);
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
  function aim(x: number, z: number, yaw: number) {
    pose[0] = x;
    pose[1] = z;
    pose[2] = Math.sin(yaw);
    pose[3] = Math.cos(yaw);
  }
  return { ground, road, aim };
}
