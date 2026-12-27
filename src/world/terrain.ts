import { groveFragmentGLSL, groveVertexGLSL } from "../render/grove";
import { plantLodFragment, plantLodVertex } from "./plantLod";
import { botanicalGLSL } from "../render/botanical";
import { Scene, ShaderMaterial } from "../babylon";
import { Daylight, daylightGLSL, groundMistGLSL } from "../render/daylight";
import { reflectRiver } from "../render/riverMirror";
import { riverGLSL } from "../render/river";
import { coverageGLSL, relativeGLSL, relativeUniforms, valleyMistGLSL } from "../render/relative";
import { SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";
import { leafSpray, leafVeins, pineSpray } from "./fengjie/crowns";

/** Shared by the low banks, trees and pond. Vertex colours carry the
 * canopy tint; full-size stems and soil need no separate texture assets. */
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
#ifdef RIVER
  varying vec3 screen;
#endif
#ifdef GROVE
  ${groveVertexGLSL}
#endif
#if defined(VERGE) || defined(GRASS)
  ${plantLodVertex}
#endif
#ifdef VERGE
  attribute vec2 uv;
  varying vec2 twig;
  varying vec3 leafAxis;
  uniform vec3 horizonLimits;
  varying float trunk, blade;
#endif
#ifdef GRASS
  varying float seed;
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
  #if defined(VERGE) || defined(GRASS)
    coverage = plantCoverage(length(model[3].xyz-cameraPosition));
    if (abs(coverage.x)>=1. || coverage.y<=.001) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
  #endif
  local = position;
  #ifdef RIVER
    n = vec3(0.,1.,0.);
    rgb = vec3(0.);
  #else
    n = mat3(model)*normal;
    rgb = color.rgb;
  #endif
  vec3 relative = relativePoint(model,position);
  #ifdef GROVE
    relative.xz += branchWind(relative+cameraPosition,wind.z);
  #elif defined(VERGE)
    float tier = horizonLimits.z;
    trunk = float(color.a > 4.5 && color.a < 5.5);
    blade = float(color.a > 1.5 && color.a < 2.5) - float(color.a > 3.5 && color.a < 4.5);
    leafAxis = normal;
    twig = color.a > 6.5 || blade>.5 ? uv : vec2(0.);
    if (color.a > 2.5 && color.a < 3.5) twig=uv+vec2(1.,0.);
    if (color.a > 6.5 && tier<.5) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    float flush = sin(model[3].x*.741 + model[3].z*1.931);
    if (tier>1.5) {
      // Flex the leader with a stable bias for each planting. The roots
      // and lower trunk stay locked to the existing collision cylinder.
      float reach = smoothstep(1.28,4.67,position.y);
      vec2 lean = vec2(flush,cos(model[3].x*2.31+model[3].z));
      relative.xz += reach*(lean*.31+position.xz*.108*flush);
    }
    rgb *= vec3(1.+.184*flush,1.+.056*flush,1.-.104*flush);
    float gust = sin(model[3].x*.165+wind.z*.996)+.43*sin(wind.z*1.42+model[3].z*.34);
    relative.xz += vec2(.114,.046)*gust*smoothstep(.45,4.6,position.y);
    if (blade>.5 && tier>1.5) {
      float flutter = sin(dot(position,vec3(4.3,2.1,-3.7))+wind.z*4.71);
      relative.y += .014*flutter*twig.x*twig.x*(.71+.35*gust);
    }
  #endif
  #ifdef GRASS
    // Bend only the tips, with a fixed root even on steep hills.
    vec3 worldPos = relative + cameraPosition;
    seed = step(5.5,color.a);
    float gust = dot(worldPos.xz,vec2(.753,.491)) - 2.3*wind.z;
    float breeze = sin(gust*.41)+.46*sin(gust*1.31+.53*worldPos.z);
    float bend = sin(gust)*(.59+.28*breeze)+.39*breeze;
    relative.xz += vec2(.157,.066)*bend*max(0.,position.y)*smoothstep(.0,.49,position.y);
    float warmth = sin(.33*model[3].x+.27*model[3].z);
    rgb *= vec3(1.+.17*warmth,1.+.07*warmth,1.-.061*warmth);
  #endif
  p = relative;
  gl_Position = projectRelative(relative);
  #ifdef RIVER
    screen = gl_Position.xyw;
  #endif
}
`;

const shared = `
precision highp float;
${daylightGLSL}
${valleyMistGLSL}
${coverageGLSL}
uniform vec3 cameraPosition, turf;
uniform vec4 vFogInfos;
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
uniform sampler2D veins;
#ifdef GROVE
  ${groveFragmentGLSL}
#else
  uniform sampler2D leafSpray;
  ${plantLodFragment}
  varying float trunk, blade;
  uniform sampler2D pineSpray;
  varying vec2 twig;
  varying vec3 leafAxis;
  ${botanicalGLSL}
#endif
void main() {
  vec3 worldPos = p+cameraPosition;
  float d = length(p);
  #ifdef GROVE
    float opacity = groveOpacity(length(p.xz));
    vec3 N = normalize(n+vec3(.0001));
    float shade = .88;
    if (branchUV.x >= 0.) {
      vec3 spray = branchTexture(d,opacity);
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
      if (horizonLimits.z>1.5) {
        vec4 tips = texture2D(veins,branchUV*4.31);
        float face = dot(tips.rg-.5,sunDir.xy);
        float low = smoothstep(-.36,.82,N.y);
        c *= (.87+.17*low+.45*(tips.b-.42)+.22*face)*vec3(1.05,.99,.99);
        c += sunColor*rgb*(.4*wrap+.15*sun)*tips.a*lit;
      }
    }
  #else
    selectPlant();
    float opacity = coverage.y;
    if (blade>.5) {
      vec3 normal = normalize(n+vec3(.0001));
      vec3 view = normalize(-p);
      float tip = smoothstep(.43,5.2,local.y);
      float open = smoothstep(.21,2.44,length(local.xz))*.39+.37*tip+
        .24*smoothstep(.04,.687,local.y);
      float facing = dot(normal,sunDir);
      float back = max(.0,dot(-view,sunDir));
      float dapple = texture2D(noiseMap,local.xz*.073+local.y*vec2(.092,-.051)).g;
      float exposure = smoothstep(.0,.84,.64*open+.59*dapple-.12);
      vec3 incoming = skyColor*(.617+.29*open)+sunColor*(.082+.91*abs(facing))*exposure;
      incoming += sunColor*vec3(1.03,.92,.56)*back*back*(.27+.41*open);
      vec3 leaf = rgb*(.732+.41*open)*incoming;
      leaf = leafSurface(leaf,twig,normal,view,exposure,d);
      gl_FragColor = vec4(mix(leaf*valleyLight(worldPos),airAlong(p,cameraPosition),valleyMist(p,cameraPosition)),opacity);
      return;
    }
    if (blade<-.5) {
      // Thin, translucent petals above the grass. Never project the
      // multi-leaf canopy texture onto a single flower.
      vec3 N = normalize(n+vec3(.0001));
      float side = abs(dot(N,sunDir));
      float back = max(0.,dot(normalize(p),sunDir));
      vec3 bloom = rgb*(.67*skyColor+sunColor*(.117+.338*side+.21*back));
      gl_FragColor = vec4(mix(softHighlights(bloom*valleyLight(worldPos)),airAlong(p,cameraPosition),valleyMist(p,cameraPosition)),opacity);
      return;
    }
    vec4 sprig = vec4(1.);
    bool needle = twig.x>1.;
    vec2 card = needle ? twig-vec2(1.,0.) : twig;
    if (twig.x > .0) {
      sprig = needle ? texture2D(pineSpray,card) : texture2D(leafSpray,card);
      float edge = needle ? .16 : .39;
      if (sprig.a <= edge) discard;
      opacity *= smoothstep(edge,edge+.37,sprig.a);
      if (opacity<=.001) discard;
    }
    // Broad patches of canopy colour at a distance, fine leaves nearby.
    vec2 uv = worldPos.xz*vec2(.153,.159)+worldPos.y*vec2(.093,-.122);
    vec4 wash = texture2D(noiseMap,worldPos.xz*vec2(.051,.067)+worldPos.y*vec2(.058,.031));
    vec4 fine = texture2D(noiseMap,uv*2.34+.13*wash.rg);
    vec3 N = normalize(n+vec3(.0001));
    if (dot(N,p)>0. && twig.x==.0) N=-N;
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
        if (twig.x>.0) {
          // Bend the normals over the spray and put its folds into the
          // tangent frame so the sunlight tracks each tree's rotation.
          vec2 blade = sprig.rg/sprig.a-.5;
          float clarity = sprig.b/sprig.a;
          vec2 slope = (card-.5)*1.62+.89*blade;
          vec3 tangent = normalize(vec3(N.z,.0001,-N.x));
          vec3 normal = normalize(N+tangent*slope.x+cross(N,tangent)*slope.y);
          float facing = smoothstep(-.4,.95,dot(normal,sunDir));
          vec3 transmitted = sunColor*vec3(1.13,1.03,.61)*back*back;
          vec3 scattering = skyColor*(.6+.12*normal.y)+sunColor*(.083+.77*facing)+.43*transmitted;
          c = rgb*scattering*(.416+1.19*clarity)*(.73+.27*lit);
        } else if (leaves>.65) {
          // Directly lit tips contrast with the cooler inner branches.
          // Match their skylight in the gaps between the outer sprays.
          vec3 axis = pow(abs(leafAxis),vec3(3.));
          vec3 weights = axis/max(.001,axis.x+axis.y+axis.z);
          vec4 buds = weights.x*texture2D(veins,local.zy*.59)
                    + weights.y*texture2D(veins,local.xz*.59)
                    + weights.z*texture2D(veins,local.xy*.59);
          float relief = .46+1.14*buds.b+.23*dot(buds.rg-.5,sunDir.xy);
          c = mix(c,rgb*(sky+.16*sunColor+.5*sun*sunColor)*relief,.88);
        } else if (leaves<.1 && rgb.r<.58) {
          c = barkSurface(c,local,leafAxis,N,d);
        }
      }
    }
  #endif
  if (horizonLimits.z>1.5) {
    // Mute the bright moss-green cast on distant crowns, keeping the
    // sun-facing tips warmer and the denser interior a cooler green.
    float leaf = smoothstep(.0,.066,rgb.g-rgb.r);
    vec3 grey = vec3(dot(c,vec3(.27,.64,.09)));
    c = mix(c,grey,.153*leaf);
    c *= mix(vec3(1.),vec3(1.042,.928,.944)*(1.-.11*climate.z),leaf);
  }
  gl_FragColor = vec4(mix(c*valleyLight(worldPos),airAlong(p,cameraPosition),valleyMist(p,cameraPosition)),opacity);
}
`;

const grassSource = `${shared}
${plantLodFragment}
varying float seed;
void main() {
  selectPlant();
  fadeOut(max(1.-coverage.y,smoothstep(43.,74.,length(p))));
  vec3 view = normalize(-p);
  float glow = pow(max(0.,dot(-view,sunDir)),4.);
  float angle = abs(dot(normalize(n+vec3(.0001)),sunDir));
  float sun = smoothstep(.33,.72,skyColor.g);
  float tip = smoothstep(.0,.39,local.y);
  vec3 ambient = skyColor*(.72+.22*tip);
  vec3 key = sunColor*(.12+.293*angle+.35*glow*tip)*sun;
  if (horizonLimits.z>1.5) {
    // Blades emerge from a shaded, cool base into warmer open light.
    vec2 root = p.xz+cameraPosition.xz;
    float meadow = texture2D(noiseMap,root*.063).g;
    ambient *= mix(vec3(.63,.74,.86),vec3(1.08,1.04,.94),tip);
    key *= (.5+.73*tip)*(.79+.43*meadow);
    key += sunColor*glow*tip*vec3(.37,.29,.11);
    vec4 strands = texture2D(noiseMap,vec2(local.x+.63*local.z,local.y*.051)*2.5);
    float vein = .83+.23*strands.g+.14*(strands.r-.5);
    ambient *= vec3(1.06,.975,.96)*vein*(1.-.134*climate.z);
    key *= vein*(.73+.29*meadow);
  }
  vec3 stem = rgb*(ambient+key);
  if (horizonLimits.z>.5) {
    float edge = .5+.5*angle;
    vec3 back = sunColor*vec3(1.,.81,.56)*glow;
    vec3 floorLight = vec3(.152,.216,.127)*(.196+.57*skyColor+.21*sunColor);
    stem = mix(max(floorLight,stem*.94),stem*vec3(1.063,1.02,.94),tip);
    stem += rgb*(.16*edge*sunColor+.31*back)*tip;
    vec3 plume = rgb*(.77*skyColor+sunColor*(.14+.34*edge)+.61*back);
    stem = mix(stem,plume,seed);
  }
  gl_FragColor = vec4(aerial(stem*valleyLight(p+cameraPosition)),1.);
}
`;

const waterSource = `${shared}
#ifdef RIVER
  uniform float ridgeLimit;
  ${riverGLSL}
#endif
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
    if (horizonLimits.z>.5) {
      color = current(view,d);
    } else color = softHighlights(color);
    // Mist accumulates along the view ray just as on the shore.
    // The grazing reflection of the opposite bank already contains air.
    float graze = 1.-smoothstep(.01,.34,view.y);
    float fade = valleyMist(p,cameraPosition)*(1.-.27*graze);
    fade = mix(fade,1.,smoothstep(.45*ridgeLimit,.94*ridgeLimit,d));
    gl_FragColor = vec4(mix(color,airAlong(p,cameraPosition),fade),1.);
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
    attributes: defines.includes("#define RIVER") ? ["position"] : grove ? ["position", "normal", "color", "uv", "uv2"] :
      blend ? ["position", "normal", "color", "uv", "uv2"] :
      defines.includes("#define GRASS") ? ["position", "normal", "color", "uv2"] : ["position", "normal", "color"],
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
  const material = terrainSurface(scene, light, "verge.water", waterSource, river ? ["#define RIVER"] : []);
  if (river) reflectRiver(scene,light,material);
  return material;
}

export function leafSurface(scene: Scene, light: Daylight, grove = false) {
  const material = terrainSurface(scene, light, grove ? "fengjie.leaves" : "verge.leaf", canopySource,
    grove ? ["#define GROVE"] : ["#define VERGE"]);
  if (!grove) material.setTexture("pineSpray",pineSpray(scene));
  material.setTexture("veins",leafVeins(scene));
  material.setTexture("leafSpray",leafSpray(scene));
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
