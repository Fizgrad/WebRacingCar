/** Beds of tilted limestone continue from the rock cuts to the drawdown
 * zone by the reservoir. The height of a seam depends only on the world
 * position. Keep projections separate until after sampling, even on bends. */
export const limestoneGLSL = `
vec4 sampleFace(vec3 p, vec2 scale,vec3 w) {
  vec4 wall = w.z*texture2D(noiseMap,p.xy*scale)
            + w.x*texture2D(noiseMap,p.zy*scale+vec2(.21,.47));
  // The top of a bench needs a horizontal projection. Stretching a
  // vertical seam across the whole shelf looks like a black scratch.
  vec2 shelf = mat2(.78,.626,-.626,.78)*p.xz*sqrt(scale.x*scale.y);
  return wall+w.y*texture2D(noiseMap,shelf);
}

// A fracture network, in metres. The two closest centres give each
// slab its own exposed face, a chipped edge and a dark recess. Lighting
// follows the shoulder of each fracture.
vec4 jointFace(vec2 p,vec2 light,float pitch) {
  vec2 cell = floor(p), local = fract(p);
  vec2 v = vec2(0.), tilt = vec2(0.);
  float near = 8., next = 8.;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
    vec2 k = vec2(float(i),float(j));
    vec3 seed = fract((cell+k).xyx*vec3(.173,.219,.2987));
    seed += dot(seed,seed.yzx+17.19);
    vec2 q = fract((seed.xx+seed.yz)*seed.zy)-.5;
    vec2 d = local-(k+.5+.843*q);
    float h = dot(d,d);
    if (h<near) {
      next = near;
      near = h;
      v = d;
      tilt = q;
    } else next = min(next,h);
  }
  float gap = next-near;
  // Filter subpixel cracks. In WebGL 1 use the distance and bed scale
  // since some passes do not enable OES_standard_derivatives.
  #ifdef WEBGL2
    float blur = min(.5,.6*length(fwidth(p)));
  #else
    float blur = min(.5,pitch);
  #endif
  float crack = (1.-smoothstep(.007-blur,.075+blur,gap))*.089/(.089+blur);
  float ridge = 1.-smoothstep(.026,.32+blur,gap);
  float edge = smoothstep(0.,.025+blur,gap)*(1.-smoothstep(.23,.5,blur));
  float lip = dot(light,v)*ridge;
  float face = .23*dot(tilt,light)+.21*tilt.x+.11*tilt.y;
  float facet = (face+.77*lip)*edge-.11*ridge;
  // Flat chips in the drawdown zone have a smaller footprint than
  // their parent slab. Keep a little wet silt between their edges.
  float chip = (1.-smoothstep(.07,.188,near-.2*tilt.x))*smoothstep(.01,.116,gap);
  return vec4(facet,crack,.5+edge*tilt.y,chip*(1.-smoothstep(.12,.5,blur)));
}

// Use the same tilted beds on the scree, the terrain and its reflection.
vec3 joints(vec3 p,vec3 w,float pitch) {
  vec3 z = jointFace(p.xy,sunDir.xy,pitch).xyz;
  vec3 x = jointFace(p.zy+vec2(17.35,-1.14),sunDir.zy,pitch).xyz;
  vec3 y = jointFace(p.xz+vec2(.12,21.44),sunDir.xz,pitch).xyz;
  return w.x*x+w.y*y+w.z*z;
}

vec3 limestone(vec3 p,vec3 n,float d) {
  vec3 w = n*n;
  w *= w;
  w /= max(.00001,w.x+w.y+w.z);
  vec4 slope = texture2D(noiseMap,p.xz*.00167);
  float dip = p.y+.073*p.x-.106*p.z+5.1*(slope.b-.5);
  vec3 rock = vec3(p.x,dip,p.z);
  vec4 mass = sampleFace(rock,vec2(.0028,.0081),w);
  vec4 crack = sampleFace(p,vec2(.0063,.0019),w);
  // A constant warp in world space keeps cracks in register where
  // triplanar weights or terrain normals change.
  vec2 strike = p.xz+dip*vec2(.25,-.64);
  vec4 fold = texture2D(noiseMap,strike*.00394);
  rock.y += 1.12*(fold.g-.5)+1.78*(fold.b-.5);
  vec4 layer = sampleFace(rock,vec2(.005,.029),w);
  vec4 flakes = sampleFace(rock,vec2(.032,.098),w);
  float bench = .55*mass.g+.45*layer.g+.18*(mass.b-.5);
  float cap = smoothstep(.26,.71,bench);
  float seam = smoothstep(.56,.81,layer.g+.14*(flakes.b-.5));
  float light = dot(n,sunDir);
  float stripe = abs(layer.g-.557+.126*(flakes.b-.5));
  float lip = (1.-smoothstep(.013,.075,stripe))*smoothstep(.29,.72,mass.g);
  float fault = (1.-smoothstep(.026,.144,abs(crack.g-.49+.172*(layer.g-.5))))*smoothstep(.25,.69,flakes.b);
  float relief = .14*(flakes.b-.5)+.23*(flakes.g-.5);
  float recess = .12*seam+.174*lip+.241*fault;
  float slab = .5, mineral = .0;
  vec4 chip = vec4(.5);
  float range = 1.-smoothstep(158.,448.,d);
  if (range>0.) {
    // Offset the fractures on either side of the thinner beds. The
    // warped coordinates belong to the hillside, independent of the eye.
    vec4 offset = texture2D(noiseMap,(p.xz+dip*vec2(-.91,.58))*.017);
    vec4 warp = texture2D(noiseMap,strike*.043);
    vec3 beds = rock+vec3(2.72,.86,3.23)*(fold.gbg-.5)
                 +vec3(.87,.274,.39)*(offset.gbg-.5)
                 +vec3(.11,.119,.16)*(warp.ggb-.5);
    vec3 slabFace = joints(beds*vec3(.137,.424,.137),w,.00046*d);
    float scar = .43*mass.b+.36*layer.b+.21*crack.g;
    float veil = smoothstep(.28,.68,scar+.27*(flakes.g-.5));
    float raw = range*(.117+.91*veil)*smoothstep(-2.,10.,p.y);
    slab += (slabFace.z-.5)*raw;
    recess += .42*slabFace.y*raw;
    relief += .93*raw*slabFace.x;
    light += .33*raw*slabFace.x;
    chip = sampleFace(rock,vec2(.086,.135),w);
    float flake = 1.-smoothstep(.019,.075,abs(chip.g-.56));
    mineral = .097*range*(flake+.31*chip.r);
    relief += range*(.25*(chip.g-.5)+.152*(chip.b-.5)-.187*chip.a);
    // Splinters cross the lips of the larger slabs.
    if (horizonLimits.z>1.5 && d<184.) {
      float near = 1.-smoothstep(62.,184.,d);
      vec4 grit = sampleFace(rock,vec2(.182,.388),w);
      vec3 unit = rock+vec3(.73,.126,.36)*(warp.bgg-.5)+vec3(.83,.28,.13)*(offset.gbg-.5);
      vec3 split = joints(unit*vec3(.491,1.238,.491),w,.00134*d);
      float scale = near*(.21+.73*smoothstep(.27,.733,flakes.b+.103*chip.g));
      relief += scale*.83*split.x+near*(.31*(grit.g-.5)+.19*(chip.r-.5)+.21*(grit.r-.5));
      recess += scale*(.29*split.y+.17*grit.a);
      light += .32*scale*split.x;
    }
  }
  vec3 stone = mix(vec3(.292,.303,.312),vec3(.633,.577,.494),.10+.37*cap+.18*mass.b+.287*slab);
  float iron = smoothstep(.51,.78,.44*crack.b+.28*mass.g+.28*slab);
  stone *= mix(vec3(.943,.991,1.04),vec3(1.23,.847,.668),iron);
  // Waterlines are horizontal even where the exposed rock dips.
  float y = p.y+.37*(flakes.g-.5)+.34*(mass.g-.5)+.089*(chip.g-.5)*range;
  float shore = 1.-smoothstep(5.,10.+7.*slope.g,y);
  float wet = 1.-smoothstep(.18,1.17,y);
  float stain = smoothstep(.92,1.67,y)*(1.-smoothstep(2.16,3.,y));
  stone = mix(stone,vec3(.703,.617,.505)*(.85+.223*slab),.86*shore);
  float tide = smoothstep(2.38,2.88,y)*(1.-smoothstep(3.,4.13,y));
  relief += .149*tide*(1.-stain);
  if (horizonLimits.z>1.5 && y<9. && d<135.) {
    float near = (1.-smoothstep(4.,9.,y))*(1.-smoothstep(56.,135.,d));
    vec4 silt = texture2D(noiseMap,p.xz*.05);
    float sediment = near*smoothstep(.338,.94,n.y+.19*(silt.b-.5));
    vec3 sand = vec3(.627,.511,.375)*(.69+.28*silt.r+.29*silt.g);
    stone = mix(stone,sand,.82*sediment);
    relief *= 1.-.51*sediment;
    recess *= 1.-.53*sediment;
    float beach = near*smoothstep(.34,.64,silt.b+.23*(crack.b-.5)+.139*(chip.g-.5));
    mat2 turn = mat2(.68,.73,-.73,.68);
    vec2 shingle = turn*p.xz*vec2(5.87,7.13);
    vec4 cobble = jointFace(shingle+.63*silt.gb,turn*sunDir.xz,.008*d);
    relief += beach*cobble.w*(.12+1.25*cobble.x+.51*(cobble.z-.5));
    // Shallow contact shadow in the grit around each embedded chip.
    float rim = cobble.w*(1.-cobble.w);
    recess += beach*(.094*cobble.y+.57*rim);
  }
  // Moss gathers on the gentler steps above the flood marks.
  float cover = .34*mass.g+.29*crack.b+.168*slope.g+.088*slab+.188*n.y;
  cover = smoothstep(.489,.699,cover+.21*(flakes.b-.5)+.129*(chip.g-.5)*range);
  float moss = cover*smoothstep(3.,14.,y);
  stone = mix(stone,mix(vec3(.109,.193,.091),vec3(.261,.322,.173),layer.b),.88*moss);
  stone *= (1.-.155*stain-.41*wet)*(1.-.245*climate.z);
  vec3 fill = (.122+.692*skyColor)*(.82+.18*n.y);
  vec3 key = sunColor*(.081+.58*max(.0,light+.07*cap-.163*recess));
  return stone*(fill+key)*clamp(.872+.23*cap+relief+mineral-recess,.26,1.58);
}

vec3 cliffCover(vec3 lit,vec3 p,vec3 n,float d) {
  if (n.y>.931 && p.y>18.) return lit;
  vec4 fissure = texture2D(noiseMap,p.xz*.0086+p.y*vec2(.0043,-.0066));
  float bank = 1.-smoothstep(3.6,8.+7.8*fissure.b,p.y);
  float rough = .37*(fissure.b-.5)+.22*(fissure.g-.5);
  // Taper the last outcrops before the flat-ground fast path.
  float cut = (1.-smoothstep(.49,.87,n.y+rough))*(1.-smoothstep(.84,.931,n.y));
  float amount = max(cut,bank);
  if (amount<.002) return lit;
  if (horizonLimits.z<.5) {
    // The low preset still needs a side projection on road cuts.
    // Avoid stretching the ground texture up vertical faces.
    vec3 bed = vec3(p.x,p.y+.073*p.x-.106*p.z,p.z);
    vec4 layer = sampleFace(bed,vec2(.005,.029),n*n);
    vec4 flake = sampleFace(bed,vec2(.024,.073),n*n);
    float ridge = .37*layer.b+.36*layer.g+.27*flake.g;
    vec3 stone = mix(vec3(.215,.232,.203),vec3(.554,.545,.5),ridge);
    stone = mix(stone,vec3(.62,.526,.412)*(.71+.48*ridge),bank);
    stone *= (.13+.53*skyColor+sunColor*(.093+.53*max(.0,dot(n,sunDir))));
    stone *= (.71+.29*smoothstep(.1,1.1,p.y))*(1.-.22*climate.z);
    return mix(lit,stone,amount);
  }
  return mix(lit,limestone(p,n,d),amount);
}
`;
