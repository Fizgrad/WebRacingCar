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
vec3 limestone(vec3 p,vec3 n,float d) {
  float side = n.x*n.x/max(.00001,dot(n.xz,n.xz));
  vec3 w = n*n;
  w = w*w;
  w /= max(.00001,w.x+w.y+w.z);
  vec4 slope = texture2D(noiseMap,p.xz*.00167);
  float dip = p.y+.073*p.x-.106*p.z+5.1*(slope.b-.5);
  vec3 rock = vec3(p.x,dip,p.z);
  vec4 mass = sampleFace(rock,vec2(.0028,.0081),w);
  vec4 crack = sampleFace(p,vec2(.0063,.0019),w);
  // Wide sedimentary benches with splintered lips. Filtering in the
  // distance removes the smallest fissures before they can scintillate.
  rock.y += 1.05*(mass.g-.5)+.314*(crack.g-.5);
  vec4 layer = sampleFace(rock,vec2(.004,.039),w);
  vec4 flakes = sampleFace(rock,vec2(.023,.105),w);
  float bench = .62*mass.g+.38*layer.g;
  float cap = smoothstep(.29,.69,bench+.29*(mass.b-.5));
  float fissure = (1.-smoothstep(.036,.203,abs(crack.g-.47)))*smoothstep(.19,.82,layer.b);
  float seam = smoothstep(.56,.72,layer.g+.14*(flakes.b-.5));
  float capLight = dot(n,sunDir);
  float clear = 1.-smoothstep(98.,486.,d);
  float serration = .19*(flakes.b-.5)+.26*(flakes.g-.5);
  float recess = .31*fissure+.213*seam;
  float vein = .0;
  if (horizonLimits.z>1.5 && d<490.) {
    vec4 chip = sampleFace(rock,vec2(.068,.174),w);
    vec4 grit = sampleFace(rock,vec2(.146,.406),w);
    float fault = 1.-smoothstep(.013,.085,abs(chip.g-.54));
    float quartz = smoothstep(.67,.91,flakes.g+.16*(chip.g-.5));
    vein = (.23*quartz-.168*fault)*clear*(1.-.61*w.y);
    serration += clear*(.21*(grit.g-.5)+.17*(chip.b-.5)+.19*(grit.r-.5));
    recess += clear*(.21*chip.a+.15*grit.a)*(.36+.67*seam);
    recess *= 1.-.52*w.y;
    capLight += clear*dot(vec2(chip.b,flakes.g)-.5,vec2(mix(sunDir.x,sunDir.z,side),sunDir.y));
  }

  vec3 stone = mix(vec3(.277,.294,.283),vec3(.623,.566,.469),.14+.51*cap+.29*mass.b);
  float iron = smoothstep(.57,.784,.58*crack.b+.42*mass.g);
  stone *= mix(vec3(.925,.97,1.042),vec3(1.17,.87,.7),iron);
  // Old reservoir levels leave a pale shelf, with a much darker wet
  // footing. The silt line follows water level, independent of the dip.
  float y = p.y+.48*(flakes.g-.5)+.36*(mass.g-.5);
  float shore = 1.-smoothstep(5.,10.+7.*slope.g,y);
  float wet = 1.-smoothstep(.26,1.54,y);
  float stain = smoothstep(1.2,3.,y)*(1.-smoothstep(3.,4.4,y));
  stone = mix(stone,vec3(.686,.597,.487)*(.84+.25*cap),.87*shore);
  stone *= (1.-.21*stain-.58*wet)*(1.-.245*climate.z);
  if (horizonLimits.z>1.5 && y<6.) {
    vec4 silt = texture2D(noiseMap,p.xz*.072);
    float sediment = shore*w.y*smoothstep(.39,.76,silt.b+.15*(mass.b-.5));
    vec3 sand = vec3(.602,.506,.365)*(.62+.26*silt.r+.31*silt.g);
    stone = mix(stone,sand*(1.-.53*wet),.83*sediment*(1.-smoothstep(4.,6.,y)));
  }
  float cover = smoothstep(.45,.736,.44*mass.g+.36*crack.b+.2*slope.g+.17*n.y-.056);
  float moss = cover*smoothstep(3.,14.,y);
  stone = mix(stone,mix(vec3(.116,.174,.092),vec3(.276,.364,.148),layer.b),.83*moss);
  vec3 fill = (.092+.628*skyColor)*(.83+.22*n.y);
  vec3 key = sunColor*(.087+.62*max(.0,capLight+.117*cap-.19*recess));
  return stone*(fill+key)*max(.28,.77+.32*cap+serration+vein-recess);
}

vec3 cliffCover(vec3 lit,vec3 p,vec3 n,float d) {
  if (horizonLimits.z<.5 || (n.y>.931 && p.y>18.)) return lit;
  vec4 fissure = texture2D(noiseMap,p.xz*.0086+p.y*vec2(.0043,-.0066));
  float bank = 1.-smoothstep(3.6,8.+7.8*fissure.b,p.y);
  float rough = .37*(fissure.b-.5)+.22*(fissure.g-.5);
  float cut = 1.-smoothstep(.48,.87,n.y+rough);
  float amount = max(cut,bank);
  if (amount<.002) return lit;
  return mix(lit,limestone(p,n,d),amount);
}
`;
