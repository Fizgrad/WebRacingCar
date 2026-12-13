import { Scene, ShaderMaterial } from "../babylon";
import { Daylight, daylightGLSL, groundMistGLSL } from "../render/daylight";
import { relativeGLSL, relativeUniforms } from "../render/relative";
import { SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

/** Shared by the low banks, trees and pond. Vertex colours carry the
 * canopy tint; full-size stems and soil need no separate texture assets. */
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
#ifdef INSTANCES
  attribute vec4 world0, world1, world2, world3;
#else
  uniform mat4 world;
#endif
${relativeGLSL}
#ifdef GRASS
  uniform vec3 wind;
#endif
varying vec3 p, local, n, rgb;
void main() {
  #ifdef INSTANCES
    mat4 model = mat4(world0,world1,world2,world3);
  #else
    mat4 model = world;
  #endif
  local = position;
  n = mat3(model)*normal;
  rgb = color.rgb;
  vec3 relative = relativePoint(model,position);
  #ifdef GRASS
    // Bend only the tips. Sink the blades before the entire 11 m patch
    // leaves its LOD range, keeping an opaque pass without alpha sorting.
    vec3 worldPos = relative + cameraPosition;
    float gust = dot(worldPos.xz,vec2(.753,.491)) - 2900.*wind.x;
    float bend = sin(gust) + .31*sin(gust*2.23+worldPos.x);
    relative.xz += vec2(.123,.057)*bend*max(0.,position.y);
    float fade = smoothstep(39.,76.,length(relative));
    relative.y = mix(relative.y,model[3].y-cameraPosition.y-.079,fade);
  #endif
  p = relative;
  gl_Position = projectRelative(relative);
}
`;

const shared = `
precision highp float;
${daylightGLSL}
uniform vec3 cameraPosition, turf, wind;
uniform vec4 vFogInfos;
uniform sampler2D noiseMap;
varying vec3 p, local, n, rgb;
${groundMistGLSL}
vec3 aerial(vec3 color) {
  float d = length(p);
  float fog = clamp((d-vFogInfos.y)/(vFogInfos.z-vFogInfos.y),0.,1.);
  vec3 light = mix(color,haze+.054*sunColor,groundMist(p+cameraPosition,d));
  return mix(light,haze,fog);
}
`;

const canopySource = `${shared}
void main() {
  vec3 worldPos = p+cameraPosition;
  vec2 uv = worldPos.xz*vec2(.097,.132)+worldPos.y*vec2(.032,.107);
  vec4 small = texture2D(noiseMap,uv);
  vec4 broad = texture2D(noiseMap,uv*.22);
  float near = 1.-smoothstep(19.,47.,length(p));
  float leaves = smoothstep(-.025,.013,rgb.g-rgb.r) * near;
  vec4 sprays = texture2D(noiseMap,uv*3.67+.029*small.gb);
  float holes = .31*small.b + .32*sprays.g + .21*sprays.b + .16*sprays.r;
  if (holes < .374*smoothstep(-.025,.013,rgb.g-rgb.r)) discard;
  vec3 view = normalize(-p);
  vec3 normal = normalize(n+vec3(.0001)+(sprays.gba-.44)*leaves*.57);
  if (dot(normal,view)<0.) normal=-normal;
  float flecks = .681 + .54*small.g + .43*(small.r-.5) + .753*(broad.b-.5);
  float dapple = texture2D(noiseMap,worldPos.xz*.00128+wind.xy+vec2(.18,.6)).b;
  float corona = smoothstep(.43,.724,broad.g+.42*(small.g-.5));
  float wrap = smoothstep(-.34,.79,dot(normal,sunDir));
  float back = pow(max(0.,dot(-view,sunDir)),3.);
  float ao = .61 + .39*smoothstep(-.035,.71,local.y);
  flecks *= 1.+leaves*(.94*(holes-.45)+.15*(sprays.r-.5));
  vec3 ambient = skyColor*vec3(.673,.734,.714)*(.847+.26*normal.y);
  vec3 direct = sunColor*(.105+.69*wrap+.41*back)*smoothstep(.17,.642,dapple);
  vec3 transmitted = sunColor*corona*back*smoothstep(.2,3.55,local.y)*.295;
  vec3 c = rgb*(ambient+direct+transmitted)*flecks*ao;
  gl_FragColor = vec4(aerial(c),1.);
}
`;

const grassSource = `${shared}
void main() {
  vec3 view = normalize(-p);
  float glow = pow(max(0.,dot(-view,sunDir)),4.);
  float angle = abs(dot(normalize(n+vec3(.0001)),sunDir));
  float sun = smoothstep(.33,.72,skyColor.g);
  float tip = smoothstep(.0,.39,local.y);
  vec3 ambient = skyColor*(.72+.22*tip);
  vec3 key = sunColor*(.12+.293*angle+.35*glow*tip)*sun;
  gl_FragColor = vec4(aerial(rgb*(ambient+key)),1.);
}
`;

const waterSource = `${shared}
void main() {
  vec2 uv = (p.xz+cameraPosition.xz) * vec2(.051,.192);
  vec4 wave = texture2D(noiseMap,uv+wind.xy*14.);
  vec4 breeze = texture2D(noiseMap,uv*.29-wind.yx*7.);
  vec3 view = normalize(-p);
  vec3 normal = normalize(vec3((wave.g-.5)*.081,1.,(breeze.g-.5)*.165+.034*(wave.r-.5)));
  vec3 r = reflect(-view,normal);
  float shore = rgb.r + (wave.b-.5)*.048;
  float rim = pow(1.-clamp(dot(view,normal),0.,1.),3.);
  float glint = pow(max(0.,dot(r,sunDir)),158.);
  vec3 reflection = mix(skyColor*vec3(.276,.365,.411),zenith(r),smoothstep(.005,.12,r.y));
  vec3 water = mix(turf*vec3(.14,.34,.335),reflection,.33+.56*rim);
  water += .84*sunColor*glint;
  if (rgb.g>.9 && rgb.b<.5) {
    vec2 uvTile = (local.xz + wave.gb*.095)*2.;
    vec2 edge = smoothstep(.93,1.,abs(fract(uvTile)*2.-1.));
    vec3 basin = vec3(.11,.547,.591)*(.79+.38*wave.b-.14*max(edge.x,edge.y));
    water = mix(basin,reflection,.23+.68*rim) + sunColor*.67*glint;
  }
  if (rgb.b>.5) {
    vec2 sheet = vec2(local.z*.302,local.y*.031+wind.x*74.);
    vec4 spray = texture2D(noiseMap,sheet);
    float mist = smoothstep(-.93,5.23,-local.y);
    if (spray.r*.472+spray.b < mist*.947) discard;
    water = mix(skyColor*vec3(.531,.793,.851),haze+sunColor*.233,spray.g+.23*mist);
  }
  vec3 beach = turf * vec3(.655,.514,.37) * (.68+.41*breeze.b+.46*(wave.r-.5));
  vec3 color = mix(water, beach, smoothstep(.844,.924,shore));
  color *= 1.-.47*smoothstep(.75,.921,shore)*(1.-smoothstep(.92,1.,shore));
  gl_FragColor = vec4(aerial(color),1.);
}
`;

function terrainSurface(scene: Scene, light: Daylight, name: string, fragmentSource: string, defines: string[] = []) {
  const mat = new ShaderMaterial(name, scene, { vertexSource, fragmentSource }, {
    defines,
    attributes: ["position", "normal", "color"],
    uniforms: [...relativeUniforms],
  });
  light.bind(mat);
  mat.setColor3("turf", light.ground);
  mat.backFaceCulling = false;
  return mat;
}

export function grassSurface(scene: Scene, light: Daylight) {
  return terrainSurface(scene, light, "grass.blade", grassSource, ["#define GRASS"]);
}

export function waterSurface(scene: Scene, light: Daylight) {
  return terrainSurface(scene, light, "verge.water", waterSource);
}

export function leafSurface(scene: Scene, light: Daylight) {
  return terrainSurface(scene, light, "verge.leaf", canopySource);
}

export function terrainMaterials(scene: Scene, light: Daylight) {
  return {
    leaf: leafSurface(scene, light),
    water: waterSurface(scene, light),
  };
}

/** One unbroken shoreline curve for water, mud, and the clusters of reeds.
 * The red channel measures fractional distance from the centre to the bank. */
export function pond(scene: Scene, materials: ReturnType<typeof terrainMaterials>) {
  const lake = new SceneryMesh(), verge = new SceneryMesh();
  const point = (angle: number, d: number): Vertex => {
    const r = d * (1 + 0.153 * Math.sin(3 * angle) + 0.081 * Math.cos(6 * angle) + 0.033 * Math.sin(11 * angle));
    return [12.55 * r * Math.cos(angle), 0.034, 7.13 * r * Math.sin(angle)];
  };
  const count = 72;
  for (let i = 0; i < count; i++) {
    const a = i * 2 * Math.PI / count, b = (i + 1) * 2 * Math.PI / count;
    lake.triangle([1, 0, 0], point(a, 1), point(b, 1), point(0, 0), 1, 0);
    if (Math.sin(5 * a) + 0.48 * Math.cos(8 * a) < 0.12) continue;
    for (let k = 0; k < 15; k++) {
      const [x,, z] = point(a + (b - a) * k / 15, 0.963 + 0.079 * Math.sin(i * 10.6 + k * 7.89));
      const h = 0.51 + 0.36 * Math.sin(k * 15.4 + a * 21);
      const leaf: Tint = [0.456, 0.419, 0.213];
      verge.triangle(leaf, [x - 0.047, 0, z], [x + 0.047, 0, z + 0.072], [x + 0.19, h, z - 0.049], 0.36, 1.51);
      verge.triangle(leaf, [x, 0, z - 0.067], [x, 0, z + 0.088], [x - 0.151, h * 0.71, z + 0.081], 0.44, 1.13);
    }
  }
  const water = lake.mesh(scene, "pond.proto", materials.water);
  const reeds = verge.mesh(scene, "reeds.proto", materials.leaf);
  water.isVisible = reeds.isVisible = false;
  reeds.addLODLevel(156, null);
  return { water, reeds };
}
