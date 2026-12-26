import { ShaderMaterial, type Scene } from "../../babylon";
import { daylightGLSL, type Daylight } from "../../render/daylight";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "../../render/relative";
import { signAtlas, W, H, COL, ROW } from "./signs";
import { windowsGLSL } from "./windows";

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
${relativeGLSL}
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
  p=relativePoint(model,position);
  n=mat3(model)*normal;
  st=uv;
  paint=color;
  gl_Position=projectRelative(p);
}`;
const fragmentSource = `
#ifdef COUNTY_DERIVATIVES
#extension GL_OES_standard_derivatives : enable
#endif
precision highp float;
${daylightGLSL}
${windowsGLSL}
${valleyMistGLSL}
uniform vec3 cameraPosition;
uniform sampler2D noiseMap,signs;
varying vec3 p,n,local;
varying vec2 st;
varying vec4 paint;
// The projected pixel size must come from the unwrapped coordinates:
// differentiating fract() or the alternating brick offset aliases at seams.
vec2 bands(vec2 uv, vec2 pixel, float halfLine){
  vec2 d=abs(fract(uv+.5)-.5);
  vec2 blur=clamp(.67*pixel,halfLine*.41,.5);
  vec2 span=max(vec2(halfLine),blur);
  vec2 edge=min(vec2(halfLine),blur);
  vec2 line=(1.-smoothstep(span-edge,span+edge,d))*(halfLine/span);
  line=mix(line,vec2(2.*halfLine),smoothstep(vec2(.34),vec2(.88),pixel));
  return line;
}
float courses(vec2 uv, vec2 pixel, float halfLine){
  vec2 line=bands(uv,pixel,halfLine);
  return line.x+line.y-line.x*line.y;
}
void main(){
 vec3 V=-p;
 float dist=length(V);
 V/=dist;
 vec3 N=normalize(n);
 if(dot(V,N)<0.)N=-N;
 if (st.x < -11.) {
   vec3 facade=windows(st,paint.rgb,N,dist);
   float mist=max(.37*smoothstep(34.,168.,dist)+.064,valleyMist(dist,p.y+cameraPosition.y));
   gl_FragColor=vec4(mix(softHighlights(facade),haze,mist),1.);
   return;
 }
 vec2 uv=vec2(local.x+.93*local.z,local.y);
 if(abs(N.y)>.66)uv=local.xz;
 #ifdef COUNTY_DERIVATIVES
   vec2 pixel=fwidth(uv);
   vec2 panelPixel=fwidth(st);
 #else
   vec2 pixel=vec2(dist*.002);
   vec2 panelPixel=pixel*.6;
 #endif

 vec4 grit=texture2D(noiseMap,uv*.49);
 vec4 stain=texture2D(noiseMap,uv*vec2(.073,.021));
 vec4 leaks=texture2D(noiseMap,uv*vec2(.41,.013)+.015*stain.gb);
 vec4 wear=texture2D(noiseMap,uv*.081+.022*grit.gb);
 float damp=.71*stain.b+.16*leaks.g+.13*wear.b;
 float run=smoothstep(.53,.71,damp+.12*leaks.b);
 float detail=1.-smoothstep(14.,55.,dist);
 float night=1.-smoothstep(.16,.74,climate.x);
 float key=max(dot(N,sunDir),0.);
 float overhang=smoothstep(-.67,.24,N.y);
 float above=smoothstep(-.21,1.5,local.y);
 float rim=pow(max(0.,1.-dot(N,V)),3.);
 float gloss=pow(max(dot(reflect(-V,N),sunDir),0.),48.);
 vec3 dye=paint.rgb;
 float finish=paint.a;
 bool printed=st.x>.0001;
 if(printed){
   vec2 atlas=vec2(${W}.,${H}.);
   vec2 cell=vec2(${COL}.,${ROW}.);
   vec2 texels=panelPixel*atlas;
   float blur=smoothstep(1.,3.25,min(texels.x,texels.y));
   // Leave a gutter at the current mip so colours from another shop
   // don't leak through when a fascia is viewed almost edge-on.
   vec2 margin=clamp(texels*.82,vec2(2.),cell*.24);
   vec2 centre=(floor(st*atlas/cell)+.5)*cell;
   vec2 extent=cell*.5-margin;
   vec2 inset=clamp(st*atlas-centre,-extent,extent);
   dye=texture2D(signs,(centre+inset)/atlas,.16+.59*blur).rgb;
 }
 float rough=(grit.r-.5)*.24+(wear.g-.5)*.112+(stain.g-.5)*.206;
 float chip=smoothstep(.54,.79,.64*wear.a+.14*leaks.a+.25*grit.g+.18*stain.b);
 // Enamel lettering is sealed. Porous plaster ages more visibly.
 float weathering=printed ? .09 : horizonLimits.z<.5 ? 1. : .56;
 run*=weathering;
 chip*=weathering;
 rough*=weathering;
 float patina=1.-.28*run-.23*chip;
 if(finish<1.5) {
   float peel=smoothstep(.57,.63,damp+.13*grit.g+.09*wear.a);
   dye=mix(dye,vec3(.424,.387,.343),.56*peel*weathering);
   dye*=1.-.1*run;

 }else if(finish<2.5&&!printed){
   vec2 scale=vec2(4.5,6.5);
   dye*=1.-.21*detail*courses(uv*scale,pixel*scale,.044);
 }else if(finish>4.5&&finish<5.5){
   vec2 scale=vec2(3.48,9.1);
   vec2 footprint=pixel*scale;
   vec2 row = uv*scale;
   row.x+=floor(row.y)*.5;
   // A quantised noise lookup changes mip levels across every brick.
   // Keep its grain fixed per brick, then blend into the wall average.
   float visible=1.-smoothstep(.12,.65,max(footprint.x,footprint.y));
   float brick=texture2D(noiseMap,floor(row)*.31,-12.).r;
   dye*=.995+.37*visible*(brick-.5);
   dye+=.117*detail*courses(row,footprint,.073);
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
 if(st.x < -1.){
   float kind=floor(.5-st.x*.5);
   vec2 t=st+vec2(2.*kind,0.);
   vec3 frame=vec3(.43,.46,.45)*fill*patina;
   if(kind<2.5){
     vec2 line=bands((t+vec2(0.,.283))*.5,panelPixel*.5,.008);
     c=mix(c,frame,max(line.x,line.y));
     if(kind>1.5){
       float bars=bands(t*6.58,panelPixel*6.58,.069).x;
       c=mix(c,vec3(.10,.12,.125)*fill,bars);
     }
   }else if(kind<3.5){
     float ribs=bands(t*19.,panelPixel*19.,.103).y;
     c*=1.-.32*ribs;
   }else{
     c=mix(c,frame,courses(t*6.,panelPixel*6.,.05));
   }
 }
 float fog=valleyMist(dist,p.y+cameraPosition.y);
 gl_FragColor=vec4(mix(softHighlights(c),haze,fog),1.);
}`;

// Beyond the shop windows a brick or tile is smaller than a pixel.
// One colour and a sign sample are enough to preserve the street profile.
const farSource = `
precision highp float;
${daylightGLSL}
${windowsGLSL}
${valleyMistGLSL}
uniform vec3 cameraPosition;
uniform sampler2D signs;
varying vec3 p,n;
varying vec2 st;
varying vec4 paint;
void main() {
  float opacity = 1.-smoothstep(108.,148.,length(p.xz));
  if (opacity<=0.) discard;
  float d = length(p);
  vec3 N = normalize(n);
  if (dot(N,p)>0.) N=-N;
  vec3 base = paint.rgb;
  if (st.x>.0001) base = texture2D(signs,st).rgb;
  vec3 c = base*((.14+.71*skyColor)*(.76+.21*N.y)+sunColor*.69*max(dot(N,sunDir),0.));
  if (paint.a>5.5) c=mix(c,base,.68);
  if (st.x < -11.) c = windows(st,paint.rgb,N,d);
  float mist = valleyMist(d,p.y+cameraPosition.y);
  gl_FragColor = vec4(mix(softHighlights(c),haze,mist),opacity);
}`;

/** The detailed and distant shopfronts use the same small sign atlas. */
export function countySurface(scene: Scene, day: Daylight) {
  const atlas = signAtlas(scene);
  const material = new ShaderMaterial(
    "county.masonry",
    scene,
    { vertexSource, fragmentSource },
    {
      defines: scene.getEngine().getCaps().standardDerivatives ? ["#define COUNTY_DERIVATIVES"] : [],
      attributes: ["position", "normal", "color", "uv"],
      uniforms: [...relativeUniforms],
    },
  );
  material.backFaceCulling = false;
  material.setTexture("signs", atlas);
  day.bind(material);
  const far = new ShaderMaterial("county.facade", scene, { vertexSource, fragmentSource: farSource }, {
    attributes: ["position", "normal", "color", "uv"],
    uniforms: [...relativeUniforms],
    needAlphaBlending: true,
  });
  far.backFaceCulling = false;
  far.forceDepthWrite = true;
  far.setTexture("signs", atlas);
  day.bind(far);
  return {
    material, far,
    dispose() {
      far.dispose();
      material.dispose();
      atlas.dispose();
    },
  };
}
