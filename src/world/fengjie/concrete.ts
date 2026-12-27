// The bridge mesh uses its own metre grid with +Z along the deck. Retain
// the formwork pattern at corners, including the wrapped octagonal shafts.
export const concreteGLSL = `
vec3 castConcrete(vec3 color,vec3 view,vec3 normal,vec2 uv,float elevation,float dist) {
  vec4 pores=texture2D(noiseMap,uv*.46);
  vec4 grain=texture2D(noiseMap,uv*.089);
  vec4 flow=texture2D(noiseMap,uv*vec2(.187,.006)+grain.b*.0027);
  vec4 stains=texture2D(noiseMap,uv*vec2(.024,.0049));
  float close=1.-smoothstep(27.,146.,dist);
  float vertical=1.-smoothstep(.49,.87,abs(normal.y));
  float rain=smoothstep(.413,.778,.34*stains.b+.3*flow.g+.36*flow.b)*vertical;
  float damp=1.-smoothstep(.46,4.4,elevation+.9*(stains.g-.5));
  float tide=1.-smoothstep(.076,.264,abs(elevation-1.73+.078*grain.b));
  float fleck=smoothstep(.52,.91,.71*pores.a+.29*pores.g);
  float mortar=.966+.128*(stains.b-.5)+.097*(grain.b-.5)+.134*(pores.r-.5);
  vec3 base=color*(mortar-.129*rain-.16*fleck);
  base*=1.-damp*vec3(.37,.31,.41)-.088*tide;
  base*=1.-.13*climate.z*(.63+.37*rain);
  // Shallow pour joints and a pair of recessed tie holes on each sheet.
  // Low-pass the edges as their width shrinks below one screen pixel.
  if (dist<146.) {
    vec2 dims=vec2(2.44,1.22);
    vec2 form=uv/dims;
    vec2 at=fract(form)-.5;
    vec2 edge=(.5-abs(at))*dims;
    float pitch=.0012*dist;
    #ifdef BRIDGE_DERIVATIVES
      pitch=max(pitch,.63*max(fwidth(uv.x),fwidth(uv.y)));
    #endif
    float seam=min(edge.x,edge.y);
    float joint=(1.-smoothstep(.002,.014+pitch,seam))*.021/(.021+pitch);
    float radius=length((abs(at)-vec2(.328,.29))*dims);
    float hole=(1.-smoothstep(.011,.028+pitch,radius))*.038/(.038+pitch);
    float variation=texture2D(noiseMap,floor(form)*.181,-11.).r-.5;
    base*=1.+close*(.077*variation-.273*joint-.39*hole*vertical);
  }
  vec3 bounce=reflect(-view,normal);
  float lobe=pow(max(0.,dot(bounce,sunDir)),23.);
  float fresnel=pow(clamp(1.-dot(view,normal),0.,1.),3.);
  base+=sunColor*(.043+.082*climate.z)*lobe;
  base+=zenith(bounce)*(.022+.082*climate.z)*fresnel;
  return base*(.758+.3*max(0.,dot(normal,sunDir))+.13*normal.y);
}
`;
