/** The river and the main view use the same opaque leaf cutout. */
const groveVaryings = `
varying vec2 branchUV;
varying vec3 treeLocal;
varying float branchCover;
`;

// UV stores foot altitude and height, UV2 selects a spray, UV3 stores
// the trunk position relative to the tile. Never measure from a leaf:
// it can be several metres closer to the camera than its own trunk.
export const groveVertexGLSL = `
attribute vec2 uv, uv2, uv3;
uniform vec3 horizonLimits;
${groveVaryings}
vec2 branchWind(vec3 point, vec2 tileOrigin, float seconds) {
  branchUV = uv2;
  treeLocal = (position-vec3(uv3.x,uv.x,uv3.y))/uv.y;
  float range = length(tileOrigin+uv3);
  float amount = 1.-smoothstep(horizonLimits.y-114.,horizonLimits.y,range);
  // Retire extra branches before the tile drops to a simpler mesh.
  if (color.a>.5) {
    float end = color.a>1.5 ? 70.+18.*horizonLimits.z : 166.+37.*horizonLimits.z;
    amount *= 1.-smoothstep(.57*end,end,range);
  }
  // Stagger trees across the fade band without splitting a single tree.
  float seed = fract(uv.y*1.639+dot(uv3,vec2(.071,.119)));
  branchCover = (amount-.26*seed)/.74;

  float sway = smoothstep(.24,1.,treeLocal.y);
  float gust = sin(point.x*.083+seconds*.85)+.54*sin(point.z*.162+seconds*1.43);
  return vec2(.019,.009)*uv.y*sway*gust;
}
`;

export const groveFragmentGLSL = `
${groveVaryings}
uniform sampler2D branches, leafSpray;
vec3 branchTexture(float d) {
  if (branchUV.x<0.) {
    // Keep the top of the stem inside the remaining spray at the fork.
    if (branchCover<.062 || treeLocal.y>.37+branchCover) discard;
    return vec3(0.);
  }
  if (branchCover<=0.) discard;
  vec4 spray = texture2D(branches,branchUV);
  if (horizonLimits.z>1.5) {
    vec4 small = texture2D(leafSpray,branchUV*2.);
    float detail = 1.-smoothstep(156.,305.,d);
    spray = mix(spray,small,detail*.69);
  }
  if (spray.a<=.535) discard;
  // Thin the outer shoots towards the main fork. The mask follows
  // actual branches instead of a screen-space dot pattern.
  if (branchCover<1.) {
    float radius = length(vec3(treeLocal.xz,.65*(treeLocal.y-.41)));
    vec2 uv = fract(branchUV*2.)-.5;
    float tip = 1.+.53*(.74-spray.b)+.32*dot(uv,uv);
    if (radius*tip > branchCover*(1.17+.33*branchCover*branchCover)) discard;
  }
  // Mips mix the empty border into the stored slopes.
  return spray.rgb/spray.a;
}
`;
