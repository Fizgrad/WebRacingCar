/** Use the same graded and continuously morphed surface in direct and
 * mirrored views. The photography camera can move outside a grid band.
 * The unsnapped vehicle position always stays within its safe margin. */
export const terrainGridGLSL = `
attribute vec3 parentSurface;
uniform vec3 terrainFocus;
float fitTerrain(vec3 point,vec2 interval,vec2 cut,float rise,
                 inout vec3 relative,inout vec3 slope) {
  vec2 delta = abs(point.xz-terrainFocus.xz);
  float morph = smoothstep(interval.x,interval.y,max(delta.x,delta.y));
  relative.y += rise*morph-mix(cut.x,cut.y,morph);
  slope.xz = mix(slope.xz,parentSurface.xy,morph);
  return morph;
}
`;
