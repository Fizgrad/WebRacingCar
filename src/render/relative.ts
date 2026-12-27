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

/** Optical depth from the viewing distance in metres. All landscape LODs sample the
 * same air, including the entire overlap between trees and forest cover.
 * Only the low river banks get a second, shallow layer of mist. */
export const valleyMistGLSL = `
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
  vec3 lit = mix(fill,haze,.44*facing) + sunColor*glow*(.207+.42*low);
  return mix(haze,lit,clear*min(1.,.61*horizonLimits.z));
}
float valleyMist(float d, float y) {
  float path = max(0.,d-24.) * smoothstep(24.,144.,d);
  float density = .0008 + .00112*climate.y + .00051*climate.z;
  float low = 1.-smoothstep(4.,149.,y);
  float bank = low * smoothstep(42.,354.,d) * (.34 + .61*climate.y);
  float folds = .22*smoothstep(258.,782.,d);
  float clear = smoothstep(.19,.61,climate.x)*(1.-clamp(climate.y+.61*climate.z,0.,1.));
  float weight = clamp(horizonLimits.z*.5,0.,1.)*clear;
  return 1.-exp2(-(path*density + folds + bank)*(1.-.31*weight));
}
`;
