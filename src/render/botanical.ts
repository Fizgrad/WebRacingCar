/** The same UVs bend with the two halves of a leaf. Taper the midrib
 * and feather the veins before the blade becomes a few pixels across. */
export const botanicalGLSL = `
vec3 leafSurface(vec3 hue, vec2 coord, vec3 normal, vec3 view, float exposure, float d) {
  float u = coord.x;
  float detail = 1.-smoothstep(1.4,8.,d);
  // A broader base, tapered apex and small staggered teeth. The
  // serrations retire before the leaf itself becomes subpixel.
  float phase = 17.*u+.31*sign(coord.y)+.22*sin(8.*u);
  float teeth = fract(phase)*(1.-smoothstep(.79,1.,fract(phase)));
  float width = 4.*u*(1.-u)*(1.071-.174*u);
  width *= 1.+detail*(.016*sin(17.*u+coord.y)-.046*teeth);
  float v = abs(coord.y)/max(.001,width);
  if (v>1.) discard;
  float aa = .018+.012*d;
  float rib = 1.-smoothstep(.012,.045+aa,abs(coord.y)+.044*u);
  float side = abs(fract(7.8*u-1.29*v-.48*v*v+.051*sin(15.*u))-.5);
  float veins = (1.-smoothstep(.0,.059+aa,side))*(1.-v*v);
  float edge = smoothstep(.82,.99,v);
  float wax = mix(.82,1.07,u)+.051*v;
  hue *= wax*vec3(1.025,.952,1.056);
  hue += (rib*vec3(.081,.088,.031)+veins*vec3(.063,.061,.023))*detail*exposure;
  // A waxy upper face and a slightly lighter, matte underside. Droplets
  // pick up a little skylight even without a direct solar highlight.
  vec3 face = dot(normal,view)<0. ? -normal : normal;
  vec3 axis = normalize(cross(face,abs(face.y)<.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.)));
  face = normalize(face + axis * (.21*coord.y+.048*sin(34.*u)*detail));
  float graze = 1.-clamp(dot(face,view),0.,1.);
  float back = max(0.,dot(-view,sunDir));
  float sheen = max(0.,dot(face,normalize(view+sunDir+vec3(.0001))));
  float gleam = pow(sheen,22.)*(.062+.09*climate.z);
  float cells = texture2D(noiseMap,coord*vec2(.082,.031)).g;
  hue *= 1.+detail*(.163*(cells-.5)-.073*v*v);
  hue += vec3(.034,.032,.008)*edge*exposure*detail;
  if (climate.z>.1 && detail>.0) {
    // Beads stay attached to the blade through wind and camera motion.
    vec2 q = coord*vec2(12.,2.42);
    vec2 jitter = texture2D(noiseMap,(floor(q)+.5)/64.).gb;
    vec2 uv = fract(q)-.5-.39*(jitter-.5);
    float drop = (1.-smoothstep(.077,.151,length(uv)))*smoothstep(.56,.78,jitter.x);
    float bead = 1.-smoothstep(.018,.07,length(uv+vec2(.037,.048)));
    hue += detail*drop*climate.z*(skyColor*(.066+.51*bead)-.26*hue);
  }
  hue += exposure*(sunColor*gleam+skyColor*(.014+.051*climate.z)*graze*graze);
  hue += sunColor*hue*(.19+.77*edge)*back*back*exposure*(1.-climate.z);
  return hue;
}

// Vertical strips of weathered bark split and rejoin up the trunk.
// Sampling in both directions avoids a stretched band on the far side.
vec3 barkSurface(vec3 base, vec3 pos, vec3 axis, vec3 normal, float d) {
  vec2 across = abs(axis.xz);
  float mixX = across.x/max(.001,across.x+across.y);
  vec2 grain = pos.xz*1.13+pos.y*vec2(.041,-.023);
  vec2 knots = texture2D(noiseMap,grain*.33+pos.y*.26).gb;
  grain += .123*(knots-.5);
  vec4 a = texture2D(noiseMap,vec2(grain.x,pos.y*.139));
  vec4 b = texture2D(noiseMap,vec2(grain.y,pos.y*.117));
  vec4 fibre = mix(a,b,mixX);
  float cut = smoothstep(.54,.81,fibre.g);
  float lichen = smoothstep(.51,.74,.63*knots.x+.37*fibre.b);
  float tilt = dot(vec2(a.b,b.b)-.5,sunDir.xz);
  float flake = .87+.23*fibre.r+.14*tilt+.23*(fibre.b-.5);
  float dry = .98-.27*climate.z;
  float damp = (1.-smoothstep(.02,.61,pos.y+fibre.b*.16));
  vec3 bark = base*flake*(1.07-.39*cut)*(dry-.22*damp);
  bark += lichen*vec3(.037,.061,.044)*skyColor*(.7+.3*normal.y);
  return mix(base,bark,1.-smoothstep(12.,36.,d));
}
`;
