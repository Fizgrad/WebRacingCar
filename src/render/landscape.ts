import { terrainGridGLSL } from "./terrainGrid";
import { groundCover, coverDetailGLSL } from "./groundCover";
import { crushedStone } from "./aggregate";
import { asphaltGLSL } from "./asphalt";
import { streetReflectionGLSL } from "./wetStreet";
import { coverGLSL, roadSurfaceGLSL } from "./roadSurface";
import { lampGLSL, pavementLights } from "./lamps";
import { streetShade, streetShadeGLSL } from "./streetShade";
import { roadPaintGLSL } from "./roadPaint";
import { forestCover, forestGLSL } from "./forest";
import { elevationGLSL } from "../world/elevation";
import { Scene, ShaderMaterial } from "../babylon";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "./relative";
import { cloudGLSL, Daylight, daylightGLSL, moonGLSL, groundMistGLSL } from "./daylight";

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2, uv3;
#ifndef MEADOW
  attribute vec2 uv4, uv5;
  varying vec4 detail;
  varying vec3 streetClip;
  varying vec2 section;
  varying vec2 control;
#endif
#ifdef MEADOW
  attribute vec3 normal;
  ${terrainGridGLSL}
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
      float morph = fitTerrain(world[3].xyz+position,uv2,uv3,road.y,toSurface,terrainNormal);
      road.x = mix(road.x,parentSurface.z,morph);
      road.y = canopy;
    }
    toSurface.y += rolling * elevation((world * vec4(position,1.)).xz);
  #else
    // Sink only roads on soil. Lowering a bridge road would expose its
    // pale concrete supporting slab long before the rails leave view.
    if (section.x != 0. && detail.x < 4.5) {
      toSurface.y = mix(toSurface.y,min(toSurface.y,-32.),smoothstep(441.,541.,length(toSurface.xz)));
    }
  #endif
  overhead = coverAt(toSurface+cameraPosition);
  gl_Position = projectRelative(toSurface);
  #ifndef MEADOW
    streetClip = gl_Position.xyw;
  #endif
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
${streetShadeGLSL}
varying float overhead;
uniform vec4 vFogInfos;
varying vec3 toSurface;
varying vec2 pavement;
${coverDetailGLSL}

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
  return undergrowth(grass,pavement,length(toSurface)) * mix(vec3(.611,.748,.921),vec3(1.106,1.014,.943),direct);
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
  surface *= 1.-vec3(.36,.31,.21)*streetShadow(toSurface.xz+cameraPosition.xz,cameraPosition.xz);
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
#ifdef MEADOW
${forestGLSL}
#endif
// Soft grass on benches gives way to low scrub and patches of exposed
// rock on road cuts. Project from the sides as the slope steepens.
vec3 hillside(vec3 world, vec3 n, float dist) {
  vec2 p = world.xz;
  vec4 canopy = texture2D(noiseMap, p * .0011);
  vec4 brush = texture2D(noiseMap, p * .0043);
  vec4 moss = texture2D(noiseMap, p*.023);
  float slope = 1. - n.y;
  float groves = smoothstep(.207,.792,.44*canopy.b+.32*brush.g+.24*moss.b+.06*n.x-.38*slope);
  vec3 green = mix(vec3(.132,.287,.212),vec3(.388,.476,.261),groves);
  vec3 base = green;
  float bank = smoothstep(.018,.21,slope);
  #ifdef MEADOW
    if (bank > 0.) {
      // The two projections stay fixed in metres. Weight by the face
      // normal only after sampling to avoid smearing along bends.
      float side = n.x*n.x / dot(n.xz,n.xz);
      vec2 faceX = mat2(.96,.28,-.28,.96)*world.zy;
      vec2 faceZ = mat2(.8,-.6,.6,.8)*world.xy;
      vec4 stone = mix(texture2D(noiseMap,faceZ*vec2(.017,.033)),
                       texture2D(noiseMap,faceX*vec2(.019,.029)),side);
      vec4 leaves = mix(texture2D(crowns,faceZ*.043),texture2D(crowns,faceX*.037),side);
      float ledge = .41*(stone.b-.5)+.31*(stone.g-.5)+.21*(brush.g-.5);
      float cut = smoothstep(.34,.57,slope+ledge);
      vec3 rock = mix(vec3(.217,.244,.211),vec3(.505,.474,.408),.63*stone.b+.37*stone.g);
      rock *= .98+.17*(stone.r-.5)-.23*stone.a;
      float growth = smoothstep(.26,.76,.37*brush.b+.29*stone.g+.19*moss.b+.15*leaves.a);
      vec3 scrub = mix(vec3(.097,.234,.161),vec3(.313,.461,.237),growth);
      float light = dot(leaves.rg-.5,vec2(mix(sunDir.x,sunDir.z,side),sunDir.y));
      scrub *= .64+.58*leaves.b+.34*light;
      base = mix(green,mix(scrub,rock,cut),bank);
    }
  #endif
  base *= 1. + (moss.g-.5)*.26 * (1.-smoothstep(180.,650.,dist));
  if (dist < 320.) {
    float detail = 1. - smoothstep(48.,320.,dist);
    vec2 uv = mat2(.87,.49,-.49,.87) * p;
    vec4 blades = texture2D(noiseMap, uv*.093);
    float grain = (moss.g-.5)*.18 + (blades.b-.5)*.29 + (blades.r-.5)*.17;
    base *= 1. + detail * grain * (1.-bank);
    if (dist < 91. && bank < 1.) {
      base = undergrowth(base,pavement,dist);
      vec3 tufts = field(p,0.);
      base = mix(base,tufts, .37*(1.-smoothstep(11.,91.,dist))*(1.-bank));
    }
  }
  float sun = max(dot(n,sunDir),0.);
  vec3 ambient = vec3(.27,.285,.33)+.49*skyColor;
  vec3 direct = sunColor * (.24+.22*sunlight(p)) * (.31+.92*sun);
  vec3 lit = base * (ambient*(.63+.37*n.y)+direct);
  #ifdef MEADOW
    // The ground takes over before the modelled canopy fades. Preserve
    // water margins, exposed rock, street paving and the graded verges.
    float cover = smoothstep(.38*horizonLimits.y,.84*horizonLimits.y,dist);
    cover *= smoothstep(1.,21.,world.y)*(1.-smoothstep(.32,.61,slope+.16*(brush.b-.5)));
    if (cover > .0) lit = mix(lit,forestColor(world,n,canopy,brush),cover);
    lit = cliffCover(lit,world,n,dist);
  #endif
  return lit;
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
  if (dist >= 498.) {
    gl_FragColor = vec4(mountainSurface(toSurface+cameraPosition,n,toSurface,vec2(0.)),1.);
    return;
  }
  float paving = smoothstep(.1,.94,road.x) * smoothstep(.78,.97,n.y) * (1.-smoothstep(185.,540.,dist));
  vec3 surface = vec3(0.);
  if (paving < 1.) surface = hillside(toSurface+cameraPosition,n,dist);
  if (paving > .0) surface = mix(surface,field(p,1.),paving);
  float shade = road.y * (1.-smoothstep(61.,102.,dist)) * (.44+.56*climate.x);
  surface *= valleyLight(toSurface+cameraPosition);
  surface *= 1. - vec3(.51,.44,.356)*shade*(1.-.31*climate.z);
  float fog = valleyMist(toSurface,cameraPosition);
  vec3 color = mix(lowBeams(surface),airAlong(toSurface,cameraPosition),fog);
  if (dist > 325.) {
    vec3 land = mountainSurface(toSurface+cameraPosition,n,toSurface,vec2(0.));
    color = mix(color,land,smoothstep(325.,498.,dist));
  }
  gl_FragColor = vec4(color,1.);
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
  mat.setTexture("turfDetail",groundCover(scene));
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
${asphaltGLSL}
${lampGLSL}
${streetReflectionGLSL}
uniform float halfWidth;
varying vec2 road;
varying vec2 section;
void main() {
  vec3 view = normalize(-toSurface);
  float dist = length(toSurface);
  // Across a lane a pixel may cover 2 cm, yet along a foreshortened
  // stripe it can span 40 cm. Measure before wrapping the road UVs.
  #ifdef ROAD_DERIVATIVES
    vec2 span = .63*fwidth(road);
    vec3 roadNormal = normalize(cross(dFdx(toSurface),dFdy(toSurface)));
    if (roadNormal.y<0.) roadNormal=-roadNormal;
  #else
    vec3 roadNormal = vec3(0.,1.,0.);
    vec2 span = vec2(.00083*dist,.00034*dist*dist);
  #endif
  vec2 footprint = clamp(span,vec2(.003),vec2(.231,1.35));
  // Keep the far bank's streets after the lane lines become subpixel.
  float paintEnd = 225.+56.*horizonLimits.z;
  vec3 distant = vec3(.285,.306,.341)*(.51+.61*skyColor);
  if (horizonLimits.z>.5 && dist>paintEnd*.56) {
    // Mip-filtered colour and soft worn tracks survive even when individual
    // dashes no longer span a pixel. Match the nearby tar in sun and shade.
    vec2 pavementUV = toSurface.xz+cameraPosition.xz;
    vec4 binder = texture2D(noiseMap,pavementUV*.009);
    float glint = pow(1.-abs(dot(view,roadNormal)),4.);
    float shade = .807+.275*sunlight(pavementUV)+.117*(binder.g-.5);
    vec3 aggregate = asphalt.g*vec3(.694,.747,.779)*shade;
    distant = aggregate+skyColor*glint*(.027+.048*climate.z);
  }
  float fog = valleyMist(toSurface,cameraPosition);
  // A fully fogged road over a darker distant ridge would still read
  // as a dashed line suspended in the air.
  if (section.x != 0. && detail.x < 4.5 && dist > 544.) discard;
  if (section.x != 0. && dist > paintEnd) {
    gl_FragColor = vec4(mix(distant*valleyLight(toSurface+cameraPosition),airAlong(toSurface,cameraPosition),fog),1.);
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
  bool slip = detail.x < 4.5 && abs(detail.z) > .5;
  bool merge = !slip && detail.x < 4.5 && detail.w > 0.;
  if (merge && halfRoad > 6.75) paintMask = 1.;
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
  // A pair per lane, including the outside lane on divided streets.
  float lane = halfRoad>6.75 ? halfRoad*.5 : halfRoad;
  float offset = slip ? x : abs(mod(x,lane)-.5*lane);
  float track = abs(offset - min(.82,.31*lane) + .19*(slab.b-.5));
  float worn = (1.-smoothstep(.073,.564,track)) * (.715+.447*grooves.g) * paintMask;
  float stripe = (grain.g-.5) * .71 + .63*(grooves.b-.5);
  float closeUp = 1.-smoothstep(6.,36.,dist);
  float joint = (1.-smoothstep(.012,.053,abs(x-.297+.053*(seams.g-.5))))*closeUp*paintMask;
  float scuff = (fine.g-.5)*.039 + grit*.123 + (slab.b-.5)*.086 + stripe*.101;
  vec3 tar = mix(asphalt, vec3(asphalt.g), .78) * vec3(.575,.678,.739);
  tar += scuff - .029*worn - .062*joint;
  bool high = horizonLimits.z>1.5;
  vec3 stone = vec3(0.);
  float crack = 0.;
  if (dist<48.) {
    crack = sealant(pavement,slab,fine)*(1.-smoothstep(15.,48.,dist));
    if (horizonLimits.z>.5) stone = chippings(pavement)*closeUp;
  }
  if (horizonLimits.z>.5) {
    // Dark binder, a few light stones and the ground, warmer colour
    // of the travelled strip. Avoid blue-black shadows in full daylight.
    tar = mix(tar,asphalt.g*vec3(.788,.791,.785)+.42*scuff-.022*worn-.017*joint,.68);
    tar += (stone.b*.31+.134*dot(stone.rg,sunDir.xz))*(.56+.44*climate.x);
    tar += vec3(.038,.023,.008)*worn*(.36+seams.g);
  }
  tar = max(tar,vec3(.035)) * (1.-.67*crack);
  vec3 baseNormal = high ? roadNormal : vec3(0.,1.,0.);
  float puddles = smoothstep(.534,.673,.49*slab.b+.27*seams.b+.11*fine.b+.13*grooves.b+.034*worn);
  float wet = clamp(.094 + .21*worn + .17*stripe + puddles*.64 + climate.z*(.585+.28*puddles),0.,1.);
  vec2 rings = vec2(0.);
  if (high) {
    float pool = .36*slab.b+.38*seams.b+.13*grooves.b+.13*fine.g;
    float level = pool + .046*worn - .041*stone.b + .041*crack;
    float standing = smoothstep(.456,.62,level)*smoothstep(.984,1.,baseNormal.y);
    wet = mix(.046+.105*worn+.081*puddles,.49+.47*standing+.041*worn,climate.z);
    rings = rainRings(pavement,dist)*(.27+.73*standing);
  }
  float graze = pow(1.-clamp(dot(baseNormal,view),0.,1.),3.6-.91*climate.z);
  vec2 slope = (fine.gb-.5)*.096+(dust.rg-.5)*.061;
  slope += (slab.gb-.5)*.023 + stone.rg*.31;
  vec3 n = normalize(baseNormal+vec3(slope.x,0.,slope.y)*(1.-.81*wet)+vec3(rings.x,0.,rings.y)*.051);
  vec3 reflected = reflect(-view, n);
  float facing = max(0., dot(reflected,sunDir));
  float dapple = sunlight(p);
  float sheen = pow(facing, 23.)*(.192+.322*wet+.129*worn);
  float sparkle = pow(facing, 193.)*(.16+.68*wet);
  if (high) {
    // Polished tracks pick up a long soft highlight even in dry light.
    float open = 1.-.96*streetShadow(p,cameraPosition.xz);
    sheen *= open*(.34+.42*worn+.29*wet);
    sparkle *= open*(.19+.86*wet);
  }
  tar *= mix(vec3(.72,.794,.892),vec3(1.077,1.,.947),dapple) * (1.-.28*wet);
  vec3 skyLight = zenith(reflected);
  float skyline = smoothstep(.033,.164,reflected.y+.056*(slab.g-.5));
  // The skyline attenuates grazing rays and only the wettest patches
  // reflect detailed clouds. Keep the base sky gradient throughout.
  float reflection = graze * (.202 + .315*wet + .077*worn);
  float detailWeight = smoothstep(.024,.073,reflection*skyline);
  if (detailWeight > 0.) {
    vec2 cloudPoint = high ? cloudDeck(toSurface+cameraPosition,reflected) : cloudUV(reflected);
    float cloud = smoothstep(.464,.63,cloudBank(cloudPoint));
    skyLight = mix(skyLight,haze+.105*sunColor,.76*cloud*detailWeight);
    skyLight += vec3(.73,.681,.582) * moonReflection(reflected) * (1.-.63*cloud)*detailWeight;
  }
  skyLight = mix(haze*vec3(.41,.475,.56),skyLight,skyline);
  if (high) reflection *= .52+.61*wet+.27*worn;
  tar += skyLight * reflection;
  vec2 disruption = (seams.gb-.5)*.86+fine.gb-.5+.47*(dust.gr-.5);
  if (section.x!=0.) tar=puddle(tar,roadNormal,disruption+.42*stone.rg+1.7*rings,wet,dist);
  tar += sunColor * (sheen + sparkle) * (.338+.454*dapple) * (1.+.61*grit);
  float afterglow = (1.-daylightStrength()) * smoothstep(.072,.169,sunDir.y);
  tar += sunColor * (.111*graze + .32*sheen) * afterglow;
  tar = roadWear(softHighlights(tar),road,halfRoad,slab,fine,dist,paintMask);

  // Broken paint with soft subpixel edges in the distance. Dash lengths are
  // in metres, independent of the spline density and chunk boundaries.
  float aa = footprint.x, alongAA = footprint.y;
  float dashAA = max(.003,span.y);
  // Fade the markings once with the road rather than separately.
  float ink = section.x != 0. ? 1. : 1.-smoothstep(72.,181.,dist);
  float solid = code > .5 ? 1.-smoothstep(18.,20.,gap) : 0.;
  float startInk = code < 8. ? 0. : (code >= 24. ? 1.4 : 4.83);
  float lanes = !merge && code > .5 ? smoothstep(startInk-alongAA,startInk+alongAA,gap) : 1.;
  float centre = (1.-smoothstep(.073-aa, .073+aa, x)) *
    max(solid,dashes(road.y,9.,1.58,dashAA));
  float border = 1. - smoothstep(.084-aa, .084+aa, abs(edge + .22));
  if (slip) {
    centre = 0.;
    if (detail.w > 0.) border = 0.;
  }
  if (merge) border *= dashes(road.y,3.,.86,dashAA);
  // Keep the threshold between the 13 m and 14 m classes. Perspective
  // interpolation can round a constant width slightly downwards.
  if (halfRoad > 6.75) {
    centre = 1. - smoothstep(.071-aa,.071+aa,abs(x-.135));
    float divider = (1.-smoothstep(.079-aa,.079+aa,abs(x-halfRoad*.5))) *
        max(solid,dashes(road.y,10.,2.,dashAA));
    border = max(border,divider);
  }
  float flakes = smoothstep(.651,.799,.63*fine.a+.37*slab.g)*closeUp;
  float flecks = .78 + .46*grit + .27*(fine.g-.5) - .39*smoothstep(.52,.893,fine.a) - .41*flakes;
  if (high) {
    float chip = smoothstep(.104,.237,-stone.b+.126*(fine.a-.35)+.113*crack);
    flecks = .883+.224*stone.b+.082*grit-.19*flakes-.44*chip;
  }
  float white = section.y < -1.5 ? 1.-mod(floor(-section.y+.5),2.) : border;
  vec3 paint = mix(vec3(.955,.731,.322), mix(vec3(.854,.854,.821),lineColor,.35), .064 + .92 * white);
  paint *= mix(vec3(.841,.91,.98),vec3(1.04,.99,.947),dapple);
  if (high) {
    vec3 evening = mix(.395+.603*skyColor,vec3(.99,.99,1.),smoothstep(.38,.99,climate.x));
    paint = paint*evening*(1.-.075*wet)+sunColor*.15*sparkle;
    paint += min(tar,vec3(.69))*(.46*wet*climate.z);
  }
  tar = mix(tar, paint, max(centre, border) * lanes * paintMask * clamp(flecks+.074*dapple,0.,1.) * ink);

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
  if (code > .5 && gap < 15.) {
    float side = atStart ? road.x : -road.x;
    bool fork = mod(floor(marks/(atStart ? 32. : 2048.)),2.) > .5;
    float mask = junctionPaint(code,gap,slip ? side+halfRoad : side,
      slip ? 2.*halfRoad : halfRoad,footprint,fork,slip);
    vec3 chalk = vec3(.95,.94,.88)*(.43+.53*skyColor+.13*dapple);
    tar = mix(tar,chalk,mask*clamp(flecks+.19,.54,1.));
  }
  // A gap in the lane paint must not extend asphalt over the whole
  // gravel strip. Blend the shoulder even beside an unmarked fork.
  tar = mix(unmarked,tar,paintMask);
  if (edge > -.13) {
    vec3 dirt = paved > .5 ? mix(tar, vec3(.34,.32,.28), .47) :
      mix(turf * vec3(.74,.565,.56), tar, .26) + grit*.269 + (fine.g-.5)*.14;
    if (high && paved<.5) {
      vec3 stones = vec3(.39,.313,.228)*(skyColor*.68+sunColor*.38);
      dirt = mix(dirt,stones,.44+.29*slab.g);
      dirt *= 1.+.87*stone.b+.6*dot(stone.rg,sunDir.xz);
      dirt = undergrowth(dirt,pavement,dist);
    }
    float jagged = edge + (fine.g-.5)*.183 + (slab.g-.5)*.116 + (seams.b-.5)*.197;
    tar = mix(tar, dirt, smoothstep(.0,.26,jagged));
    vec3 verge = section.x < 0. ? hillside(toSurface+cameraPosition,vec3(0.,1.,0.),dist) : field(p,paved);
    tar = mix(tar, verge, smoothstep(.25,.86,jagged + .15*(slab.b-.5)));
  }
  if (detail.x > 4.5) tar = deckFinish(tar,-edge,dist,alongAA,fine.g);
  if (section.y < -1.5) {
    // White and yellow ramp guides share the asphalt lighting and wear.
    bool etc = section.y < -5.5;
    float dash = section.y < -3.5 && !etc ? dashes(road.y,3.,.83,dashAA) : 1.;
    if (dash < .01) discard;
    vec3 dye = paint*vec3(1.02,1.,.94)*(.72+.21*smoothstep(.29,.65,slab.b)+.07*stripe);
    if (etc) dye *= vec3(.09,.42,.88);
    float coverage = strip(road.x,detail.y,aa);
    tar = mix(tar,dye,coverage*dash*clamp(flecks+.074*dapple,.46,1.));
  } else if (section.y < -.5) {
    float guide = strip(road.x,.091,aa)*strip(road.y,.81,min(dashAA,2.8));
    tar = mix(tar,paint,guide*clamp(flecks,.56,1.));
  }
  if (section.x == 0.) gl_FragColor = vec4(aerial(lowBeams(tar),dist),1.);
  else {
    float ripple = clamp(.31*fine.g+.48*seams.g+.21*dust.r+.54*stone.b+.45*rings.y,0.,1.);
    vec3 specular = wetLights(toSurface,n,view,wet,ripple);
    tar = mix(tar,distant,smoothstep(.605*paintEnd,paintEnd,dist))*valleyLight(toSurface+cameraPosition);
    tar += specular*(1.-smoothstep(-.25,.53,edge))*(1.-smoothstep(26.,76.,dist));
    gl_FragColor = vec4(mix(lowBeams(tar),airAlong(toSurface,cameraPosition),fog),1.);
  }
}
`;

export function createLandscape(scene: Scene, light: Daylight) {
  const shade = streetShade(scene, light);
  const litter = groundCover(scene);
  const pose = [0, 0, 0, 0];
  const covers = Array<number>(24).fill(0);
  function bindCovers(mat: ShaderMaterial) {
    mat.setArray4("covers", covers);
  }
  function surface(name: string, fragmentSource: string): ShaderMaterial {
    const mat = new ShaderMaterial(name, scene, { vertexSource, fragmentSource }, {
      defines: fragmentSource === groundSource ? ["#define MEADOW"] :
        scene.getEngine().getCaps().standardDerivatives ? ["#define ROAD_DERIVATIVES"] : [],
      attributes: fragmentSource === groundSource ? ["position", "normal", "uv", "uv2", "uv3", "canopy", "parentSurface"] : ["position", "uv", "uv2", "uv3", "uv4", "uv5"],
      uniforms: [...relativeUniforms],
    });
    light.bind(mat);
    mat.setTexture("shadeMask",shade.texture);
    mat.setTexture("turfDetail",litter);
    mat.setVector3("shadeFrame",shade.frame);
    mat.setArray4("carPose", pose);
    bindCovers(mat);
    mat.setColor3("turf", light.ground);
    mat.setColor3("asphalt", light.road);
    mat.setColor3("lineColor", light.roadEdge);
    return mat;
  }
  const ground = surface("landscape.meadow", groundSource);
  const crowns = forestCover(scene);
  ground.setTexture("crowns",crowns);
  ground.setVector3("terrainFocus",light.terrainFocus);
  // Offset only the road. A slope bias on the ground exposes buried
  // vegetation along steep contours when the next ring takes over.
  ground.setFloat("rolling", 0);
  ground.setFloat("mapped", 0);
  const road = surface("landscape.asphalt", roadSource);
  road.setTexture("aggregate",crushedStone(scene));
  const lamps = pavementLights(light);
  road.setArray4("lamps",lamps.points);
  if (light.noise) road.setTexture("streetView",light.noise);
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
  return { ground, road, crowns, shade, lamps, aim, setCounty, cover, bindCovers };
}
