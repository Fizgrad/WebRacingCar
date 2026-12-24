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

export const relativeUniforms = ["world", "view", "projection", "cameraPosition"];

/** Keep hills, river and roads in the same air. All three reach the
 * horizon colour before the outer edge of the moving terrain grid. */
export const valleyMistGLSL = `
float valleyMist(float d, float y) {
  // Height in metres above the Yangtze. The high ridges stay legible
  // across a lower band of moisture between the camera and the valley.
  float low = 1.-smoothstep(3.,148.,y);
  float nearAir = smoothstep(26.,216.,d)*(.138 + .164*climate.y);
  float middle = smoothstep(129.,406.,d)*(.193 + .104*climate.y);
  float bank = low * smoothstep(29.,199.,d) * (.158 + .37*climate.y);
  float hazeDepth = min(.95,nearAir + middle + bank);
  return mix(hazeDepth,1.,smoothstep(298.,696.,d));
}
`;
