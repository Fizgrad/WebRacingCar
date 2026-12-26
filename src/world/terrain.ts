import { Scene, ShaderMaterial } from "../babylon";
import { Daylight, daylightGLSL, groundMistGLSL } from "../render/daylight";
import { riverHazeGLSL } from "../render/forest";
import { coverageGLSL, relativeGLSL, relativeUniforms, valleyMistGLSL } from "../render/relative";
import { SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";
import { leafVeins } from "./fengjie/crowns";

/** Shared by the low banks, trees and pond. Vertex colours carry the
 * canopy tint; full-size stems and soil need no separate texture assets. */
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
#ifdef GROVE
  attribute vec2 uv, uv2;
  varying vec2 branchUV;
#endif
#ifdef VERGE
  uniform vec3 horizonLimits;
  varying float trunk;
#endif
#ifdef INSTANCES
  attribute vec4 world0, world1, world2, world3;
#else
  uniform mat4 world;
#endif
${relativeGLSL}
uniform vec3 wind;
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
  #ifdef GROVE
    // The wind only moves the canopy. Distance never changes its height.
    branchUV = uv2;
    float branch = smoothstep(.24,1.,(position.y-uv.x)/uv.y);
    float gust = sin((relative.x+cameraPosition.x)*.083+wind.z*.85)
               + .54*sin((relative.z+cameraPosition.z)*.162 + wind.z*1.43);
    relative.xz += vec2(.019,.009)*uv.y*branch*gust;
  #elif defined(VERGE)
    float tier = horizonLimits.z;
    trunk = float(color.a > 4.5 && color.a < 5.5);
    if (color.a > 6.5 && tier<1.5) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    float flush = sin(model[3].x*.741 + model[3].z*1.931);
    rgb *= vec3(1.+.184*flush,1.+.056*flush,1.-.104*flush);
    float gust = sin(model[3].x*.165+wind.z*.996)+.43*sin(wind.z*1.42+model[3].z*.34);
    relative.xz += vec2(.114,.046)*gust*smoothstep(.45,4.6,position.y);
  #endif
  #ifdef GRASS
    // Bend only the tips, with a fixed root even on steep hills.
    vec3 worldPos = relative + cameraPosition;
    float gust = dot(worldPos.xz,vec2(.753,.491)) - 2900.*wind.x;
    float bend = sin(gust) + .31*sin(gust*2.23+worldPos.x);
    relative.xz += vec2(.123,.057)*bend*max(0.,position.y);
  #endif
  p = relative;
  gl_Position = projectRelative(relative);
}
`;

const shared = `
precision highp float;
${daylightGLSL}
${valleyMistGLSL}
${coverageGLSL}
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
#ifdef GROVE
  varying vec2 branchUV;
  uniform sampler2D branches;
#else
  varying float trunk;
  uniform sampler2D veins;
#endif
void main() {
  vec3 worldPos = p+cameraPosition;
  float d = length(p);
  #ifdef GROVE
    // A continuous fade hides distant silhouettes without stippling the sky.
    float opacity = 1.-smoothstep(horizonLimits.y-96.,horizonLimits.y,length(p.xz));
    if (opacity <= .001) discard;
    vec3 N = normalize(n+vec3(.0001));
    float shade = .88;
    if (branchUV.x >= 0.) {
      vec4 spray = texture2D(branches,branchUV);
      if (spray.a < .38) discard;
      opacity *= smoothstep(.38,.78,spray.a);
      N = normalize(N + vec3(spray.rg-.5,.0)*.69);
      shade = .42+.96*spray.b;
    }
    float sun = smoothstep(-.34,.96,dot(N,sunDir));
    vec3 sky = skyColor*(.69+.14*N.y);
    vec3 c = rgb*(sky+.05+sunColor*(.135+.57*sun))*shade;
    if (horizonLimits.z>.5 && branchUV.x>=0.) {
      // Backlighting is strongest in the thin outer leaves, while the
      // underside of each bough takes cool light from the shadowed valley.
      float wrap = pow(max(0.,dot(normalize(p),sunDir)),4.);
      float lit = smoothstep(.65,1.21,shade);
      float sunward = sun*.51+.49*lit;
      c *= mix(vec3(.77,.831,.947),vec3(1.12,1.06,.98),sunward);
      c += sunColor*rgb*wrap*lit*(.22+.129*horizonLimits.z);
    }
  #else
    float opacity = 1.-smoothstep(107.,151.,d);
    if (opacity<=0.) discard;
    // Broad patches of canopy colour at a distance, fine leaves nearby.
    vec2 uv = worldPos.xz*vec2(.153,.159)+worldPos.y*vec2(.093,-.122);
    vec4 wash = texture2D(noiseMap,worldPos.xz*vec2(.051,.067)+worldPos.y*vec2(.058,.031));
    vec4 fine = texture2D(noiseMap,uv*2.34+.13*wash.rg);
    vec3 N = normalize(n+vec3(.0001));
    if (dot(N,p)>0.) N=-N;
    float sun = smoothstep(-.37,.935,dot(N,sunDir));
    vec3 sky = skyColor*(.64+.12*N.y);
    // Keep the bark quiet. Only leaves pick up patches of young growth.
    float leaves = smoothstep(.0,.055,rgb.g-rgb.r);
    float young = leaves*smoothstep(.38,.76,fine.b*.23+fine.g*.34+wash.g*.43);
    float back = max(0.,dot(normalize(p),sunDir));
    float mottling = 1.+(.085+.2*leaves)*(wash.b-.5)+.112*leaves*(fine.g-.5);
    float height = smoothstep(.01,.79,local.y);
    vec3 direct = sunColor*(.184+.494*sun+.177*young);
    vec3 edge = sunColor*leaves*height*back*back*(.23+.31*young);
    vec3 c = rgb*(sky+direct+edge)*mottling*(.71+.29*height);
    if (horizonLimits.z>.5) {
      // Use the undeformed model coordinates so the surface moves with
      // each gust and stays in register while the vehicle passes.
      vec2 branch = local.xz + local.y*vec2(.43,-.61);
      vec2 crossBranch = local.xy + local.z*vec2(-.59,-.36);
      vec4 speckle = mix(texture2D(noiseMap,branch*.343),texture2D(noiseMap,crossBranch*.41),.45);
      float lit = smoothstep(.21,.85,speckle.g*.57+wash.b*.43);
      float crest = smoothstep(-.32,.61,N.y);
      float soft = .61+.24*crest+.32*lit;
      vec3 tip = vec3(1.16,1.09,.86)*(sun+.33*back);
      c *= mix(vec3(1.),mix(vec3(.79,.91,1.12),vec3(1.)+.14*tip,crest)*soft,leaves);
      if (trunk>.5) {
        float lime = 1.-smoothstep(1.14,1.205,local.y+.062*(speckle.g-.5));
        vec3 coat = vec3(.704,.695,.642)*(sky+direct)*(.71+.29*height);
        c = mix(c,coat,lime*(.64+.32*speckle.b));
      }
      if (horizonLimits.z>1.5) {
        vec4 fleck = mix(texture2D(veins,branch*.345),texture2D(veins,crossBranch*.374),.44);
        float spray = smoothstep(.26,.81,fleck.b);
        float fold = dot(fleck.rg-.5,sunDir.xz);
        float rim = 1.-abs(dot(N,normalize(p)));
        float shine = (.2+.28*rim)*lit*spray*(1.+fold);
        c += rgb*leaves*sunColor*tip*shine;
        c *= 1.+leaves*(.48*(spray-.48)+.27*fold+.17*(fleck.a-.5));
      }
    }
  #endif
  gl_FragColor = vec4(mix(c,haze,valleyMist(d,worldPos.y)),opacity);
}
`;

const grassSource = `${shared}
void main() {
  fadeOut(smoothstep(43.,74.,length(p)));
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
${riverHazeGLSL}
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
  #ifdef RIVER
    // Keep the colour of open water visible across the whole valley.
    vec3 jade = mix(vec3(.085,.322,.358),vec3(.19,.525,.561),breeze.b);
    color = mix(jade*(.43+.7*skyColor),water,.41);
    float d = length(p);
    // A narrow trail of broken reflections, elongated towards the viewer
    // at low solar elevation. Use the same ripples as the river normal.
    float facing = max(0.,dot(normalize(-view.xz),normalize(sunDir.xz)));
    float trail = pow(facing,52.) * (1.-smoothstep(.08,.62,abs(r.y-sunDir.y)));
    float fleck = smoothstep(.56,.81,wave.g*.37+breeze.b*.28+wave.r*.48);
    float glimmer = (1.-.63*climate.z)*smoothstep(.15,.52,climate.x)*trail;
    color += sunColor*glimmer*(.19+1.54*fleck)*vec3(1.,.901,.657);
    color = softHighlights(color);
    // Match the submerged survey surface before the water sheet ends.
    float fade = mix(valleyMist(d,0.),1.,smoothstep(390.,710.,d));
    gl_FragColor = vec4(mix(color,mix(haze,riverHaze(-view.y),smoothstep(215.,476.,d)),fade),1.);
  #else
    gl_FragColor = vec4(aerial(color),1.);
  #endif
}
`;

function terrainSurface(scene: Scene, light: Daylight, name: string, fragmentSource: string, defines: string[] = []) {
  const grove = defines.includes("#define GROVE");
  const blend = grove || defines.includes("#define VERGE");
  const mat = new ShaderMaterial(name, scene, { vertexSource, fragmentSource }, {
    defines, needAlphaBlending: blend,
    attributes: grove ? ["position", "normal", "color", "uv", "uv2"] : ["position", "normal", "color"],
    uniforms: [...relativeUniforms],
  });
  mat.forceDepthWrite = blend;
  light.bind(mat);
  mat.setColor3("turf", light.ground);
  mat.backFaceCulling = false;
  return mat;
}

export function grassSurface(scene: Scene, light: Daylight) {
  return terrainSurface(scene, light, "grass.blade", grassSource, ["#define GRASS"]);
}

export function waterSurface(scene: Scene, light: Daylight, river = false) {
  return terrainSurface(scene, light, "verge.water", waterSource, river ? ["#define RIVER"] : []);
}

export function leafSurface(scene: Scene, light: Daylight, grove = false) {
  const material = terrainSurface(scene, light, grove ? "fengjie.leaves" : "verge.leaf", canopySource,
    grove ? ["#define GROVE"] : ["#define VERGE"]);
  if (!grove) material.setTexture("veins",leafVeins(scene));
  return material;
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
