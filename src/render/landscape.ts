import { elevationGLSL } from "../world/elevation";
import { Scene, ShaderMaterial } from "../babylon";
import { relativeGLSL, relativeUniforms } from "./relative";
import { cloudGLSL, Daylight, daylightGLSL, moonGLSL, groundMistGLSL } from "./daylight";

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
#ifdef MEADOW
  ${elevationGLSL}
  uniform float rolling;
#endif
${relativeGLSL}
uniform mat4 world;
varying vec3 toSurface;
varying vec2 road;
varying vec2 pavement;
void main() {
  road = uv;
  toSurface = relativePoint(world, position);
  // Fine grain and county paving repeat an integer number of times per
  // kilometre. Remove only whole periods before interpolation, never wrap
  // per vertex: a triangle can straddle the kilometre boundary.
  pavement = toSurface.xz + (mod(cameraPosition.xz + 500.,1000.) - 500.);
  #ifdef MEADOW
    toSurface.y += rolling * elevation((world * vec4(position,1.)).xz);
  #endif
  gl_Position = projectRelative(toSurface);
}
`;

const shared = `
precision highp float;
${daylightGLSL}
${moonGLSL}
uniform vec3 cameraPosition;
${cloudGLSL}
${groundMistGLSL}
uniform vec3 turf, asphalt, lineColor;
uniform float county;
uniform vec4 carPose;
uniform vec4 vFogInfos;
varying vec3 toSurface;
varying vec2 pavement;

// The same broad dapple crosses the gravel and the asphalt. Sample in
// metres, so the material stays put when the ground snaps to a new tile.
float sunlight(vec2 p) {
  float shade = texture2D(noiseMap, p * .00128 + wind.xy + vec2(.18,.6)).b;
  return smoothstep(.343,.648,shade);
}
vec3 field(vec2 p) {
  if (county > .5) {
    vec4 wear = texture2D(noiseMap,pavement*.134);
    vec4 damp = texture2D(noiseMap,pavement*.017);
    vec2 uv = pavement*vec2(.41,.32)+.009*wear.gb;
    vec2 seam = abs(fract(uv)-.5);
    float edge = 1.-smoothstep(.002,.014,min(seam.x,seam.y));
    float moss = smoothstep(.59,.755,damp.b+.14*(wear.g-.5));
    float grime = .4*wear.r+.3*wear.g+.38*damp.b;
    vec3 surface = mix(vec3(.305,.303,.277),vec3(.215,.231,.142),moss);
    surface *= .54+.79*grime-.23*edge;
    return surface*(.34+.63*skyColor+.31*sunColor*sunlight(p));
  }
  vec2 uv = mat2(.87,.49,-.49,.87) * p;
  vec4 patches = texture2D(noiseMap, uv * .0023);
  vec4 tufts = texture2D(noiseMap, p * .021 + .013 * patches.a);
  vec4 detail = texture2D(noiseMap, uv * .162);
  vec3 green = turf * vec3(.133,.304,.251);
  vec3 straw = turf * vec3(.929,.856,.482);
  float density = .45 * patches.b + .32 * tufts.b + .23 * detail.g;
  vec3 grass = mix(green, straw, smoothstep(.27,.837,density));
  // Bent seed-heads above the darker roots. The same wind direction is
  // used by the geometry at the verge and the field beyond it.
  vec4 stems = texture2D(noiseMap,uv*vec2(.103,.665)+.047*tufts.bg);
  float thatch = smoothstep(.356,.702,stems.g+.12*(stems.r-.5));
  float direct = sunlight(p);
  float windrow = .5+.5*sin(uv.x*.779+patches.g*6.49+tufts.g*.517);
  grass *= .706+.514*thatch+.108*windrow;
  grass += straw*.169*smoothstep(.613,.728,patches.g)*direct;
  grass *= .88 + .24*tufts.a + .24*(detail.g-.5) + .33*(detail.r-.5);
  float glints = smoothstep(.3,.81,tufts.g) * smoothstep(.62,.96,detail.r);
  grass += sunColor * (.13*glints + .063*(tufts.g-.5));
  return grass * mix(vec3(.611,.748,.921),vec3(1.106,1.014,.943),direct);
}
vec3 aerial(vec3 color, float dist) {
  float fog = smoothstep(6., vFogInfos.z, dist);
  float mist = groundMist(toSurface + cameraPosition,dist);
  vec3 light = mix(color,haze+.054*sunColor,mist);
  return mix(light, haze, clamp(fog + .24 * smoothstep(3., .28 * vFogInfos.z, dist), 0., 1.));
}
// Project the low beams onto the same asphalt and verge as the daylight.
// The soft far cutoff and weak spill keep the centre line legible at dusk.
vec3 lowBeams(vec3 surface) {
  float dusk = 1. - smoothstep(.39,.708,skyColor.g);
  if (dusk < .005) return surface;
  vec2 offset = toSurface.xz + (cameraPosition.xz - carPose.xy);
  float z = dot(offset,carPose.zw) - 2.;
  if (z < 0. || z > 43.) return surface;
  float x = abs(dot(offset,vec2(carPose.w,-carPose.z)));
  float u = abs(x-.689-.039*z) / (1.34+.139*z);
  float wash = smoothstep(.17,3.4,z)*(1.-smoothstep(6.,42.,z));
  float reach = wash*(1.-smoothstep(.18,1.22,u));
  float core = exp(-2.14*u*u) * wash;
  return surface + (vec3(.082,.085,.089)+surface*.47) * dusk*(.78*reach+.69*core);
}
`;

const groundSource = `${shared}
void main() {
  vec2 p = toSurface.xz + cameraPosition.xz;
  float dist = length(toSurface);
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
      ${relativeGLSL}
      uniform mat4 world;
      varying vec3 toSurface, soil;
      varying vec2 pavement;
      void main() {
        soil = color.rgb;
        toSurface = relativePoint(world,position);
        pavement = toSurface.xz + (mod(cameraPosition.xz + 500.,1000.) - 500.);
        gl_Position = projectRelative(toSurface);
      }`,
    fragmentSource: `${shared}
      varying vec3 soil;
      void main() {
        vec3 worldPos = toSurface + cameraPosition;
        vec2 p = worldPos.xz;
        vec4 grit = texture2D(noiseMap,p*.24);
        vec4 silt = texture2D(noiseMap,p*.137);
        float h = worldPos.y - elevation(worldPos.xz);
        float d = h + .158*(silt.b-.5) + .053*(grit.r-.5);
        float edge = smoothstep(.017,.135,d) * smoothstep(.0,.025,h);
        vec3 dirt = soil * (.46+.37*grit.r+.46*silt.g) * (.39+.69*skyColor);
        vec3 surface = mix(field(p),dirt,edge);
        gl_FragColor = vec4(aerial(surface,length(toSurface)),1.);
      }`,
  }, { attributes: ["position", "color"], uniforms: [...relativeUniforms] });
  mat.backFaceCulling = false;
  light.bind(mat);
  mat.setColor3("turf", light.ground);
  return mat;
}

const roadSource = `${shared}
uniform float halfWidth;
varying vec2 road;
void main() {
  vec3 view = normalize(-toSurface);
  float dist = length(toSurface);
  float x = abs(road.x);
  float edge = x - halfWidth;
  vec2 p = toSurface.xz + cameraPosition.xz;
  // Grain is world-locked. Wheel tracks, tar repairs and the paving join
  // instead follow the arclength of the road, even around a hairpin.
  vec4 fine = texture2D(noiseMap, pavement * .327);
  vec4 slab = texture2D(noiseMap, p * .0123);
  vec4 dust = texture2D(noiseMap, pavement * .79);
  vec4 seams = texture2D(noiseMap, pavement * .034 + .012 * slab.gb);
  float grit = fine.r-.5 + .72 * (dust.r-.5);
  vec4 grooves = texture2D(noiseMap, road * vec2(.257, .004));
  vec4 grain = texture2D(noiseMap, road * vec2(.618,.029));
  float track = abs(abs(x - halfWidth * .49) - .84 + .133 * (slab.b-.5));
  float worn = (1.-smoothstep(.073,.564,track)) * (.715+.447*grooves.g);
  float stripe = (grain.g-.5) * .71 + .63*(grooves.b-.5);
  float closeUp = 1.-smoothstep(6.,36.,dist);
  float joint = (1.-smoothstep(.012,.053,abs(x-.297+.053*(seams.g-.5))))*closeUp;
  float scuff = (fine.g-.5)*.039 + grit*.123 + (slab.b-.5)*.086 + stripe*.101;
  vec3 tar = mix(asphalt, vec3(asphalt.g), .78) * vec3(.575,.678,.739);
  tar += scuff - .029*worn - .062*joint;
  float cut = abs(seams.g-.5 + (fine.b-.5)*.128);
  float crack = (1.-smoothstep(.003,.023,cut)) * smoothstep(.451,.744,slab.g);
  tar *= 1. - .61 * crack * closeUp;
  float puddles = smoothstep(.534,.673,.49*slab.b+.27*seams.b+.11*fine.b+.13*grooves.b+.034*worn);
  float wet = clamp(.14 + .23*worn + .19*stripe + puddles*.79,0.,1.);
  float graze = pow(1.-view.y,3.6);
  // Low-frequency ripples and the exposed aggregate disturb a broad sky
  // reflection. The wettest patches settle flat and pick up a tighter glint.
  vec2 slope = (fine.gb-.5)*.096+(dust.rg-.5)*.061;
  slope += (slab.gb-.5)*.023;
  vec3 n = normalize(vec3(slope.x*(1.-.81*wet),1.,slope.y*(1.-.81*wet)));
  vec3 reflected = reflect(-view, n);
  float facing = max(0., dot(reflected,sunDir));
  float dapple = sunlight(p);
  float sheen = pow(facing, 23.)*(.192+.322*wet+.129*worn);
  float sparkle = pow(facing, 193.)*(.16+.68*wet);
  tar *= mix(vec3(.72,.794,.892),vec3(1.077,1.,.947),dapple) * (1.-.28*wet);
  vec3 skyLight = zenith(reflected);
  float cloud = smoothstep(.464,.63,cloudBank(cloudUV(reflected)));
  skyLight = mix(skyLight,haze+.105*sunColor,.76*cloud);
  skyLight += vec3(.73,.681,.582) * moonReflection(reflected) * (1.-.63*cloud);
  float skyline = smoothstep(.033,.164,reflected.y+.056*(slab.g-.5));
  skyLight = mix(haze*vec3(.41,.475,.56),skyLight,skyline);
  tar += skyLight * graze * (.202 + .315*wet + .077*worn);
  tar += sunColor * (sheen + sparkle) * (.338+.454*dapple) * (1.+.61*grit);
  float afterglow = (1.-daylightStrength()) * smoothstep(.072,.169,sunDir.y);
  tar += sunColor * (.111*graze + .32*sheen) * afterglow;
  tar = softHighlights(tar);

  // Broken paint with soft subpixel edges in the distance. Dash lengths are
  // in metres, independent of the spline density and chunk boundaries.
  float aa = clamp(.00083 * dist, .003, .15);
  float centre = (1.-smoothstep(.073-aa, .073+aa, x)) *
    (1. - smoothstep(1.58 - aa, 1.58 + aa, abs(mod(road.y, 9.) - 4.5)));
  float border = 1. - smoothstep(.084-aa, .084+aa, abs(edge + .22));
  float flecks = .74 + .46*grit + .27*(fine.g-.5) - .47*smoothstep(.52,.893,fine.a);
  vec3 paint = mix(vec3(.955,.731,.322), mix(vec3(.854,.854,.821),lineColor,.35), .064 + .92 * border);
  paint *= mix(vec3(.841,.91,.98),vec3(1.04,.99,.947),dapple);
  tar = mix(tar, paint, max(centre, border) * clamp(flecks+.074*dapple,0.,1.) * (1.-smoothstep(72.,181.,dist)));

  if (county > .5) {
    // Patched utility cuts and a worn crossing every few short blocks.
    float block = mod(road.y + 41., 96.);
    float crossing = (1.-smoothstep(1.72-aa,1.72+aa,abs(block-72.))) *
        (1.-smoothstep(.22-aa,.22+aa,abs(mod(road.x,.84)-.42))) *
        (1.-smoothstep(-.5,-.4,edge));
    float stripe = smoothstep(.54,.7,abs(edge+.42));
    float shade = .72+.21*smoothstep(.29,.65,slab.b)+.07*stripe;
    tar *= vec3(1.02,1.,.94) * shade;
    tar = mix(tar,vec3(.84,.80,.68)*(.5+.6*skyColor),crossing*clamp(flecks,0.,.85));
    float repair = (1.-smoothstep(.47,.51,abs(road.x+1.3))) *
      (1.-smoothstep(2.65,2.69,abs(mod(road.y,37.)-15.)));
    tar *= 1.-.18*repair;
    float grate = (1.-smoothstep(.105,.14,abs(edge+.04))) *
      (1.-smoothstep(.29,.335,abs(mod(road.y,13.)-6.5)));
    tar *= 1.-grate*(.34+.24*sin(road.y*90.));
  }
  if (edge > -.13) {
    vec3 dirt = county > .5 ? mix(tar, vec3(.34,.32,.28), .47) :
      mix(turf * vec3(.74,.565,.56), tar, .26) + grit*.269 + (fine.g-.5)*.14;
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
      defines: fragmentSource === groundSource ? ["#define MEADOW"] : [],
      attributes: ["position", "uv"],
      uniforms: [...relativeUniforms],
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
  ground.setFloat("rolling", 0);
  const road = surface("landscape.asphalt", roadSource);
  road.backFaceCulling = false;
  road.zOffset = -1;
  function aim(x: number, z: number, yaw: number) {
    pose[0] = x;
    pose[1] = z;
    pose[2] = Math.sin(yaw);
    pose[3] = Math.cos(yaw);
  }
  function setCounty(enabled: boolean) {
    for (const mat of [ground, road]) mat.setFloat("county", enabled ? 1 : 0);
  }
  setCounty(false);
  return { ground, road, aim, setCounty };
}
