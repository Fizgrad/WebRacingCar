/** The grain follows the road in world metres, including the aprons.
 * Every matrix column makes a whole number of turns per kilometre
 * because the vertex shader periodically recentres the sample frame. */
export const asphaltGLSL = `
uniform sampler2D aggregate;
vec3 chippings(vec2 p) {
  vec3 fine = texture2D(aggregate,p).rgb;
  vec3 coarse = texture2D(aggregate,mat2(.304,.228,-.228,.304)*p).rgb;
  vec2 normal = (fine.rg-.502)+.68*mat2(.8,-.6,.6,.8)*(coarse.rg-.502);
  return vec3(normal,(fine.b-.473)+.81*(coarse.b-.473));
}
float sealant(vec2 p, vec4 rock, vec4 dirt) {
  vec2 warped = p + .081*(dirt.gb-.5) + .41*(rock.bg-.5);
  float large = texture2D(aggregate,mat2(.033,-.056,.056,.033)*warped).a;
  float branch = texture2D(aggregate,mat2(.127,.013,-.013,.127)*warped).a;
  return clamp(large+.83*branch,0.,1.)*smoothstep(.2,.62,rock.g);
}
// Each drop finishes its rings before the next one starts. The moving
// component is confined to the water film, never the underlying asphalt.
vec2 splash(vec2 p, float t) {
  // Both grids span a multiple of 100 cells in the kilometre that
  // pavement removes from its coordinates when the camera recentres.
  vec2 cell = mod(floor(p),100.);
  vec3 seed = fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
  seed += dot(seed,seed.yzx+19.19);
  vec3 r = fract((seed.xxy+seed.yzz)*seed.zyx);
  float age = fract(t+r.z);
  // Change the landing point only between wave packets. Both rates
  // complete a multiple of 128 cycles before the clock wraps.
  vec2 landing = fract(r.xy+mod(floor(t+r.z),128.)*vec2(43.,69.)/128.);
  vec2 dr = fract(p)-.5+(landing-.5)*.36;
  float radius = length(dr);
  float delta = radius-.27*sqrt(age);
  float wave = sin(91.*delta)*exp(-480.*delta*delta);
  float decay = smoothstep(.0,.09,age)*(1.-smoothstep(.13,.83,age));
  return dr/max(.009,radius) * wave * decay;
}
vec2 rainRings(vec2 p, float dist) {
  if (climate.z<.5 || dist>14.) return vec2(0.);
  float t = mod(wind.z,1024.);
  vec2 a = splash(p*2.,t*1.75);
  vec2 b = splash(p*2.7+vec2(.35,.17),t*2.125);
  return (a+b)*(1.-smoothstep(3.,14.,dist));
}
`;
