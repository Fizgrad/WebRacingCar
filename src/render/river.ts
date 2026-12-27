import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Color4, RawTexture, ShaderMaterial, type Scene } from "../babylon";
import { daylightGLSL, moonGLSL, type Daylight } from "./daylight";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "./relative";

// Looking into the river is equivalent to drawing the shoreline upside
// down below y=0. Use the main camera's actual lens, including photo mode.
// Transparent pixels leave room for the analytic sky and its sun streak.
function reflectionMaterial(scene: Scene, light: Daylight, bank: boolean) {
  const material = new ShaderMaterial(bank ? "river.bank" : "river.objects", scene, {
    vertexSource: `
      precision highp float;
      #ifdef INSTANCES
        attribute vec4 world0,world1,world2,world3;
      #else
        uniform mat4 world;
      #endif
      attribute vec3 position, normal;
      #ifndef BANK
        attribute vec4 color;
      #endif
      ${relativeGLSL}
      varying vec4 pigment;
      varying vec3 face, point;
      void main() {
        #ifdef INSTANCES
          mat4 world = mat4(world0,world1,world2,world3);
        #endif
        point = relativePoint(world,position);
        face = mat3(world)*normal;
        #ifdef BANK
          pigment = vec4(mix(vec3(.118,.224,.167),vec3(.247,.341,.173),normal.y),1.);
        #else
          pigment = color;
        #endif
        point.y = -point.y-2.*cameraPosition.y;
        gl_Position = projectRelative(point);
      }`,
    fragmentSource: `
      precision highp float;
      ${daylightGLSL}
      ${valleyMistGLSL}
      uniform vec3 cameraPosition;
      varying vec4 pigment;
      varying vec3 face, point;
      void main() {
        float y = -point.y-cameraPosition.y;
        if (y<.03) discard;
        vec3 n = normalize(face);
        float sun = max(0.,dot(n,sunDir));
        vec3 lit = pigment.rgb*(.13 + skyColor*(.46+.19*n.y) + .71*sun*sunColor);
        if (abs(pigment.a-6.)<.5) lit=mix(lit,vec3(1.,.83,.52),1.-smoothstep(.23,.736,climate.x));
        vec3 ray = normalize(point)*vec3(1.,-1.,1.);
        float fog = valleyMist(length(point),y);
        gl_FragColor = vec4(mix(lit,valleyAir(ray),fog),1.);
      }`,
  }, {
    defines: bank ? ["#define BANK"] : [],
    attributes: bank ? ["position","normal"] : ["position","normal","color"],
    uniforms: [...relativeUniforms],
  });
  material.backFaceCulling = false;
  light.bind(material);
  return material;
}

function mirror(scene: Scene, light: Daylight) {
  const bank = reflectionMaterial(scene,light,true);
  const objects = reflectionMaterial(scene,light,false);
  const target = new RenderTargetTexture("river.reflection",{width:1536,height:864},scene);
  target.clearColor = new Color4(0,0,0,0);
  target.renderParticles = false;
  target.renderSprites = false;
  const assigned = new WeakSet<Scene["meshes"][number]>();
  target.renderListPredicate = mesh => {
    if (!mesh.isVisible || !mesh.isEnabled()) return false;
    const name = mesh.material?.name;
    const land = mesh.name==="fengjie.terrain" || name==="fengjie.ridges";
    const foliage = name==="fengjie.leaves" && mesh.getBoundingInfo().boundingBox.minimumWorld.y<38;
    if (!land && !foliage && name!=="fengjie.riverfront" && name!=="fengjie.vessel" && name!=="fengjie.homes" &&
        name!=="county.facade" && name!=="county.masonry") return false;
    // Include the alternate LOD in the material override but let Babylon
    // select just one mesh for each physical structure.
    if (!assigned.has(mesh)) {
      target.setMaterialForRendering(mesh,land ? bank : objects);
      assigned.add(mesh);
    }
    return !mesh.isBlocked;
  };
  scene.customRenderTargets.push(target);
  return {
    target,
    dispose() {
      target.dispose();
      bank.dispose();
      objects.dispose();
    },
  };
}

/** Allocate only on the high preset. A low-preset session never draws a
 * second view and switching back releases the depth and colour buffers. */
export function reflectRiver(scene: Scene, light: Daylight, water: ShaderMaterial) {
  let pass: ReturnType<typeof mirror> | undefined;
  const observer = scene.onBeforeRenderObservable.add(() => {
    if (light.quality.tier===2 && !pass) {
      pass = mirror(scene,light);
      water.setTexture("riverView",pass.target);
    } else if (light.quality.tier!==2 && pass) {
      if (light.noise) water.setTexture("riverView",light.noise);
      else water.removeTexture("riverView");
      pass.dispose();
      pass = undefined;
    }
  });
  if (light.noise) water.setTexture("riverView",light.noise);
  water.onDisposeObservable.addOnce(() => {
    scene.onBeforeRenderObservable.remove(observer);
    pass?.dispose();
  });
}

// A moving window of distances to the reservoir outline. Each terrain
// snap is a multiple of six metres, keeping overlapping samples aligned.
const size = 256, step = 6;
export function shoals(scene: Scene, water: ShaderMaterial, map: { shore(x: number, z: number): number }) {
  const pixels = new Uint8Array(size*size);
  const shelf = RawTexture.CreateLuminanceTexture(pixels,size,size,scene,false,false,RawTexture.BILINEAR_SAMPLINGMODE);
  shelf.name = "river.bankDistance";
  shelf.wrapU = shelf.wrapV = RawTexture.CLAMP_ADDRESSMODE;
  water.setTexture("riverBank",shelf);
  water.onDisposeObservable.addOnce(() => shelf.dispose());
  let lastX = Infinity, lastZ = Infinity;
  return (x: number, z: number) => {
    const dx = (x-lastX)/step, dz = (z-lastZ)/step;
    lastX = x;
    lastZ = z;
    // Copy the overlap in one operation, then sample only incoming strips.
    const shift = dx+dz*size;
    if (Math.abs(dx)<size && Math.abs(dz)<size) pixels.copyWithin(Math.max(0,-shift),Math.max(0,shift));
    for (let j=0; j<size; j++) {
      const whole = j+dz<0 || j+dz>=size;
      const a = whole || dx<0 ? 0 : Math.max(0,size-dx);
      const b = whole || dx>0 ? size : Math.min(size,-dx);
      for (let i=a; i<b; i++) {
        const d = map.shore(x+(i-size/2)*step,z+(j-size/2)*step);
        pixels[j*size+i] = Math.round(255*(.5-d/96));
      }
    }
    shelf.update(pixels);
  };
}

export const riverGLSL = `
${moonGLSL}
uniform sampler2D riverView, riverBank;
uniform vec4 vessels[2];
varying vec3 screen;

// Central differences of a mipmapped height field. The long and short
// swells cross at an angle, with unrelated wavelengths and phase speeds.
vec2 ripple(vec2 uv) {
  vec2 e=vec2(.011,0.);
  return vec2(texture2D(noiseMap,uv-e.xy).g-texture2D(noiseMap,uv+e.xy).g,
              texture2D(noiseMap,uv-e.yx).g-texture2D(noiseMap,uv+e.yx).g);
}

// A drop excites a short wave packet. The ring subsides before it reaches
// the edge of the cell. A different landing point is chosen every cycle.
vec2 rainRing(vec2 uv, float time) {
  vec3 hash=fract(floor(uv).xyx*vec3(.1031,.11369,.1271));
  hash+=dot(hash,hash.yzx+19.19);
  vec3 seed=fract((hash.xxy+hash.yzz)*hash.zyx);
  float cycle=time*(.83+.73*seed.x)+seed.y;
  float age=fract(cycle);
  vec2 centre=fract(seed.zy+floor(cycle)*vec2(.39,.69));
  vec2 delta=fract(uv)-.5-.34*(centre-.5);
  float radius=length(delta);
  float phase=(radius-.307*age)*74.;
  float amp=smoothstep(.0,.17,age)*(1.-smoothstep(.24,.98,age));
  return delta/max(.004,radius)*(amp*sin(phase)*exp(-.11*phase*phase));
}

// XY is additional slope, Z is entrained air, W is contact shade.
// The propeller wash begins at the stern, separately from the two bow
// waves. Keep the foam in moving water, not painted onto the hull.
vec4 wakeTrail(vec2 pos, vec2 churn) {
  vec4 wake = vec4(0.);
  for(int i=0;i<2;i++) {
    vec2 delta=pos-vessels[i].xy;
    if(dot(delta,delta)>40000.) continue;
    float halfHull=length(vessels[i].zw);
    if(halfHull<1.) continue;
    vec2 dir=vessels[i].zw/halfHull;
    float s=halfHull-dot(delta,dir);
    if(s<0. || s>5.6*halfHull) continue;
    vec2 right=vec2(-dir.y,dir.x);
    float side=dot(delta,right);
    float w=halfHull<22.?4.18:6.29;
    float bow=smoothstep(.4,halfHull*.35,s);
    float stern=s-halfHull*2.;
    float beam=abs(side);
    float hull=w*bow;
    float shadow=1.-smoothstep(hull-.8,hull+2.8,beam);
    wake.w+=shadow*bow*(1.-smoothstep(-.8,2.4,stern));

    float spread=max(0.,stern);
    float fade=1.-smoothstep(halfHull*.24,halfHull*3.47,spread);
    float ridge=beam-hull-.226*s+.39+.86*churn.x;
    float pressure=exp(-abs(ridge)*1.63)+.44*exp(-abs(ridge-.088*s)*1.52);
    float diverge=exp(-abs(ridge)*.28)*bow/(1.+s*.025);
    float swell=sin(3.79*ridge+.156*s+.87*churn.y);
    float wash=smoothstep(-1.,2.,stern)*(1.-smoothstep(.1,w+.124*spread,beam+.92*churn.y));
    float curl=sin(2.17*stern+.138*beam*beam+1.91*churn.x+2.12*churn.y);
    wake.xy+=fade*(.129*right*sign(side)*diverge*swell+.074*dir*wash*curl);
    float foam=pressure*bow*1.28/(1.+s*.034)+wash*(.67+.136*curl);
    wake.z+=fade*foam*(.26+.76*smoothstep(-.31,.21,churn.x+.61*churn.y));
  }
  return wake;
}

// A small vertical footprint accounts for crests too fine to resolve.
// Narrow the distortion at the viewport boundary instead of dissolving
// entire reflections back to sky at each edge of the frame.
vec4 shoreline(vec2 slope,vec3 eye,float graze,float rough) {
  vec2 uv=.5+.5*screen.xy/screen.z;
  vec2 across=vec2(eye.z,-eye.x);
  vec2 offset=vec2(.134*dot(slope,across),.53*dot(slope,eye.xz));
  offset*=.51+.49*graze;
  offset*=smoothstep(vec2(.0),vec2(.04),min(uv,1.-uv));
  vec2 spread=vec2(.00061,.0027+.006*rough);
  uv=clamp(uv+offset,.001,.999);
  vec4 sampleColor=.53*texture2D(riverView,uv);
  sampleColor+=.235*(texture2D(riverView,uv+spread)+texture2D(riverView,uv-spread));
  return sampleColor;
}

vec3 current(vec3 eye, float dist) {
  vec2 pos = p.xz+cameraPosition.xz;
  float t=wind.z;
  vec4 tide=texture2D(noiseMap,pos*vec2(.00053,.0017)-wind.xy*.29);
  vec4 eddy=texture2D(noiseMap,pos*vec2(.0043,.0096)+.041*tide.bg-vec2(.0021,.0004)*t);
  vec4 rip=texture2D(noiseMap,pos*.043-vec2(.021,.007)*t);
  vec4 foam=texture2D(noiseMap,pos*.161+.024*rip.gb-vec2(.047,-.026)*t);
  vec4 trail=wakeTrail(pos,vec2(.78*rip.g+.22*eddy.g,.73*foam.g+.27*rip.b)-.5);
  float rough=smoothstep(.22,.76,eddy.b+.19*(tide.b-.5));
  mat2 windward=mat2(.909,-.417,.417,.909);
  mat2 crossing=mat2(.672,.741,-.741,.672);
  vec2 u=windward*pos+.83*eddy.gb;
  vec2 v=crossing*pos+.45*eddy.bg;
  vec2 broad=ripple(u*vec2(.0041,.0128)-t*vec2(.0004,.0092))*vec2(.42,1.)*windward;
  vec2 choppy=ripple(v*vec2(.0129,.036)+t*vec2(.0016,.016))*vec2(.56,1.)*crossing;
  vec2 slope=.061*broad+.069*choppy;
  vec2 small=ripple(u*vec2(.043,.119)+.012*rip.bg-t*vec2(.006,.026));
  slope+=.079*(small*vec2(.49,1.))*windward;
  if (horizonLimits.z>1.5) {
    slope+=.049*ripple(v*vec2(.103,.246)+t*vec2(.023,.049))*crossing;
    float closeup=1.-smoothstep(5.,27.,dist);
    slope+=.029*ripple(u*vec2(.23,.615)-t*vec2(.069,.084))*windward*closeup;
    if (climate.z>.5 && dist<27.) {
      vec2 drops=rainRing(pos*1.74,t)+rainRing(crossing*pos*2.63,t)*crossing;
      slope+=.113*drops*closeup*smoothstep(.064,.31,eye.y);
    }
  }
  slope=slope*(.51+.85*rough+.53*climate.z)+trail.xy;
  vec3 normal=normalize(vec3(slope.x,1.,slope.y));
  vec3 r=reflect(-eye,normal);
  float graze=pow(1.-clamp(dot(eye,normal),0.,1.),3.9);
  float sunlit=smoothstep(.21,.64,climate.x)*(1.-.91*climate.z);
  float facing=clamp(dot(r,sunDir),0.,1.);
  vec3 sky=mix(valleyAir(r),zenith(r),smoothstep(.016,.26,r.y));
  // Match the sky's broad cloud bank. Shorter ripples scatter the silver
  // edges, so the reflected cloud is softer than the one above the bridge.
  vec2 cloudUV=r.xz/(max(.0,r.y)+.08)*.092+wind.xy;
  vec4 cloud=texture2D(noiseMap,cloudUV);
  float cover=smoothstep(.41,.68,.71*cloud.b+.29*cloud.g)*smoothstep(.03,.26,r.y);
  sky=mix(sky,haze+.094*sunColor,cover*.57);
  sky+=sunColor*pow(facing,21.)*.27*sunlit;
  vec4 land=vec4(0.);
  if (horizonLimits.z>1.5) land=shoreline(slope,eye,graze,rough);
  vec3 reflected=sky*(1.-land.a)+land.rgb;

  // Silt collects in shallow water, with darker jade in the channel.
  vec2 bankUV=local.xz/${size*step}. + ${.5+.5/size};
  float shore=96.*(texture2D(riverBank,bankUV).r-.5);
  float shoal=1.-smoothstep(.0,38.,shore+13.*(eddy.b-.5));
  float silt=smoothstep(.28,.75,.63*tide.b+.37*eddy.b);
  vec3 depth=mix(vec3(.055,.242,.184),vec3(.278,.364,.215),silt);
  depth=mix(depth,vec3(.407,.386,.249),.83*shoal);
  depth*=.17+.72*skyColor+.21*sunColor;
  float fresnel=.195+.61*graze;
  vec3 color=mix(depth,reflected,fresnel);
  color*=1.+.091*(eddy.g-.5)+.088*(rip.b-.5)-.37*trail.w;
  // A narrow core and softer shoulders catch low sunlight. Broaden and
  // dim the core at distance as the fine capillary ripples disappear.
  float blur=smoothstep(34.,195.,dist);
  float flash=.249*pow(facing,72.)+mix(3.71,.93,blur)*pow(facing,mix(1360.,362.,blur));
  float moon=clamp(dot(r,lunarDirection()),0.,1.);
  float night=(1.-smoothstep(.13,.47,climate.x))*(1.-.93*climate.z);
  vec3 silver=vec3(.733,.843,.98)*night*(.126*pow(moon,110.)+.74*pow(moon,935.));
  color+=(sunColor*sunlit*flash+silver)*(1.-land.a);
  vec3 white=vec3(.88,.947,.88)*(.094+skyColor*.76+sunColor*.27);
  return softHighlights(mix(color,white,clamp(trail.z,0.,.92)));
}
`;
