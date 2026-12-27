import { valleyLightGLSL } from "./valleyLight";

/** Keep small offsets (glass, trim, signs) out of the kilometre-scale
 * translation. The view's rotation is safe; its translation is already
 * accounted for by subtracting the eye before adding the local vertex. */
export const relativeGLSL = `
uniform vec3 cameraPosition;
uniform mat4 view, projection;
vec3 relativePoint(mat4 model, vec3 vertex) {
  return (model[3].xyz-cameraPosition) + mat3(model)*vertex;
}
vec4 projectRelative(vec3 relative) {
  return projection * vec4(mat3(view)*relative,1.);
}
`;

/** Stable interleaved coverage. At a given pixel, front and back faces
 * switch together so fading objects still write opaque, sorted depths.
 * No time or vertex height enters the mask. */
export const coverageGLSL = `
float lodThreshold() {
  return fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
}
void fadeOut(float amount) {
  if (amount > 0. && lodThreshold() < amount) discard;
}
`;

export const relativeUniforms = ["world", "view", "projection", "cameraPosition"];

// The same texture and weather clock drive the air and cloud deck.
// A facade or ground shader may include both features.
export const airInputsGLSL = `
#ifndef VALLEY_INPUTS
#define VALLEY_INPUTS
uniform sampler2D noiseMap;
uniform vec3 wind;
// One weather system in world metres. Keep the low sky finite near
// the horizon, where a plane alone would race through the clouds.
vec2 windField(vec3 origin) {
  return wind.xy*.71 + (origin.xz-vec2(2360.,185.))*.000044;
}
vec2 cloudDeck(vec3 origin,vec3 dir) {
  float lift = max(.023,.084-origin.y*.000044);
  return windField(origin) + dir.xz*(lift/(max(0.,dir.y)+.116));
}
float cloudBank(vec2 p) {
  vec3 weather = texture2D(noiseMap, p).gba;
  vec3 turbulence = texture2D(noiseMap, p * 3.4 + weather.y * .027).gba;
  return weather.y * .58 + turbulence.y * .28 + .11 * weather.x + .078 * turbulence.z;
}
#endif
`;

/** Optical depth from the eye to each surface, in world metres. */
export const valleyMistGLSL = `
${airInputsGLSL}
${valleyLightGLSL}
// The valley fills with cool skylight away from the sun. Near the solar
// disc forward scattering picks up warm light even across a single bend.
// This affects the colour of the air only, keeping extinction monotone.
vec3 valleyAir(vec3 dir) {
  if (horizonLimits.z < .5) return haze;
  float facing = max(0.,dot(dir,sunDir));
  float low = 1.-smoothstep(.12,.58,sunDir.y);
  float clear = smoothstep(.14,.74,climate.x)*(1.-.76*climate.z);
  float glow = pow(facing,5.)*.26 + pow(facing,32.)*.44 + pow(facing,166.)*.3;
  vec3 fill = mix(haze,skyColor*vec3(.66,.805,.924),.24+.35*low);
  vec3 lit = mix(fill,haze,.44*facing) + sunColor*glow*(.155+.31*low);
  if (horizonLimits.z>1.5) {
    float morning = low*smoothstep(.08,.63,sunDir.x)*clear;
    float wet = smoothstep(.39,1.48,climate.y);
    lit = mix(lit,mix(vec3(.843,.722,.729),vec3(.991,.838,.756),facing),
              morning*(.29+.38*exp(-9.*abs(dir.y))));
    lit = mix(lit,haze*vec3(.98,.99,1.03),.334*wet);
  }
  return mix(haze,lit,clear*min(1.,.61*horizonLimits.z));
}
// The visible colour of a column of air depends on where the cloud gaps
// and ridges let sunlight through. Integrate in metres towards the eye.
// Distance extinction remains independent of this lighting calculation.
vec3 airAlong(vec3 ray,vec3 eye) {
  float d = length(ray);
  vec3 dir = ray/max(.001,d);
  vec3 ambient = valleyAir(dir);
  if (horizonLimits.z<1.5 || d<=108. || reliefFrame.z<=0.) return ambient;
  float facing = max(.0,dot(dir,sunDir));
  float sun = smoothstep(.19,.53,climate.x)*(1.-.97*climate.z);
  float evening = 1.-smoothstep(.13,.57,sunDir.y);
  float phase = .51*pow(facing,3.)+.49*pow(facing,13.);
  float gain = sun*phase*(.51+.49*evening)*(1.-smoothstep(.1,.58,dir.y));
  if (gain<.004) return ambient;
  float start = 108.;
  float beam = 0., depth = 0.;
  for (int i=0;i<8;i++) {
    float stepSize = 84.+float(i)*38.;
    float thickness = clamp(d-start,0.,stepSize);
    vec3 point = eye + dir*(start+stepSize*.5);
    vec2 uv = cloudDeck(point,sunDir);
    float clear = 1.-smoothstep(.44,.597,cloudBank(uv));
    vec3 crest = point+sunDir*271., far = point+sunDir*757.;
    float nearShade = smoothstep(-27.,39.,crest.y-surveyAltitude(crest.xz));
    float farShade = smoothstep(-41.,78.,far.y-surveyAltitude(far.xz));
    float weight = thickness*exp2(-start*.00118);
    float light = min(nearShade,farShade)*(.21+.79*clear);
    beam += light*weight;
    depth += weight;
    start += stepSize;
    if (start>=d) break;
  }
  float lit = beam/max(1.,depth);
  vec3 dusk = ambient*vec3(.729,.805,.929);
  vec3 tint = mix(dusk,ambient+sunColor*vec3(.256,.264,.291),lit);
  return mix(ambient,tint,gain*smoothstep(108.,490.,d));
}

// Integrate a shallow reservoir layer instead of assigning dense mist
// to everything below one altitude. Along a fixed ray every additional
// metre contributes non-negative extinction, even across a tile swap.
float valleyMist(vec3 ray, vec3 eye) {
  float d = length(ray);
  float path = max(0.,d-24.) * smoothstep(24.,144.,d);
  float y = eye.y+ray.y;
  if (horizonLimits.z<.5) {
    float density = .0008 + .00112*climate.y + .00051*climate.z;
    float low = 1.-smoothstep(4.,149.,y);
    float bank = low * smoothstep(42.,354.,d) * (.34 + .61*climate.y);
    return 1.-exp2(-(path*density+.22*smoothstep(258.,782.,d)+bank));
  }
  float moisture = smoothstep(.19,1.32,climate.y);
  float valley = .000683+.00056*climate.y+.00064*climate.z;
  float folds = .124*smoothstep(172.,738.,d)+.28*smoothstep(883.,2100.,d);
  float depth = valley*path+folds;
  float base = max(0.,min(eye.y,y));
  if (base < 360. && d>24.) {
    float scale = 62.+51.*moisture;
    float slope = max(.001,abs(ray.y)/scale);
    float mean = exp(-base/scale)*(1.-exp(-slope))/slope;
    depth += (1.-smoothstep(241.,360.,base))*path*mean*(.000374+.000485*moisture);
    if (horizonLimits.z>1.5 && base<257. && d>51.) {
      // Sample fixed segments front-to-back. Unfinished segments get
      // fractional length, never a jumping sample at the far surface.
      vec3 dir = ray/max(.001,d);
      float start = 51.;
      float vapour = 0.;
      for (int i=0;i<9;i++) {
        if (start>=d) break;
        float span = 74.+float(i)*33.;
        vec3 p = eye+dir*(start+.5*span);
        vec2 q = p.xz*vec2(.000538,.000912)+wind.xy*.347;
        vec4 layer = texture2D(noiseMap,q);
        float h = p.y+37.*(layer.b-.5);
        float veil = 1.-smoothstep(6.,26.+42.*moisture,abs(h-(27.+19.*moisture)));
        float wisp = 1.-smoothstep(8.,38.,abs(h-(111.+22.*layer.g)));
        float eddies = texture2D(noiseMap,q*2.416+.032*layer.bg).b;
        float cover = smoothstep(.34,.741,.46*layer.b+.29*layer.g+.25*eddies);
        float amount = veil*(.12+.88*cover)+wisp*cover*moisture*.61;
        vapour += amount*min(d-start,span);
        start += span;
      }
      depth += vapour*(.00041+.00218*moisture);
    }
  }
  return 1.-exp2(-depth);
}
`;
