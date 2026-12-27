/** Both passes see the same tree. UV stores the altitude of the foot and
 * height of the tree, UV2 selects a spray or a piece of solid wood. */
export const groveVertexGLSL = `
attribute vec2 uv, uv2;
varying vec2 branchUV;
varying float canopyLayer;
vec2 branchWind(vec3 point, float seconds) {
  branchUV = uv2;
  canopyLayer = color.a;
  float branch = smoothstep(.24,1.,(position.y-uv.x)/uv.y);
  float gust = sin(point.x*.083+seconds*.85)+.54*sin(point.z*.162+seconds*1.43);
  return vec2(.019,.009)*uv.y*branch*gust;
}
`;

export const groveFragmentGLSL = `
varying vec2 branchUV;
varying float canopyLayer;
uniform sampler2D branches, leafSpray;
// The tile manager checks the nearest edge every 14 m. Allow for crowns
// straddling that edge and for queued generation. Only the extra branches
// fade here. The main silhouette stays identical across all three meshes.
float groveOpacity(float range) {
  float opacity = 1.-smoothstep(horizonLimits.y-114.,horizonLimits.y,range);
  if (canopyLayer>.5) {
    float end = canopyLayer>1.5 ? 70.+18.*horizonLimits.z : 166.+37.*horizonLimits.z;
    opacity *= 1.-smoothstep(.57*end,end,range);
  }
  if (opacity<=.001) discard;
  return opacity;
}
vec3 branchTexture(float d,inout float opacity) {
  vec4 spray = texture2D(branches,branchUV);
  if (horizonLimits.z>1.5) {
    vec4 small = texture2D(leafSpray,branchUV*2.);
    float detail = 1.-smoothstep(156.,305.,d);
    spray = mix(spray,small,detail*.69);
  }
  if (spray.a<=.38) discard;
  opacity *= smoothstep(.38,.78,spray.a);
  if (opacity<=.001) discard;
  // Mips mix the empty border into the stored slopes.
  return spray.rgb/spray.a;
}
`;
