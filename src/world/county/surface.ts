import { ShaderMaterial, type Scene } from "../../babylon";
import { daylightGLSL, type Daylight } from "../../render/daylight";
import { signAtlas } from "./signs";

const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
attribute vec2 uv;
#ifdef INSTANCES
 attribute vec4 world0,world1,world2,world3;
#else
 uniform mat4 world;
#endif
uniform mat4 viewProjection;
varying vec4 paint;
varying vec3 p, n, local;
varying vec2 st;
void main(){
  #ifdef INSTANCES
    mat4 model=mat4(world0,world1,world2,world3);
  #else
    mat4 model=world;
  #endif
  local=position;
  p=(model*vec4(position,1.)).xyz;
  n=mat3(model)*normal;
  st=uv;
  paint=color;
  gl_Position=viewProjection*vec4(p,1.);
}`;
const fragmentSource = `
precision highp float;
${daylightGLSL}
uniform sampler2D noiseMap,signs;
uniform vec3 cameraPosition,wind;
uniform vec4 vFogInfos;
varying vec3 p,n,local;
varying vec2 st;
varying vec4 paint;
float courses(vec2 uv, float width){
  vec2 d=abs(fract(uv+.5)-.5);
  return 1.-smoothstep(width*.41,width,min(d.x,d.y));
}
void main(){
 vec3 V=cameraPosition-p;
 float dist=length(V);
 V/=dist;
 vec3 N=normalize(n);
 if(dot(V,N)<0.)N=-N;
 vec2 uv=vec2(local.x+.93*local.z,local.y);
 if(abs(N.y)>.66)uv=local.xz;

 vec4 grit=texture2D(noiseMap,uv*.49);
 vec4 stain=texture2D(noiseMap,uv*vec2(.073,.021));
 vec4 leaks=texture2D(noiseMap,uv*vec2(.41,.013)+.015*stain.gb);
 vec4 wear=texture2D(noiseMap,uv*.081+.022*grit.gb);
 float damp=.71*stain.b+.16*leaks.g+.13*wear.b;
 float run=smoothstep(.53,.71,damp+.12*leaks.b);
 float detail=1.-smoothstep(14.,55.,dist);
 float night=1.-smoothstep(.32,.76,skyColor.g);
 float key=max(dot(N,sunDir),0.);
 float overhang=smoothstep(-.67,.24,N.y);
 float above=smoothstep(-.21,1.5,local.y);
 float rim=pow(max(0.,1.-dot(N,V)),3.);
 float gloss=pow(max(dot(reflect(-V,N),sunDir),0.),48.);
 vec3 dye=paint.rgb;
 float finish=paint.a;
 bool printed=st.x>.0001;
 if(printed) dye=texture2D(signs,st).rgb;
 float rough=(grit.r-.5)*.24+(wear.g-.5)*.112+(stain.g-.5)*.206;
 float chip=smoothstep(.54,.79,.64*wear.a+.14*leaks.a+.25*grit.g+.18*stain.b);
 float patina=1.-.28*run-.23*chip;
 if(finish<1.5) {
   float peel=smoothstep(.57,.63,damp+.13*grit.g+.09*wear.a);
   dye=mix(dye,vec3(.424,.387,.343),.56*peel);
   dye*=1.-.1*run;

 }else if(finish<2.5&&!printed){
   dye*=1.-.21*detail*courses(uv*vec2(4.5,6.5),.063);
 }else if(finish>4.5&&finish<5.5){
   vec2 row = uv*vec2(3.48,9.1);
   row.x+=floor(row.y)*.5;
   dye*=.81+.37*texture2D(noiseMap,floor(row)*.31).r;
   dye+=.117*detail*courses(row,.103);
 }
 vec3 base=dye*(patina+rough);
 vec3 fill=(.18+.83*skyColor)*(.53+.47*overhang);
 vec3 c=base*(fill+sunColor*key*.82)*(.61+.39*above);
 if(finish>2.5&&finish<3.5){
   float oxide=smoothstep(.60,.74,damp+.16*wear.a);
   c=mix(c,c*vec3(1.06,.53,.31),oxide)+sunColor*gloss*.45+.095*rim;
 }
 if(finish>3.5&&finish<4.5){
   vec3 ray=reflect(-V,N);
   vec3 light=mix(vec3(.103,.135,.125),zenith(ray),smoothstep(.03,.465,ray.y));
   c=mix(c,light+sunColor*gloss,.21+.41*rim)*(.94-.23*run);
 }

 if(finish>5.5){
   c=mix(c,dye*(.98+.26*night)*(.96+.08*grit.g),printed?.31+.64*night:.82+.18*night);
 }
 float fog=smoothstep(7.,vFogInfos.z,dist);
 gl_FragColor=vec4(mix(softHighlights(c),haze,clamp(fog+.19*smoothstep(10.,130.,dist),0.,1.)),1.);
}`;

/** One tiny print atlas and one finish-aware opaque pass for the whole town. */
export function countySurface(scene: Scene, day: Daylight) {
  const atlas = signAtlas(scene);
  const material = new ShaderMaterial(
    "county.masonry",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position", "normal", "color", "uv"],
      uniforms: ["world", "viewProjection", "cameraPosition"],
    },
  );
  material.backFaceCulling = false;
  material.setTexture("signs", atlas);
  day.bind(material);
  return {
    material,
    dispose() {
      material.dispose();
      atlas.dispose();
    },
  };
}
