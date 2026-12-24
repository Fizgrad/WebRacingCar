import { coverGLSL, roadSurfaceGLSL } from "./roadSurface";
import { roadPaintGLSL } from "./roadPaint";
import { elevationGLSL } from "../world/elevation";
import { Scene, ShaderMaterial } from "../babylon";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "./relative";
import { cloudGLSL, Daylight, daylightGLSL, moonGLSL, groundMistGLSL } from "./daylight";

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2;
#ifndef MEADOW
  attribute vec2 uv3, uv4, uv5;
  varying vec4 detail;
  varying vec2 section;
  varying vec2 control;
#endif
#ifdef MEADOW
  attribute vec3 normal;
  attribute float canopy;
  varying vec3 terrainNormal;
  ${elevationGLSL}
  uniform float rolling, mapped;
#endif
${relativeGLSL}
${coverGLSL}
varying float overhead;
uniform mat4 world;
varying vec3 toSurface;
varying vec2 road;
varying vec2 pavement;
void main() {
  road = uv;
  #ifndef MEADOW
    section = uv2;
    control = uv3;
    detail = vec4(uv4,uv5);
  #endif
  toSurface = relativePoint(world, position);
  // Fine grain and county paving repeat an integer number of times per
  // kilometre. Remove only whole periods before interpolation, never wrap
  // per vertex: a triangle can straddle the kilometre boundary.
  pavement = toSurface.xz + (mod(cameraPosition.xz + 500.,1000.) - 500.);
  #ifdef MEADOW
    terrainNormal = normal;
    if (mapped > .5) {
      float range = max(abs(toSurface.x),abs(toSurface.z));
      toSurface.y += road.y * smoothstep(uv2.x,uv2.y,range);
      road.y = canopy;
      // Settle only the fully misted rim below the horizon. A high ridge
      // should not end in a rectangular slab of fog against the sky.
      toSurface.y = mix(toSurface.y,min(toSurface.y,-18.),smoothstep(513.,690.,length(toSurface.xz)));
    }
    toSurface.y += rolling * elevation((world * vec4(position,1.)).xz);
  #else
    if (section.x != 0.) {
      toSurface.y = mix(toSurface.y,min(toSurface.y,-32.),smoothstep(441.,541.,length(toSurface.xz)));
    }
  #endif
  overhead = coverAt(toSurface+cameraPosition);
  gl_Position = projectRelative(toSurface);
}
`;

const shared = `
precision highp float;
${daylightGLSL}
${valleyMistGLSL}
${moonGLSL}
uniform vec3 cameraPosition;
${cloudGLSL}
${groundMistGLSL}
uniform vec3 turf, asphalt, lineColor;
uniform float county;
uniform vec4 carPose;
varying float overhead;
uniform vec4 vFogInfos;
varying vec3 toSurface;
varying vec2 pavement;

// The same broad dapple crosses the gravel and the asphalt. Sample in
// metres, so the material stays put when the ground snaps to a new tile.
float sunlight(vec2 p) {
  float shade = texture2D(noiseMap, p * .00128 + wind.xy + vec2(.18,.6)).b;
  return smoothstep(.343,.648,shade);
}
vec3 field(vec2 p, float paved) {
  if (paved > .5) {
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
  surface *= mix(vec3(1.),vec3(.465,.524,.64),overhead*(.48+.52*climate.x));
  float dusk = max(overhead*.82,max(.45*climate.z,1. - smoothstep(.25,.748,climate.x)));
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

const hillsideGLSL = `
// Soft grass on benches, weathered rock on steep cuts. The stone is
// sampled with altitude so even a steep face never stretches grass uphill.
vec3 hillside(vec3 world, vec3 n, float dist) {
  vec2 p = world.xz;
  vec4 canopy = texture2D(noiseMap, p * .0011);
  vec4 brush = texture2D(noiseMap, p * .0043 + canopy.gb * .036);
  vec4 moss = texture2D(noiseMap, p*.023 + .044*brush.bg);
  float slope = 1. - n.y;
  float groves = smoothstep(.207,.792,.44*canopy.b+.32*brush.g+.24*moss.b+.06*n.x-.38*slope);
  vec3 green = mix(vec3(.132,.287,.212),vec3(.388,.476,.261),groves);
  // Project along both horizontal axes. A cut facing the same direction
  // as a single projection would otherwise turn into a long blurry smear.
  float cut = smoothstep(.189,.495,slope+.27*(brush.g-.5)+.18*(canopy.b-.5));
  float strata = world.y + dot(p,vec2(.079,-.123));
  vec3 uvw = vec3(p*.017, strata*.028) + .023*brush.gbr;
  vec4 stone = mix(texture2D(noiseMap,uvw.xz),texture2D(noiseMap,uvw.yz),
    abs(n.x)/max(.01,abs(n.x)+abs(n.z)));
  float layer = smoothstep(.38,.81,fract(strata*.259 + .35*brush.b + .17*stone.b));
  vec3 rock = mix(vec3(.236,.259,.246),vec3(.526,.459,.374),.8*stone.g+.2*layer);
  vec3 base = mix(green,rock,cut);
  base *= 1. + (moss.g-.5)*.26 * (1.-smoothstep(180.,650.,dist));
  if (dist < 320.) {
    float detail = 1. - smoothstep(48.,320.,dist);
    vec2 uv = mat2(.87,.49,-.49,.87) * p;
    vec4 blades = texture2D(noiseMap, uv*.093 + .075*moss.br);
    float grain = (moss.g-.5)*.18 + (blades.b-.5)*.29 + (blades.r-.5)*.17;
    base *= 1. + detail * mix(grain,(stone.b-.5)*.26,cut);
    if (dist < 91.) {
      vec3 tufts = field(p,0.);
      base = mix(base,tufts, .37*(1.-smoothstep(11.,91.,dist))*(1.-cut));
    }
  }
  float sun = max(dot(n,sunDir),0.);
  vec3 ambient = vec3(.27,.285,.33)+.49*skyColor;
  vec3 direct = sunColor * (.24+.22*sunlight(p)) * (.31+.92*sun);
  return base * (ambient*(.63+.37*n.y)+direct);
}
`;

const groundSource = `${shared}
${hillsideGLSL}
varying vec2 road;
varying vec3 terrainNormal;
uniform float mapped;
void main() {
  vec2 p = toSurface.xz + cameraPosition.xz;
  float dist = length(toSurface);
  if (mapped < .5) {
    gl_FragColor = vec4(aerial(lowBeams(field(p,county)), dist), 1.);
    return;
  }
  vec3 n = normalize(terrainNormal);
  float paving = smoothstep(.1,.94,road.x) * smoothstep(.78,.97,n.y) * (1.-smoothstep(185.,540.,dist));
  vec3 surface = vec3(0.);
  if (paving < 1.) surface = hillside(toSurface+cameraPosition,n,dist);
  if (paving > .0) surface = mix(surface,field(p,1.),paving);
  float shade = road.y * (1.-smoothstep(61.,102.,dist)) * (.44+.56*climate.x);
  surface *= 1. - vec3(.51,.44,.356)*shade*(1.-.31*climate.z);
  float fog = valleyMist(dist,toSurface.y+cameraPosition.y);
  gl_FragColor = vec4(mix(lowBeams(surface),haze,fog),1.);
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
      ${elevationGLSL}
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
        vec3 surface = mix(field(p,county),dirt,edge);
        gl_FragColor = vec4(aerial(surface,length(toSurface)),1.);
      }`,
  }, { attributes: ["position", "color"], uniforms: [...relativeUniforms] });
  mat.backFaceCulling = false;
  light.bind(mat);
  mat.setColor3("turf", light.ground);
  return mat;
}

const roadSource = `
#ifdef ROAD_DERIVATIVES
#extension GL_OES_standard_derivatives : enable
#endif
${shared}
${hillsideGLSL}
${roadPaintGLSL}
${roadSurfaceGLSL}
uniform float halfWidth;
varying vec2 road;
varying vec2 section;
void main() {
  vec3 view = normalize(-toSurface);
  float dist = length(toSurface);
  // Across a lane a pixel may cover 2 cm, yet along a foreshortened
  // stripe it can span 40 cm. Measure before wrapping the road UVs.
  #ifdef ROAD_DERIVATIVES
    vec2 footprint = clamp(.63*fwidth(road),vec2(.003),vec2(.231,.98));
  #else
    vec2 footprint = vec2(clamp(.00083*dist,.003,.15),clamp(.00034*dist*dist,.003,.92));
  #endif
  // Keep the far bank's streets after the lane lines become subpixel.
  vec3 distant = vec3(.285,.306,.341)*(.51+.61*skyColor);
  float fog = valleyMist(dist,toSurface.y+cameraPosition.y);
  // A fully fogged road over a darker distant ridge would still read
  // as a dashed line suspended in the air.
  if (section.x != 0. && dist > 544.) discard;
  if (section.x != 0. && dist > 225.) {
    gl_FragColor = vec4(mix(distant,haze,fog),1.);
    return;
  }
  float x = abs(road.x);
  // Street geometry supplies width, turns and clear approach distances.
  float halfRoad = abs(section.x) > 0. ? abs(section.x) : halfWidth;
  float paved = section.x < 0. ? 0. : county;
  float marks = max(0.,floor(section.y+.5));
  float first = mod(marks,32.), last = mod(floor(marks/64.),32.);
  float lengthClear = control.x + control.y;
  float openRoad = min(control.x, control.y);
  // A short connector (e.g. at Mingliang Street) has room for one
  // shared crossing with opposing stop/yield lines, not two back to back.
  bool sharedWalk = lengthClear < 19. && first >= 8. && first < 24. && last >= 8. && last < 24.;
  // An unpainted end does not claim half of a short street. Otherwise
  // the midpoint can chop off a turn arrow assigned to its opposite end.
  bool atStart = sharedWalk ? road.x > 0. : (last < .5 || (first > .5 && control.x < control.y));
  float gap = (atStart ? control.x : control.y) + (sharedWalk ? 2.17 - .5*lengthClear : 0.);
  float code = atStart ? first : last;
  float paintMask = section.x != 0. ? smoothstep(-.86,.48,openRoad) : 1.;
  float edge = x - halfRoad;
  vec2 p = toSurface.xz + cameraPosition.xz;
  // Grain is world-locked. Wheel tracks, tar repairs and the paving join
  // instead follow the arclength of the road, even around a hairpin.
  vec4 fine = texture2D(noiseMap, pavement * .327);
  vec4 slab = texture2D(noiseMap, p * .0123);
  vec4 dust = texture2D(noiseMap, pavement * .79);
  vec4 seams = texture2D(noiseMap, pavement * .034 + .012 * slab.gb);
  float grit = fine.r-.5 + .72 * (dust.r-.5);
  // All arms and the flat apron overlap at the junction. Share the same
  // world-space aggregate, cracks, wet patches and sky reflection there.
  // Only the direction-dependent tracks and markings should disappear.
  vec4 grooves = mix(seams,texture2D(noiseMap, road * vec2(.257, .004)),paintMask);
  vec4 grain = mix(fine,texture2D(noiseMap, road * vec2(.618,.029)),paintMask);
  float track = abs(abs(x - halfRoad * .49) - .84 + .133 * (slab.b-.5));
  float worn = (1.-smoothstep(.073,.564,track)) * (.715+.447*grooves.g) * paintMask;
  float stripe = (grain.g-.5) * .71 + .63*(grooves.b-.5);
  float closeUp = 1.-smoothstep(6.,36.,dist);
  float joint = (1.-smoothstep(.012,.053,abs(x-.297+.053*(seams.g-.5))))*closeUp*paintMask;
  float scuff = (fine.g-.5)*.039 + grit*.123 + (slab.b-.5)*.086 + stripe*.101;
  vec3 tar = mix(asphalt, vec3(asphalt.g), .78) * vec3(.575,.678,.739);
  tar += scuff - .029*worn - .062*joint;
  float cut = abs(seams.g-.5 + (fine.b-.5)*.128);
  float crack = (1.-smoothstep(.003,.023,cut)) * smoothstep(.451,.744,slab.g);
  tar *= 1. - .61 * crack * closeUp;
  float puddles = smoothstep(.534,.673,.49*slab.b+.27*seams.b+.11*fine.b+.13*grooves.b+.034*worn);
  float wet = clamp(.094 + .21*worn + .17*stripe + puddles*.64 + climate.z*(.585+.28*puddles),0.,1.);
  float graze = pow(max(0.,1.-view.y),3.6-.91*climate.z);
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
  float skyline = smoothstep(.033,.164,reflected.y+.056*(slab.g-.5));
  // The skyline attenuates grazing rays and only the wettest patches
  // reflect detailed clouds. Keep the base sky gradient throughout.
  float reflection = graze * (.202 + .315*wet + .077*worn);
  float detailWeight = smoothstep(.024,.073,reflection*skyline);
  if (detailWeight > 0.) {
    float cloud = smoothstep(.464,.63,cloudBank(cloudUV(reflected)));
    skyLight = mix(skyLight,haze+.105*sunColor,.76*cloud*detailWeight);
    skyLight += vec3(.73,.681,.582) * moonReflection(reflected) * (1.-.63*cloud)*detailWeight;
  }
  skyLight = mix(haze*vec3(.41,.475,.56),skyLight,skyline);
  tar += skyLight * reflection;
  tar += sunColor * (sheen + sparkle) * (.338+.454*dapple) * (1.+.61*grit);
  float afterglow = (1.-daylightStrength()) * smoothstep(.072,.169,sunDir.y);
  tar += sunColor * (.111*graze + .32*sheen) * afterglow;
  tar = roadWear(softHighlights(tar),road,halfRoad,slab,fine,dist,paintMask);

  // Broken paint with soft subpixel edges in the distance. Dash lengths are
  // in metres, independent of the spline density and chunk boundaries.
  float aa = footprint.x, alongAA = footprint.y;
  float solid = code > .5 ? 1.-smoothstep(18.,20.,gap) : 0.;
  float startInk = code < 8. ? 0. : (code >= 24. ? 1.4 : 4.83);
  float lanes = code > .5 ? smoothstep(startInk-alongAA,startInk+alongAA,gap) : 1.;
  float centre = (1.-smoothstep(.073-aa, .073+aa, x)) *
    max(solid,1. - smoothstep(1.58 - alongAA, 1.58 + alongAA, abs(mod(road.y, 9.) - 4.5)));
  float border = 1. - smoothstep(.084-aa, .084+aa, abs(edge + .22));
  // Keep the threshold between the 13 m and 14 m classes. Perspective
  // interpolation can round a constant width slightly downwards.
  if (halfRoad > 6.75) {
    centre = 1. - smoothstep(.071-aa,.071+aa,abs(x-.135));
    float divider = (1.-smoothstep(.079-aa,.079+aa,abs(x-halfRoad*.5))) *
        max(solid,1.-smoothstep(2.-alongAA,2.+alongAA,abs(mod(road.y,10.)-5.)));
    border = max(border,divider);
  }
  float flakes = smoothstep(.651,.799,.63*fine.a+.37*slab.g)*closeUp;
  float flecks = .78 + .46*grit + .27*(fine.g-.5) - .39*smoothstep(.52,.893,fine.a) - .41*flakes;
  vec3 paint = mix(vec3(.955,.731,.322), mix(vec3(.854,.854,.821),lineColor,.35), .064 + .92 * border);
  paint *= mix(vec3(.841,.91,.98),vec3(1.04,.99,.947),dapple);
  tar = mix(tar, paint, max(centre, border) * lanes * paintMask * clamp(flecks+.074*dapple,0.,1.) * (1.-smoothstep(72.,181.,dist)));

  vec3 unmarked = tar * vec3(1.02,1.,.94) * (.79+.21*smoothstep(.29,.65,slab.b));
  if (paved > .5) {
    // Disturb the edges of old utility cuts without moving the lane paint.
    float stripe = smoothstep(.54,.7,abs(edge+.42));
    float shade = .72+.21*smoothstep(.29,.65,slab.b)+.07*stripe;
    tar *= vec3(1.02,1.,.94) * shade;
    if (detail.x < 4.5) {
      float block = floor(road.y/47.);
      float seed = fract(sin(block*3.53+halfRoad)*472.31);
      float side = seed < .5 ? -1. : 1.;
      float cutEdge = max(abs(road.x-side*(1.21+seed))-.48,
                          abs(mod(road.y,47.)-16.-seed*8.)-1.29-2.1*seed);
      cutEdge += (fine.g-.5)*.096;
      float seal = (1.-smoothstep(.016,.052,abs(cutEdge)))*closeUp;
      float repair = (1.-smoothstep(-.037,.043,cutEdge))*smoothstep(.23,.31,seed);
      tar *= 1.-.34*seal-.213*repair;
    }
    float grate = (1.-smoothstep(.105,.14,abs(edge+.04))) *
      (1.-smoothstep(.29,.335,abs(mod(road.y,13.)-6.5)));
    tar *= 1.-grate*(.34+.24*sin(road.y*90.));
  }
  if (code > .5 && gap < 15. && dist < 124.) {
    float side = atStart ? road.x : -road.x;
    bool fork = mod(floor(marks/(atStart ? 32. : 2048.)),2.) > .5;
    float mask = junctionPaint(code,gap,side,halfRoad,footprint,fork);
    vec3 chalk = vec3(.95,.94,.88)*(.43+.53*skyColor+.13*dapple);
    tar = mix(tar,chalk,mask*clamp(flecks+.19,.54,1.)*(1.-smoothstep(65.,124.,dist)));
  }
  if (edge > -.13) {
    vec3 dirt = paved > .5 ? mix(tar, vec3(.34,.32,.28), .47) :
      mix(turf * vec3(.74,.565,.56), tar, .26) + grit*.269 + (fine.g-.5)*.14;
    float jagged = edge + (fine.g-.5)*.183 + (slab.g-.5)*.116 + (seams.b-.5)*.197;
    tar = mix(tar, dirt, smoothstep(.0,.26,jagged));
    vec3 verge = section.x < 0. ? hillside(toSurface+cameraPosition,vec3(0.,1.,0.),dist) : field(p,paved);
    tar = mix(tar, verge, smoothstep(.25,.86,jagged + .15*(slab.b-.5)));
  }
  tar = mix(unmarked,tar,paintMask);
  if (detail.x > 4.5) tar = deckFinish(tar,-edge,dist,alongAA,fine.g);
  if (section.y < -.5) {
    float guide = strip(road.x,.091,aa)*strip(road.y,.81,alongAA);
    tar = mix(tar,paint,guide*clamp(flecks,.56,1.)*(1.-smoothstep(62.,124.,dist)));
  }
  if (section.x == 0.) gl_FragColor = vec4(aerial(lowBeams(tar),dist),1.);
  else {
    tar = mix(tar,distant,smoothstep(136.,225.,dist));
    gl_FragColor = vec4(mix(lowBeams(tar),haze,fog),1.);
  }
}
`;

export function createLandscape(scene: Scene, light: Daylight) {
  const pose = [0, 0, 0, 0];
  const covers = Array<number>(24).fill(0);
  function bindCovers(mat: ShaderMaterial) {
    mat.setArray4("covers", covers);
  }
  function surface(name: string, fragmentSource: string): ShaderMaterial {
    const mat = new ShaderMaterial(name, scene, { vertexSource, fragmentSource }, {
      defines: fragmentSource === groundSource ? ["#define MEADOW"] :
        scene.getEngine().getCaps().standardDerivatives ? ["#define ROAD_DERIVATIVES"] : [],
      attributes: fragmentSource === groundSource ? ["position", "normal", "uv", "uv2", "canopy"] : ["position", "uv", "uv2", "uv3", "uv4", "uv5"],
      uniforms: [...relativeUniforms],
    });
    light.bind(mat);
    mat.setArray4("carPose", pose);
    bindCovers(mat);
    mat.setColor3("turf", light.ground);
    mat.setColor3("asphalt", light.road);
    mat.setColor3("lineColor", light.roadEdge);
    return mat;
  }
  const ground = surface("landscape.meadow", groundSource);
  ground.zOffset = 4;
  ground.setFloat("rolling", 0);
  ground.setFloat("mapped", 0);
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
  function cover(index: number, x: number, y: number, z: number, yaw: number,
    halfLength: number, halfWidth: number, fade: number) {
    covers.splice(index*8, 8, x,y,z,fade,Math.sin(yaw),Math.cos(yaw),halfLength,halfWidth);
  }
  return { ground, road, aim, setCounty, cover, bindCovers };
}
