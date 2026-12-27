import { masonryGLSL } from "./masonry";
import { glazingGLSL } from "./glazing";
/** Shared façade detail, from close-up shop houses to riverfront towers.
 * One UV cell per bay. Nearby slabs, air conditioners and canopies project
 * beyond this plane. The same windows remain when those details drop out. */
export const windowsGLSL = `
${glazingGLSL}
${masonryGLSL}
float windowStrip(float v,float r,float a) {
  return 1.-smoothstep(r-a,r+a,abs(v));
}
vec3 windows(vec2 st,vec4 dye,vec3 rawNormal,vec3 toEye){
  vec3 wall=dye.rgb;
  float d = length(toEye);
  vec3 V=toEye/d;
  vec3 N=normalize(rawNormal);
  // The bay UV always runs from the first vertex to the second. Preserve
  // its handedness before orienting the surface towards the viewer.
  vec3 tangent=vec3(N.z,0.,-N.x);
  if (dot(N,V)<0.) N=-N;
  bool grille = st.x < -46.;
  bool shop = !grille && st.x < -41.;
  bool balcony = st.x < -30.;
  bool curtain = !balcony && st.x < -21.;
  vec2 grid = vec2(-st.x - (grille ? 48. : shop ? 42. : balcony ? 32. : curtain ? 22. : 12.),st.y);
  vec2 bay = fract(grid)-.5;
  vec2 cell = floor(grid);
  // Hash the apartment, not a fragment or the changing camera position.
  // Every room keeps the same curtain and lamp when its LOD switches.
  vec3 id = fract(vec3(cell.xy,cell.x+cell.y)*vec3(.1831,.173,.1297) + wall*vec3(2.97,4.717,6.239));
  id += dot(id,id.yzx+17.76);
  float shade = fract((id.x+id.y)*id.z);
  float room = fract((id.y+id.z)*id.x);
  float f = clamp(d*.00042,.005,.16);
  vec2 pixel=vec2(f);
  #ifdef COUNTY_DERIVATIVES
    pixel=fwidth(grid);
    if(horizonLimits.z>1.5) f=clamp(.65*max(pixel.x,pixel.y),.0018,.16);
  #endif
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
  if (horizonLimits.z>.5 && d<216.) {
    float strength=(1.-smoothstep(82.,216.,d))*(horizonLimits.z>1.5 ? 1. : .55);
    // Greying render below ledges and water staining beneath the jambs.
    float stain=texture2D(noiseMap,grid*vec2(.49,.038)).b;
    float drain=windowStrip(abs(bay.x)-w,.04,f)*(1.-smoothstep(-.38,-.17,bay.y));
    float leak=drain*smoothstep(-.5,-.435,bay.y);
    float top=windowStrip(bay.y-.42,.093,.056);
    vec3 masonry=wall*(.945+.19*(stain-.5)-.17*leak-.171*top);
    masonry*=.105+.656*skyColor+sunColor*(.048+.705*direct);
    if (horizonLimits.z>1.5) {
      masonry=wallFinish(masonry,grid,pixel,V,N,dye.a,w);
      // The lower soffit cuts skylight before the glass, while the
      // opposite edge sees a warm shaft of direct sun.
      float returnEdge=windowStrip(abs(bay.x)-w-.012,.012,f);
      float edgeSun=dot(tangent,sunDir)*sign(bay.x);
      masonry*=1.+returnEdge*.216*edgeSun*direct;
    }
    vec3 glazing=glazedBay(V,N,tangent,bay-vec2(0.,.036),vec2(w,h),shade,room,
                          lit,lamp,f,max(rail,rib),direct,curtain,shop);
    if (balcony && style<.56) glazing=mix(.73*masonry,glazing,smoothstep(-.18,-.14,bay.y));
    vec3 facade=mix(masonry,glazing,pane);
    if (balcony) facade=mix(facade,1.11*masonry,windowStrip(bay.y+.413,.047,f));
    c=mix(c,facade*mix(foot,1.,shop ? pane : lit*pane),strength);
  }
  // Projecting security grilles seen throughout the old city. One stack
  // of windows per quad, including horizontal ties and aged steel bars.
  if (grille && d<46.) {
    float pitch=max(f*14.,9.*pixel.x);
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
