/** Shared façade detail, from close-up shop houses to riverfront towers.
 * One UV cell per bay. Nearby slabs, air conditioners and canopies project
 * beyond this plane. The same windows remain when those details drop out. */
export const windowsGLSL = `
float windowStrip(float v,float r,float a) {
  return 1.-smoothstep(r-a,r+a,abs(v));
}
vec3 windows(vec2 st,vec3 wall,vec3 N,float d){
  bool grille = st.x < -46.;
  bool balcony = st.x < -30.;
  bool curtain = !balcony && st.x < -21.;
  vec2 grid = vec2(-st.x - (grille ? 48. : balcony ? 32. : curtain ? 22. : 12.),st.y);
  vec2 bay = fract(grid)-.5;
  vec2 cell = floor(grid);
  // Hash the apartment, not a fragment or the changing camera position.
  // Every room keeps the same curtain and lamp when its LOD switches.
  vec3 id = fract(vec3(cell.xy,cell.x+cell.y)*vec3(.1831,.173,.1297) + wall*vec3(2.97,4.717,6.239));
  id += dot(id,id.yzx+17.76);
  float shade = fract((id.x+id.y)*id.z);
  float room = fract((id.y+id.z)*id.x);
  float f = clamp(d*.00042,.005,.16);
  float style = fract(wall.r*9.1+wall.b*6.61);
  float w = curtain ? .443 : balcony ? .442 : .245 + style*.108;
  float h = curtain ? .409 : balcony ? .363 : .253 + (1.-style)*.08;
  float pane = windowStrip(bay.x,w,f)*windowStrip(bay.y-.036,h,f);
  float rail = windowStrip(bay.y+.219,.027,f);
  float rib = windowStrip(bay.x,.018,f);
  if (balcony) {
    rib = max(rib,windowStrip(abs(bay.x)-.237,.013,f));
    rail = max(rail,windowStrip(bay.y-.246,.017,f));
  }
  float bevel = windowStrip(bay.x,w+.019,f)*windowStrip(bay.y+.004,h+.019,f);
  wall *= 1.-.26*bevel;
  vec3 glass = mix(vec3(.103,.171,.198),vec3(.30,.413,.45),shade);
  // Half-drawn curtains and a solid apron below some enclosed balconies.
  float drape = smoothstep(.58,.77,shade)*smoothstep(.58-shade,.67-shade,bay.x);
  glass=mix(glass,mix(vec3(.72,.604,.473),vec3(.621,.749,.719),style),.58*drape);
  if (curtain) {
    glass=mix(vec3(.106,.217,.255),vec3(.329,.521,.633),.37+.48*bay.y+.29*room);
    rail = windowStrip(bay.y+.193,.016,f);
    rib = windowStrip(bay.x,.012,f);
  }
  if (balcony && style<.56) glass=mix(glass,wall*.78,1.-smoothstep(-.18,-.14,bay.y));
  float dusk = 1.-smoothstep(.18,.78,climate.x);
  float threshold = .937-.193*dusk+.128*(1.-smoothstep(.035,.184,climate.x));
  float lit = dusk*smoothstep(threshold-.032,threshold+.022,room);
  float detail = 1.-smoothstep(37.,164.,d);
  vec3 color = mix(wall,glass,pane);
  color = mix(color,vec3(.67,.701,.672),pane*max(rail,rib)*detail*.89);
  if (balcony) {
    float edge = windowStrip(bay.y+.413,.047,f);
    color*=1.-.24*windowStrip(bay.y-.435,.06,f);
    color=mix(color,vec3(.91,.887,.807),edge*.94);
  }
  float direct = max(dot(N,sunDir),0.);
  float foot = .674 + .326*smoothstep(.07,4.29,grid.y);
  float lintel = 1.-.115*smoothstep(.31,.48,bay.y);
  vec3 c = color * (.121 + .752*skyColor + sunColor*(.094 + .624*direct))*foot*lintel;
  vec3 lamp = mix(vec3(1.,.601,.285),vec3(1.,.86,.642),shade);
  lamp = mix(lamp,vec3(.642,.823,.896),smoothstep(.79,.85,shade));
  c=mix(c,lamp,lit*pane*(.72+.28*shade));
  // Projecting security grilles seen throughout the old city. One stack
  // of windows per quad, including horizontal ties and aged steel bars.
  if (grille && d<46.) {
    float pitch=f*14.;
    #ifdef COUNTY_DERIVATIVES
      pitch=max(pitch,9.*fwidth(grid.x));
    #endif
    float bar=windowStrip(fract(14.*bay.x)-.5,.073,pitch);
    bar*=1.-smoothstep(.18,.47,pitch);
    float tie=windowStrip(abs(bay.y)-.226,.014,f);
    float steel=max(bar,tie)*pane*(1.-smoothstep(16.,46.,d));
    vec3 metal=mix(vec3(.47,.332,.224),vec3(.702,.724,.688),shade);
    c=mix(c,metal*(.18+.72*skyColor+.31*sunColor*direct),steel);
  }
  return c;
}
`;
