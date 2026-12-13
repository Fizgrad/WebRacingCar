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
