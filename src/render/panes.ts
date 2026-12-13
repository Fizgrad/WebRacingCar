import { Scene, ShaderMaterial } from "../babylon";
import { daylightGLSL, type Daylight } from "./daylight";

/** A single sheet of glass, no render targets. Front and rear faces look
 * into the same sunset and the middle of the passage stays clear. */
export function panes(scene: Scene, light: Daylight, portal = false) {
  const mat = new ShaderMaterial(
    portal ? "memory.portal" : "memory.glass",
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position,normal;
      uniform mat4 world, worldViewProjection;
      varying vec3 p,n;
      void main() {
        p = (world*vec4(position,1.)).xyz;
        n = normalize(mat3(world)*normal);
        gl_Position = worldViewProjection*vec4(position,1.);
      }`,
      fragmentSource: `
      precision highp float;
      ${daylightGLSL}
      varying vec3 p,n;
      uniform vec4 vFogInfos;
      uniform vec3 cameraPosition;
      uniform sampler2D noiseMap;
      void main(){
        vec3 v = normalize(cameraPosition-p);
        vec3 refl = reflect(-v,n);
        float rim = pow(clamp(1.-abs(dot(n,v)),0.,1.),3.);
        float hazeMix = smoothstep(vFogInfos.y,vFogInfos.z,distance(cameraPosition,p));
        float veil = texture2D(noiseMap,vec2(p.x+p.z,p.y)*vec2(.136,.022)).g;
        vec3 sky = zenith(refl);
        vec3 rgb = mix(sky,vec3(.36,.61,.64),.32);
        float alpha = .17+.44*rim+veil*.09;
        #ifdef PORTAL
          rgb = mix(sky,vec3(1.,.69,.64),.62);
          alpha = (.092+.19*rim)*smoothstep(.2,5.,distance(cameraPosition,p));
        #endif
        float gleam = pow(max(0.,dot(refl,sunDir)),74.);
        gl_FragColor = vec4(mix(rgb+sunColor*gleam,haze,hazeMix),alpha);
      }`,
    },
    {
      attributes: ["position", "normal"],
      uniforms: ["world", "worldViewProjection", "cameraPosition"],
      defines: portal ? ["#define PORTAL"] : [],
      needAlphaBlending: true,
    },
  );
  mat.backFaceCulling = !portal;
  light.bind(mat);
  return mat;
}
