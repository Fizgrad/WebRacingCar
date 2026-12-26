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
float valleyMist(float d, float y) {
  float path = max(0.,d-24.) * smoothstep(24.,144.,d);
  float density = .0008 + .00112*climate.y + .00051*climate.z;
  float low = 1.-smoothstep(4.,149.,y);
  float bank = low * smoothstep(42.,354.,d) * (.34 + .61*climate.y);
  float folds = .22*smoothstep(258.,782.,d);
  return 1.-exp2(-(path*density + folds + bank));
}
`;
