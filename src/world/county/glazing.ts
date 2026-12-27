import { cloudGLSL } from "../../render/daylight";

/** Shared by storefronts and the apartment shells. All coordinates are
 * relative to the wall or the pane, never the screen or streaming tile. */
export const glazingGLSL = `
${cloudGLSL}
vec3 reflection(vec3 V,vec3 N,float variance){
  vec3 ray=reflect(-V,N);
  // Small differences in the setting of neighbouring panes catch
  // different slices of the same cloud bank.
  ray.y+=.026*(variance-.5);
  ray=normalize(ray);
  vec2 deck=horizonLimits.z>1.5 ? cloudDeck(cameraPosition+p,ray) : cloudUV(ray);
  float cloud=smoothstep(.46,.61,cloudBank(deck));
  vec3 sky=mix(zenith(ray),.72*haze+.28*sunColor,.74*cloud);
  vec3 ground=vec3(.134,.195,.219)*(.06+skyColor);
  float glint=max(0.,dot(ray,sunDir));
  vec3 light=mix(ground,sky,smoothstep(-.07,.26,ray.y));
  if (horizonLimits.z>1.5) {
    // At street level the pane picks up the dark vegetation band below
    // the sky. Vary the reflected elevation with the world-space ray.
    float ridge=.041+.127*texture2D(noiseMap,ray.xz*.231).b;
    vec3 bank=vec3(.118,.196,.153)*(.15+skyColor)+.081*haze;
    light=mix(mix(ground,bank,smoothstep(-.096,ridge,ray.y)),sky,
              smoothstep(ridge-.052,ridge+.086,ray.y));
    #ifdef OPPOSITE
      if(ray.y>-.41 && abs(N.y)<.5) light=reflectedWall(light,ray);
    #endif
  }
  return light+sunColor*(.14*pow(glint,23.)+.86*pow(glint,452.))*(1.-climate.z);
}

// A ray entering the window hits a side wall, the ceiling, or the back
// of the room. Depth is measured in storeys like the façade grid.
vec3 roomInterior(vec2 at,vec2 slope,float shade,float room,vec3 light,float f,bool shop){
  vec2 limit=(vec2(.485)-sign(slope)*at)/max(abs(slope),vec2(.001));
  float rear=.66+.36*room;
  float depth=min(rear,min(limit.x,limit.y));
  vec2 hit=at+slope*depth;
  float back=smoothstep(rear-.04,rear,min(limit.x,limit.y));
  float ceiling=smoothstep(.44,.482,hit.y);
  float edge=smoothstep(.28,.49,max(abs(hit.x),abs(hit.y)));
  vec3 paint=mix(vec3(.61,.69,.695),vec3(.883,.714,.52),shade);
  vec3 inside=paint*(.33+.29*back+.4*ceiling-.12*edge);
  if(shop) {
    // The low display cases wrap round both sides of the shop.
    float shelf=mix(.94-depth,hit.x,back);
    vec2 tile=vec2(shelf*11.,hit.y*6.);
    vec2 index=floor(tile);
    vec2 uv=fract(tile)-.5;
    float hue=fract(dot(index,vec2(.741,.217))+.37*room);
    float stock=(1.-smoothstep(.39-f*9.,.39+f*9.,abs(uv.x)))*
                (1.-smoothstep(.23-f*4.,.27+f*4.,uv.y));
    vec3 packageColor=mix(vec3(.721,.317,.153),vec3(.295,.562,.556),hue);
    vec3 product=mix(.26*inside,packageColor,stock);
    if (horizonLimits.z>1.5) {
      // Keep shelf edges continuous around the corner. The gaps, lids
      // and price strips all move with the back wall through the glass.
      float variation=fract(dot(index,vec2(.371,.591))+.51*shade);
      float top=.04+.27*variation;
      float cap=1.-smoothstep(.048,.048+f*5.,abs(uv.y-top));
      float label=1.-smoothstep(.075,.075+f*5.,abs(uv.y+.176));
      float faced=stock*(1.-smoothstep(top-.019,top+f*6.,uv.y));
      vec3 box=mix(packageColor,vec3(.94,.872,.737),.44*label+.7*cap);
      float lip=1.-smoothstep(-.43,-.415+f*4.,uv.y);
      product=mix(.36*inside,box,faced);
      product=mix(product,vec3(.548,.443,.313),lip);
      float floorTile=smoothstep(-.49,-.443,hit.y);
      product=mix(.58*inside,product,floorTile);
    }
    float shelves=1.-smoothstep(.12,.12+f,hit.y);
    float detail=1.-smoothstep(.01,.036,f);
    inside=mix(inside,product,shelves*detail);
    float strip=1.-smoothstep(.02,.03+f,abs(depth-.26));
    inside+=ceiling*strip*vec3(1.31,1.28,1.18);
    return inside*light;
  }
  // A simple dark cabinet along the side of the back wall.
  float cabinet=smoothstep(.12,.14,hit.x)*(1.-smoothstep(.14,.17,hit.y));
  inside*=1.-.61*back*cabinet;
  // Fabric drawn a little way behind the frames moves against the jamb
  // as the player passes. Fold frequency fades with projected pixel size.
  float x=at.x+slope.x*.054;
  float curtain=smoothstep(.42-.46*shade-f,.42-.46*shade+f,abs(x+.09*(room-.5)));
  float fold=sin(77.*x+shade*7.)*(1.-smoothstep(.008,.035,f));
  vec3 cloth=mix(vec3(.585,.614,.588),vec3(.81,.69,.521),room);
  if (horizonLimits.z>1.5) {
    // Every other projection sees a partly lowered, slatted blind.
    // It is anchored behind the transom so the slats show parallax.
    float level=shade*.55-.11;
    float trim=at.y+slope.y*.038-level;
    float blind=smoothstep(-f,f,trim)*smoothstep(.71,.78,room);
    float slat=sin(trim*136.)*(1.-smoothstep(.004,.021,f));
    inside=mix(inside,cloth*(.737+.149*slat),blind);
    cloth*=.849+.163*fold+.23*smoothstep(-.379,.24,at.y);
  }
  return mix(inside,cloth*(.81+.144*fold),curtain)*light;
}

vec3 glazedBay(vec3 V,vec3 N,vec3 tangent,vec2 at,vec2 size,float shade,float room,
                float lit,vec3 lamp,float f,float frame,float direct,bool curtain,bool shop){
  float front=max(.034,dot(V,N));
  vec2 slope=-vec2(dot(V,tangent),V.y)/front;
  vec2 inside=size-abs(at+slope*.037);
  float reveal=smoothstep(-f,f,min(inside.x,inside.y));
  float edge=min(size.x-abs(at.x),size.y-abs(at.y));
  float ao=.73+.27*smoothstep(.0,.105,edge);
  vec3 light=mix(.078+.49*skyColor+.155*direct*sunColor,1.67*lamp,lit);
  if (shop) light=.61*skyColor+vec3(.722,.491,.267);
  vec3 interior=roomInterior(at,slope,shade,room,light,f,shop);
  vec3 image=reflection(V,N,room)*mix(vec3(.8,.931,.976),vec3(.975,.988,.99),shade);
  float fresnel=pow(max(0.,1.-front),4.);
  float amount=(curtain ? .57 : .254)+.10*room;
  vec3 glass=mix(interior,image,mix(amount,.95,fresnel));
  vec3 trim=(.48+.23*room)*(.12+.6*skyColor+direct*.5*sunColor);
  glass=mix(.54*trim,glass,reveal);
  // The lip above the glass casts a short shadow into the reveal.
  glass*=ao*(1.-.24*smoothstep(size.y-.101,size.y,at.y));
  if (horizonLimits.z>1.5) {
    float shadow=1.-smoothstep(.012,.053+f,edge);
    float seal=1.-smoothstep(.012,.029+f,edge);
    float shadeEdge=1.-smoothstep(size.y-.207,size.y,at.y);
    vec4 streak=texture2D(noiseMap,at*vec2(.838,.092)+room);
    float film=smoothstep(.593,.821,.74*streak.g+.26*streak.b);
    float reflectance=.124+.084*room+.084*climate.z;
    glass=mix(glass,image,reflectance*(.65+.35*shadeEdge));
    glass*=1.-.3*shadow-.38*seal-.08*film;
    // Cold light at the upward facing lip of each brushed metal bar.
    float lip=smoothstep(.12,.45,frame)*(1.-smoothstep(.53,.89,frame));
    trim=trim*(.69+.385*shadeEdge)+skyColor*(.163*fresnel+.292*lip);
    trim+=.37*sunColor*pow(max(0.,dot(reflect(-V,N),sunDir)),52.);
    if (shop) glass+=vec3(.72,.53,.31)*.056*smoothstep(.72,.98,at.y+.69);
  }
  return mix(glass,trim,max(frame,1.-smoothstep(.016-f,.016+f,edge)));
}
`;
