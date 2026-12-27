// The same sky, rough ground and warm key appear on zinc, stainless steel
// and painted handrails. Work in object metres, including moving parts.
export const coatingsGLSL = `
vec3 metalCoat(vec3 color,vec3 pigment,vec3 V,vec3 N,vec2 uv,float dist) {
  float close=1.-smoothstep(16.,76.,dist);
  vec4 level=texture2D(noiseMap,uv*vec2(.071,.024));
  vec4 drawn=texture2D(noiseMap,uv*vec2(.084,1.07));
  float painted=smoothstep(.074,.31,max(max(pigment.r,pigment.g),pigment.b)-
                                  min(min(pigment.r,pigment.g),pigment.b));
  vec3 r=reflect(-V,N);
  float grazing=pow(clamp(1.-dot(V,N),0.,1.),3.);
  float sun=max(0.,dot(r,sunDir));
  float polish=clamp(.43+.47*level.b-.45*painted+.27*climate.z,0.,1.);
  float scratch=close*(drawn.g-.5);
  float specular=.25*pow(sun,12.)+(.36+.58*polish)*pow(sun,47.+97.*polish);
  // Cylindrical tubes reflect a band of sky at the upper edge, a much
  // darker bank at the horizon, then the road below.
  float height=r.y+scratch*.037;
  vec3 bank=skyColor*vec3(.165,.205,.161);
  vec3 street=skyColor*vec3(.367,.341,.311);
  vec3 source=mix(street,bank,smoothstep(-.28,-.02,height));
  source=mix(source,zenith(r),smoothstep(.018,.206,height));
  float reflectance=.164+.249*polish+.236*grazing;
  vec3 metal=mix(color,source*(.38+.67*pigment),reflectance);
  vec3 lacquer=color*(.919+.098*level.b)+source*(.037+.154*grazing);
  vec3 base=mix(metal,lacquer,painted);
  base*=1.+.137*scratch+.055*close*(level.r-.5);
  return base+sunColor*specular*(.44+.23*polish);
}
`;
