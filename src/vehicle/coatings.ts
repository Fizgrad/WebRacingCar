// Dimensions and gradients are measured in the local panel frame. The
// wheel frame rotates too, so none of this grain slides as the car moves.
export const coatingsGLSL = `
vec3 planes(vec3 n) {
  vec3 w = n*n;
  w *= w;
  return w / max(.001,w.x+w.y+w.z);
}

vec3 fleck(vec3 p, vec3 w) {
  #ifdef MOVING_CLOUDS
    return texture2D(noiseMap,p.zy).rgb*w.x
         + texture2D(noiseMap,p.xz).rgb*w.y
         + texture2D(noiseMap,p.xy).rgb*w.z - .5;
  #else
    return vec3(0.);
  #endif
}

// A shallow resin top coat over alternating diagonal bundles of fibre.
// Average the weave to satin graphite as soon as it becomes subpixel.
float twill(vec2 q) {
  vec2 p = vec2(q.x+q.y,q.x-q.y)*144.;
  float pick = mod(floor(p.x)+floor(p.y),4.);
  return pick<2. ? .73-.27*cos(6.283*p.y) : -.32+.32*cos(6.283*p.x);
}
float weave(vec3 p, vec3 w, float size) {
  float fade = 1.-smoothstep(.0008,.0037,size);
  return (twill(p.zy)*w.x+twill(p.xz)*w.y+twill(p.xy)*w.z-.205)*fade;
}

// Droplet normal and coverage from a jittered grid. Use the footprint
// before rounding UVs so neighbouring drops never share a derivative.
vec3 beadAt(vec2 uv, float width, float stretch) {
  vec3 k = fract(floor(uv).xyx*vec3(.1031,.1030,.0973));
  k += dot(k,k.yzx+33.33);
  vec3 cell = fract((k.xxy+k.yzz)*k.zyx);
  vec2 offset = fract(uv)-.5-(cell.xy-.5)*.59;
  float radius = .044+.144*cell.z*cell.z;
  offset.y *= stretch;
  float d = length(offset);
  float edge = max(.012,width*.45);
  float cover = (1.-smoothstep(radius-edge,radius+edge,d))
              * (1.-smoothstep(.8*radius,2.65*radius,width));
  return vec3(offset/max(radius,d),1.)*cover;
}

vec4 waterFilm(vec3 p, vec3 w, float pixel) {
  vec3 x = beadAt(p.zy,pixel,.81);
  vec3 y = beadAt(p.xz+8.1,pixel,1.);
  vec3 z = beadAt(p.xy-5.4,pixel,.81);
  return vec4(0.,x.yxz)*w.x + vec4(y.x,0.,y.yz)*w.y + vec4(z.xy,0.,z.z)*w.z;
}

#if defined(TINTED_GLASS) && defined(MOVING_CLOUDS)
// A few larger droplets collect the smaller beads as they descend.
// Work in UVs of each pane so the streaks stay on the curved glass.
vec4 runoff(vec4 film, float pixel) {
  vec2 uv = vSurface.xy;
  bool side = vSurface.b<.5;
  float lane = uv.x*23.;
  float seed = fract((floor(lane)+vSurface.b*8.+sign(vLocal.x)*.7)*.618034);
  float t = fract(seed*19.+wind.z*(.055+.052*seed));
  float head = 1.23-1.63*t;
  float drift = .065*sin(uv.y*12.+seed*86.)+.015*sin(uv.y*41.+seed*32.);
  float across = fract(lane)-.218-.58*seed+drift;
  float width = .039+.043*seed;
  vec2 d = vec2(across,(uv.y-head)*(side ? 2.8 : 6.4))/width;
  float fade = 1.-smoothstep(.002,.006,pixel);
  float drop = (1.-smoothstep(.61,1.26,length(d)))*fade;
  float trace = (1.-smoothstep(.047,.19,uv.y-head))*step(head,uv.y)
              * (1.-smoothstep(.18,.91,abs(d.x)))*fade;
  film *= 1.-max(drop,trace);
  vec2 slope = d*drop+vec2(d.x,0.)*.46*trace;
  vec3 tangent = side ? vec3(0.,slope.y,slope.x)
                      : vec3(slope.x,.47*slope.y,(vSurface.b<1.5 ? -.91 : .91)*slope.y);
  return film + vec4(tangent,max(drop,.18*trace));
}
#endif

// Concentrically brushed rotors shine across the grooves. Local radial
// directions turn with the wheel but the fan of light stays in the sun.
vec3 rotor(vec3 base, vec3 env, vec3 illumination, vec3 view, float pixel) {
  float radius = length(vLocal.yz);
  vec2 dir = vLocal.yz/max(.001,radius);
  vec3 tangent = mat3(world)*vec3(0.,dir.y,-dir.x);
  float sheen = dot(tangent,view+sunDir);
  float fan = exp(-6.7*sheen*sheen);
  float brush = sin(radius*2044.)*(1.-smoothstep(.00054,.00159,pixel));
  float wear = cos(radius*541.)*(1.-smoothstep(.002,.0059,pixel));
  vec3 dust = fleck(vec3(radius*2.4,.41,.15),vec3(0.,0.,1.));
  float finish = .82+.06*brush+.085*wear+.29*dust.r-.094*dust.g;
  vec3 metal = base*finish*(.26+illumination*.78);
  metal += env*(.074+.21*fan)+sunColor*(.15+.039*wear)*fan;
  return metal;
}

#ifdef TINTED_GLASS
// The first two channels are panel UVs, the third identifies the pane.
vec3 laminate(vec3 tint, float pixel, inout float alpha) {
  vec2 uv = vSurface.xy;
  bool side = vSurface.b<.5;
  bool rear = vSurface.b>1.5;
  float top = 1.-uv.y;
  float edge = min(top,uv.y);
  if (!side) {
    float post = rear ? (aero.y>.82 ? .083 : .107) : .043;
    edge = min(edge,.059+1.81*(min(uv.x,1.-uv.x)-post));
  }
  float black = 1.-smoothstep(.067,.073,edge);
  float dots = 1.-smoothstep(.072,.098,edge);
  vec2 grid = uv*vec2(side ? 306. : 242.,side ? 59. : 131.);
  grid.x += .5*mod(floor(grid.y),2.);
  float spot = 1.-smoothstep(.09,.41,length(fract(grid)-.5));
  dots *= mix(.21,spot,1.-smoothstep(.001,.003,pixel));
  float mask = mix(dots,1.,black);
  alpha += (1.-alpha)*mask;
  tint *= 1.-.26*smoothstep(.76,.969,uv.y);
  if (rear) {
    float stripe = abs(fract(uv.y*13.+.5)-.5);
    float width = max(.008,pixel*7.);
    float wire = (1.-smoothstep(.0,width+.012,stripe))*min(1.,.016/width);
    tint = mix(tint,vec3(.658,.422,.266),.52*wire*(1.-smoothstep(.83,.92,uv.y)));
  }
  return mix(tint,tint*.3+vec3(.009,.012,.017),mask);
}
#endif
`;
