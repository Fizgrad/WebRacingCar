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

  vec2 sunStep = .009*sunDir.xz/max(.158,sunDir.y);
  vec3 fill = skyColor*vec3(.596,.682,.76);
  vec3 silver = mix(cloud,vec3(1.08,.962,.831),glow*.46);
  vec3 scatter = vec3(0.);
  float transmission = 1.;
  for (int i=0; i<7; i++) {
    float t = (float(i)+.5)/7.;
    vec2 uv = base + .031*(t-.42)*ray;
    float body = cloudBank(uv);
    vec4 detail = texture2D(noiseMap,uv*8.97+body*.106+wind.xy*.45);
    float density = body + .157*(detail.b-.5) + .054*(detail.g-.5) + .073*climate.z;
    float cap = .467+.475*(t-.38)*(t-.38);
    float amount = smoothstep(cap,cap+.128,density);
    float absorption = 1.-exp(-.978*amount);
    float shade = cloudBank(uv+sunStep*(.42+.52*t))+.062*climate.z;
    float light = exp(-max(0.,shade-.439)*8.*(1.1-t));
    float rim = (1.-amount)*(.15+.59*glow);
    float lit = (.34+.66*light)*(.62+.45*t)+rim;
    vec3 color = mix(fill,silver,clamp(lit,0.,1.));
    color += sunColor*clear*(.055*light+.61*glow*glow*(.63*light+rim));
    scatter += color*transmission*absorption;
    transmission *= 1.-absorption;
  }
  return mix(sky,sky*transmission+scatter,smoothstep(.01,.138,dir.y)*.97);
}
`;
