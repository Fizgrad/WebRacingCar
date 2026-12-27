import { ShaderMaterial, type Scene } from "../../babylon";
import { daylightGLSL, type Daylight } from "../../render/daylight";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "../../render/relative";
import { streetShadeGLSL, type StreetShade } from "../../render/streetShade";
import { signAtlas, W, H, COL, ROW } from "./signs";
import { oppositeWalls, oppositeGLSL } from "./opposite";
import { coatingsGLSL } from "./coatings";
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
varying vec3 p, n, local, caseNormal;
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
  caseNormal=-model[2].xyz;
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
${valleyMistGLSL}
${streetShadeGLSL}
uniform vec3 cameraPosition;
uniform sampler2D signs;
varying vec3 p,n,local,caseNormal;
varying vec2 st;
varying vec4 paint;
${oppositeGLSL}
${windowsGLSL}
${coatingsGLSL}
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
   vec3 facade=windows(st,paint,n,-p);
   float mist=valleyMist(p,cameraPosition);
   if(horizonLimits.z<.5) mist=max(.37*smoothstep(34.,168.,dist)+.064,mist);
   gl_FragColor=vec4(mix(softHighlights(facade*valleyLight(p+cameraPosition)),airAlong(p,cameraPosition),mist),1.);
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
 bool displayCase=st.y>.9 && st.x==0.;
 bool paving=st.y<-.91 && st.x==0.;
 float weathering=printed || displayCase ? .09 : horizonLimits.z<.5 ? 1. : .56;
 if (horizonLimits.z>1.5) {
   if(finish>1.5) weathering*=.48;
   if(paving) weathering*=.23;
 }
 run*=weathering;
 chip*=weathering;
 rough*=weathering;
 float patina=1.-.28*run-.23*chip;
 if(finish<1.5) {
   float peel=smoothstep(.57,.63,damp+.13*grit.g+.09*wear.a);
   dye=mix(dye,vec3(.424,.387,.343),.56*peel*weathering);
   dye*=1.-.1*run;

 }else if(finish<2.5&&!printed && horizonLimits.z<1.5){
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
 if(horizonLimits.z>1.5) {
   if(finish>1.5&&finish<2.5&&!printed&&!displayCase) c=ceramic(c,uv,pixel,N,V);
   if (printed) {
     // Satin enamel fascia. Darken just behind the upper aluminium lip.
     vec2 cell=fract(st*vec2(4.,16.));
     float falloff=1.-smoothstep(.025,.124,cell.y);
     c*=1.-.177*falloff;
     c+=.053*gloss*sunColor+rim*.059*skyColor;
   }
   if (displayCase) {
     // All products behind a chiller share its outer pane. Use the shop
     // front normal rather than each individual bottle's curved normal.
     vec3 front=normalize(caseNormal);
     vec3 light=reflection(V,front,.571);
     float fresnel=pow(clamp(1.-dot(V,front),0.,1.),3.);
     float depth=smoothstep(.778,2.31,local.y);
     float occluded=.82+.14*depth+.16*N.y;
     c*=occluded;
     c+=paint.rgb*vec3(.803,.837,.724)*(.149+.22*night)*depth;
     c=mix(c,light,.181+.391*fresnel);
   }
 }
 if(finish>2.5&&finish<3.5){
   float oxide=smoothstep(.60,.74,damp+.16*wear.a);
   if (horizonLimits.z>.5) {
     oxide*=.13+.71*smoothstep(.55,.8,leaks.g)*smoothstep(.43,.73,stain.g);
     if(horizonLimits.z<1.5) {
       vec3 bounce=reflect(-V,N);
       c+=mix(vec3(.025,.038,.035),zenith(bounce)*.136,smoothstep(-.1,.23,bounce.y));
     }
   }
   c=mix(c,c*vec3(1.06,.53,.31),oxide);
   if(horizonLimits.z>1.5)c=metalCoat(c,dye,V,N,uv,dist);
   else c+=sunColor*gloss*.45+.095*rim;
 }
 if(finish>3.5&&finish<4.5){
   vec3 ray=reflect(-V,N);
   vec3 light=mix(vec3(.103,.135,.125),zenith(ray),smoothstep(.03,.465,ray.y));
   if(horizonLimits.z>.5) {
     light=reflection(V,N,.5);
     float shine=mix(.278,.804,rim);
     c=mix(c*.74,light,shine)*(.96-.13*run);
   } else c=mix(c,light+sunColor*gloss,.21+.41*rim)*(.94-.23*run);
 }

 if(finish>5.5){
   c=mix(c,dye*(.98+.26*night)*(.96+.08*grit.g),printed?.31+.64*night:.82+.18*night);
 }
 if (printed && finish<2.5 && horizonLimits.z>1.5 && st.y<.5 && local.z<-.3 && local.z>-.6) {
   // A pair of lamps washes the enamel sign from above. Keep the
   // lettering legible without turning the whole board into a lightbox.
   vec2 cell=fract(st*vec2(4.,16.));
   vec2 uvLamp=vec2((abs(cell.x-.5)-.25)*4.4,cell.y);
   float pool=exp(-2.4*dot(uvLamp,uvLamp));
   c+=night*dye*vec3(.835,.627,.351)*pool;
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
     if (horizonLimits.z>1.5) {
       float edge=bands(t*19.-.168,panelPixel*19.,.103).y;
       float raking=cos(119.38*t.y+1.)*(1.-smoothstep(.006,.036,panelPixel.y));
       vec3 normal=normalize(N+vec3(0.,.21*raking,0.));
       vec3 roll=metalCoat(c,dye,V,normal,uv,dist);
       c=mix(c,roll,.56*detail);
       c+=edge*(.132*skyColor+.195*sunColor*key)*detail;
       c*=.82+.18*smoothstep(.06,.27,.5-abs(t.x));
     }
   }else{
     c=mix(c,frame,courses(t*6.,panelPixel*6.,.05));
   }
 }
 // Kerbs, drainage grids and tactile strips share one projection
 // with the adjacent road. A wet paving slab catches light at grazing angles.
 if(paving && horizonLimits.z>1.5) {
   float shade=streetShadow(p.xz+cameraPosition.xz,cameraPosition.xz);
   float stone=smoothstep(.34,.86,N.y);
   float wet=climate.z*stone*smoothstep(.21,.7,grit.g*.32+wear.b*.68);
   // Exposed quartz on flamed granite, brighter on dry slab edges.
   vec4 rock=texture2D(noiseMap,local.xz*.652);
   vec4 quartz=texture2D(noiseMap,local.xz*1.02+.001*rock.gb);
   float aggregate=.47*(rock.r-.5)+.36*(quartz.r-.5)+.21*(quartz.b-.5);
   float pit=smoothstep(.53,.78,rock.a*.33+quartz.a*.67);
   c*=1.+aggregate-.247*pit-.26*wet;
   vec3 sheen=reflection(V,normalize(N+vec3(quartz.g-.5,0.,rock.g-.5)*.088),.47);
   c=mix(c,sheen,.47*wet*(.23+rim));
   c*=.76+.24*smoothstep(.083,.106,local.y);
   c*=1.-vec3(.417,.361,.26)*shade;
   c*=.81+.19*smoothstep(-2.42,-2.2,local.z);
 }
 float fog=valleyMist(p,cameraPosition);
 gl_FragColor=vec4(mix(softHighlights(c*valleyLight(p+cameraPosition)),airAlong(p,cameraPosition),fog),1.);
}`;

// Beyond the shop windows a brick or tile is smaller than a pixel.
// One colour and a sign sample are enough to preserve the street profile.
const farSource = `
precision highp float;
${daylightGLSL}
uniform vec3 cameraPosition;
varying vec3 p,n;
${windowsGLSL}
${valleyMistGLSL}
uniform sampler2D signs;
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
  if (st.x < -11.) c = windows(st,paint,n,-p);
  float mist = valleyMist(p,cameraPosition);
  gl_FragColor = vec4(mix(softHighlights(c*valleyLight(p+cameraPosition)),airAlong(p,cameraPosition),mist),opacity);
}`;

/** The detailed and distant shopfronts use the same small sign atlas. */
export function countySurface(scene: Scene, day: Daylight, shade: StreetShade) {
  const atlas = signAtlas(scene);
  const capable=day.county && scene.getEngine().getCaps().maxFragmentUniformVectors>=64;
  const material = new ShaderMaterial(
    "county.masonry",
    scene,
    { vertexSource, fragmentSource },
    {
      defines: [
        scene.getEngine().getCaps().standardDerivatives ? "#define COUNTY_DERIVATIVES" : "",
        capable ? "#define OPPOSITE" : "",
      ].filter(Boolean),
      attributes: ["position", "normal", "color", "uv"],
      uniforms: [...relativeUniforms],
    },
  );
  material.backFaceCulling = false;
  material.setTexture("signs", atlas);
  material.setTexture("shadeMask",shade.texture);
  material.setVector3("shadeFrame",shade.frame);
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
  const reflections=capable ? oppositeWalls(scene,day,material) : undefined;
  return {
    material, far, reflections,
    dispose() {
      reflections?.dispose();
      far.dispose();
      material.dispose();
      atlas.dispose();
    },
  };
}
