// Distances are in wall metres. A façade bay is roughly 3 m wide and
// exactly one storey high. Never use the moving view to seed tile colour.
export const masonryGLSL = `
vec3 ceramic(vec3 color,vec2 pos,vec2 footprint,vec3 N,vec3 V) {
  vec2 cells=vec2(4.5,6.5);
  vec2 grid=pos*cells;
  vec2 size=clamp(footprint*cells,vec2(.012),vec2(.98));
  float resolve=1.-smoothstep(.16,.82,max(size.x,size.y));
  vec2 gap=(.5-abs(fract(grid)-.5));
  vec2 seam=1.-smoothstep(.017-size,.023+size,gap);
  float grout=max(seam.x,seam.y);
  vec2 edge=1.-smoothstep(.04-size,.071+size,gap);
  // The glaze rounds off before the joint. Alternating light and dark
  // edges lose contrast together, leaving a constant colour in the mip.
  vec2 bevel=(edge-seam)*sign(fract(grid)-.5);
  vec3 tile=texture2D(noiseMap,floor(grid)*.157,-12.).rgb-.5;
  float reflection=pow(max(0.,dot(reflect(-V,N),sunDir)),44.);
  float grazing=pow(clamp(1.-dot(V,N),0.,1.),4.);
  float edgeLight=dot(bevel,vec2(.081,.171));
  color*=1.-.033+resolve*(.094*tile.r+.033*tile.b-.259*grout+edgeLight);
  vec3 sheen=skyColor*(.017+.084*grazing)+sunColor*(.103+.08*climate.z)*reflection;
  return color+sheen*(1.-resolve*grout);
}
vec3 wallFinish(vec3 color,vec2 grid,vec2 pixel,vec3 V,vec3 N, float finish,float width) {
  vec2 uv=vec2(3.,3.04)*grid;
  vec4 sand=texture2D(noiseMap,uv*.33);
  vec4 runoff=texture2D(noiseMap,uv*vec2(.181,.019));
  vec4 repair=texture2D(noiseMap,uv*.049);
  float grit=.11*(sand.r-.5)+.058*(sand.g-.5)+.086*(repair.b-.5);
  vec2 bay=fract(grid)-.5;
  float below=1.-smoothstep(-.43,-.18,bay.y);
  float rim=1.-smoothstep(.006,.093,abs(abs(bay.x)-width));
  float stain=smoothstep(.34,.735,.56*runoff.b+.34*runoff.g+.1*repair.g);
  float drip=stain*(.22+.78*below)*(.37+.63*rim);
  color*=1.+grit-.18*drip-.096*climate.z;
  if(finish>1.5 && finish<2.5) return ceramic(color,uv,pixel*3.,N,V);
  // Thicker lintels collect dirt on their lower lip, where it dries
  // slowly. Stucco has a broad highlight and no reflective glaze.
  float ledge=1.-smoothstep(.003,.027+pixel.y,abs(bay.y+.452));
  color*=1.-.131*ledge*(1.-smoothstep(.008,.032,pixel.y));
  color+=sunColor*(.013+.048*climate.z)*pow(max(0.,dot(reflect(-V,N),sunDir)),14.);
  return color;
}
`;
