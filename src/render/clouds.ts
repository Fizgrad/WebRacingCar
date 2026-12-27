/** Light scattered through successive slices of the same drifting cloud.
 * Project the view and sun rays onto the cloud layers; thin edges transmit
 * warm sunlight while thick cores see mainly scattered skylight. */
export const cloudLightGLSL = `
vec3 lightClouds(vec3 sky, vec3 dir, float glow) {
  if (dir.y < .008) return sky;
  vec2 base = cloudUV(dir);
  vec2 ray = base-wind.xy;
  float evening = 1.-smoothstep(.11,.49,sunDir.y);
  float clear = (1.-.85*climate.z)*smoothstep(.1,.635,climate.x);
  // Thin cirrus at a different altitude, softened towards the horizon.
  vec2 streak = mat2(.8,.6,-.6,.8)*ray*vec2(.86,3.43)+wind.xy*.39;
  vec4 veil = texture2D(noiseMap,streak);
  vec4 curl = texture2D(noiseMap,streak*2.13+.047*veil.gb);
  float high = smoothstep(.453,.748,.66*veil.b+.26*curl.b+.08*curl.g);
  sky = mix(sky,mix(cloud,blush,.75*evening),high*.34*smoothstep(.018,.167,dir.y));

  bool detailed = horizonLimits.z>1.5;
  if (detailed) {
    // Splay the cirrus into finer, curled strands. Drift at one velocity
    // per altitude, so the cloud edge travels with its own highlights.
    vec2 fine = mat2(.91,.415,-.415,.91)*streak*vec2(3.1,4.7)+.126*curl.bg;
    float ice = texture2D(noiseMap,fine).b;
    float strand = smoothstep(.38,.74,.19*veil.g+.33*curl.b+.48*ice);
    sky = mix(sky,cloud,.104*strand*smoothstep(.06,.32,dir.y));
  }
  vec2 sunStep = .009*sunDir.xz/max(.158,sunDir.y);
  vec3 fill = skyColor*vec3(.596,.682,.76);
  vec3 silver = mix(cloud,vec3(1.08,.962,.831),glow*.46);
  if (detailed) {
    float sunward = max(0.,dot(dir,sunDir));
    fill *= vec3(.78,.859,.981);
    // The underside catches warm light when the sun slips below the deck.
    fill = mix(fill,blush,.21*clear*evening*sunward);
    silver = mix(silver,vec3(1.18,.889,.559),.63*evening*clear*smoothstep(-.06,.62,-sunDir.x));
  }
  vec3 scatter = vec3(0.);
  float transmission = 1.;
  for (int i=0; i<14; i++) {
    if (i>=7 && !detailed) break;
    float t = (float(i)+.5)/(detailed ? 14. : 7.);
    vec2 uv = base + (detailed ? .074 : .031)*(t-.42)*ray;
    float body = cloudBank(uv);
    vec4 detail = texture2D(noiseMap,uv*8.97+body*.106+wind.xy*.45);
    float density = body + .157*(detail.b-.5) + .054*(detail.g-.5) + .073*climate.z;
    if (detailed) {
      // Smaller eddies erode the illuminated edge and break the flat
      // base without making the broad cloud pattern boil in motion.
      vec2 q = mat2(.64,.768,-.768,.64)*uv*19.+.086*detail.gb;
      vec4 fluff = texture2D(noiseMap,q);
      vec4 fine = texture2D(noiseMap,q*2.73+.085*fluff.gb);
      density += .077*(fluff.b-.5)+.04*(fine.b-.5)+.025*(fluff.g-.5);
    }
    float cap = .467+.475*(t-.38)*(t-.38);
    float amount = smoothstep(cap,cap+.128,density);
    float absorption = 1.-exp(-(detailed ? .56 : .978)*amount);
    float shade = cloudBank(uv+sunStep*(.42+.52*t))+.062*climate.z;
    float light = exp(-max(0.,shade-.439)*8.*(1.1-t));
    float rim = (1.-amount)*(.15+.59*glow);
    float lit = (.34+.66*light)*(.62+.45*t)+rim;
    if (detailed) {
      float upper = cloudBank(uv+sunStep*1.81);
      float forward = exp(-max(.0,upper-.415)*9.8);
      float transmitted = smoothstep(.0,.89,transmission);
      lit = (.19+.49*light+.32*forward)*(.63+.47*t);
      lit += (.14+.57*glow)*transmitted*(1.-amount);
    }
    vec3 color = mix(fill,silver,clamp(lit,0.,1.));
    color += sunColor*clear*(.055*light+.61*glow*glow*(.63*light+rim));
    scatter += color*transmission*absorption;
    transmission *= 1.-absorption;
  }
  return mix(sky,sky*transmission+scatter,smoothstep(.01,.138,dir.y)*.97);
}
`;
