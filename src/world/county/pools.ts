import { MeshBuilder, ShaderMaterial, type Scene } from "../../babylon";
import type { Daylight } from "../../render/daylight";
import { elevationGLSL } from "../elevation";
import { relativeGLSL, relativeUniforms } from "../../render/relative";

/** Small projected sodium pools and a reflected streak in the gutter,
 * batched as instances. No additional lights or framebuffer passes. */
export function lampPool(scene: Scene, daylight: Daylight, flat: boolean) {
  const mat = new ShaderMaterial(
    "county.sodium",
    scene,
    {
      vertexSource: `
    precision highp float;
    ${elevationGLSL}
    attribute vec3 position;
    #ifdef INSTANCES
      attribute vec4 world0,world1,world2,world3;
    #else
      uniform mat4 world;
    #endif
    ${relativeGLSL}
    uniform float rolling;
    varying vec2 patchUV;
    varying vec3 p;
    void main(){
      #ifdef INSTANCES
       mat4 model=mat4(world0,world1,world2,world3);
      #else
       mat4 model=world;
      #endif
      patchUV=position.xz;
      p=relativePoint(model,position);
      p.y=mix(p.y,elevation((model*vec4(position,1.)).xz)-cameraPosition.y,rolling)+.164;
      gl_Position=projectRelative(p);
    }`,
      fragmentSource: `
    precision highp float;
    varying vec2 patchUV;
    varying vec3 p;
    uniform vec3 cameraPosition,climate;
    uniform sampler2D noiseMap;
    void main(){
      float night=1.-smoothstep(.19,.736,climate.x);
      float close=1.-smoothstep(61.,155.,length(p));
      vec2 q=patchUV;
      float soft=1.-smoothstep(.07,1.,length(q));
      float rain=texture2D(noiseMap,(p.xz+cameraPosition.xz)*vec2(.23,.67)).g;

      float glint=exp(-44.*q.y*q.y)*smoothstep(.29,.74,rain);
      gl_FragColor=vec4(.986,.644,.282,(.31+(.13+.16*climate.z)*glint)*soft*night*close);
    }`,
    },
    { attributes: ["position"], uniforms: [...relativeUniforms], needAlphaBlending: true },
  );
  daylight.bind(mat);
  mat.setFloat("rolling", flat ? 0 : 1);
  mat.backFaceCulling = false;
  const mesh = MeshBuilder.CreateGround("county.sodium", { width: 2, height: 2, subdivisions: 4 }, scene);
  mesh.material = mat;
  mesh.isVisible = false;
  mesh.isPickable = false;
  mesh.addLODLevel(160, null);
  return { mesh, mat };
}

/** A small depth-tested pool of light around the fixture, visible
 * through humid evening air. Street objects can occlude it normally. */
export function lampMist(scene: Scene, daylight: Daylight) {
  const mat = new ShaderMaterial("street.mist",scene,{
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      #ifdef INSTANCES
        attribute vec4 world3;
      #else
        uniform mat4 world;
      #endif
      ${relativeGLSL}
      uniform vec3 climate, horizonLimits;
      varying vec2 local;
      varying float glow;
      void main() {
        #ifdef INSTANCES
          vec3 offset=world3.xyz-cameraPosition;
        #else
          vec3 offset=world[3].xyz-cameraPosition;
        #endif
        float d = length(offset);
        glow = (1.-smoothstep(.17,.74,climate.x))*(1.-smoothstep(85.,136.,d));
        if (glow<.003 || horizonLimits.z<1.5) {
          gl_Position = vec4(2.,2.,2.,1.);
          return;
        }
        local = position.xy;
        vec3 eye = mat3(view)*offset;
        eye.xy += local*(1.35+.28*climate.y+.39*climate.z);
        eye.z += .24;
        gl_Position = projection*vec4(eye,1.);
      }`,
    fragmentSource: `
      precision highp float;
      uniform vec3 climate;
      varying vec2 local;
      varying float glow;
      void main() {
        float r = length(local);
        float pool = exp(-4.6*r)*(.56+.19*climate.z);
        float source = exp(-19.*r);
        float intensity = glow*(pool+.77*source)*(1.-smoothstep(.6,1.,r));
        gl_FragColor = vec4(1.,.73+.22*source,.34+.53*source,clamp(intensity,0.,1.));
      }`,
  }, { attributes:["position"],uniforms:[...relativeUniforms],needAlphaBlending:true });
  daylight.bind(mat);
  mat.backFaceCulling = false;
  const mesh = MeshBuilder.CreatePlane("street.lampMist",{size:2},scene);
  mesh.material = mat;
  mesh.isVisible = mesh.isPickable = false;
  mesh.addLODLevel(138,null);
  return {mesh,mat};
}
