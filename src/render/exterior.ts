import { Scene, ShaderMaterial } from "../babylon";
import type { Daylight } from "../render/daylight";

/** Weathering at real-world scale on the existing vertex colours. World
 * coordinates keep the surface continuous across separate concrete panels. */
export function exterior(scene: Scene, daylight: Daylight, name: string) {
  const mat = new ShaderMaterial(name, scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 color;
      #ifdef INSTANCES
        attribute vec4 world0, world1, world2, world3;
      #else
        uniform mat4 world;
      #endif
      uniform mat4 viewProjection;
      varying vec3 worldPos, n, pigment;
      void main() {
        #ifdef INSTANCES
          mat4 model = mat4(world0,world1,world2,world3);
        #else
          mat4 model = world;
        #endif
        worldPos = (model*vec4(position,1.)).xyz;
        n = mat3(model)*normal;
        pigment = color.rgb;
        gl_Position = viewProjection*vec4(worldPos,1.);
      }`,
    fragmentSource: `
      precision highp float;
      uniform vec4 vFogInfos;
      uniform vec3 cameraPosition, sunDir, sunColor, skyColor, haze;
      uniform sampler2D noiseMap;
      varying vec3 worldPos, n, pigment;
      void main() {
        vec3 view = cameraPosition - worldPos;
        float distanceToEye = length(view);
        view = normalize(view);
        vec3 face = normalize(n);
        if (dot(face,view) < 0.) face = -face;
        vec2 p = vec2(worldPos.x + .79*worldPos.z, worldPos.y);
        if (abs(face.y) > .69) p = worldPos.xz;
        vec4 fine = texture2D(noiseMap, p * .31);
        vec4 porous = texture2D(noiseMap, p * .076);
        vec4 runs = texture2D(noiseMap, p * vec2(.097,.009));
        float rain = smoothstep(.51,.82,runs.g);
        float ao = .46 + .54*smoothstep(.03,.67,worldPos.y+.079*porous.g);
        float surface = .97 + (fine.g-.5)*.14 + .25*(fine.r-.5) + .21*(porous.b-.5) - rain*.11;
        vec3 color = pigment*surface;
        vec3 sky = mix(vec3(.232,.208,.221), skyColor, .5+.5*face.y);
        float key = max(0.,dot(face,sunDir));
        float light = max(0.,dot(reflect(-view,face),sunDir));
        float rim = pow(max(0.,1.-dot(face,view)),3.);
        color *= .17 + sky*.94 + .85*key*sunColor;
        color += (.041+.051*rim)*skyColor + sunColor*.267*pow(light,25.);
        color *= ao;
        // Flat road paint remains lit by the sky instead of ground spill.
        if (worldPos.y<.113 && face.y>.94) color = pigment*(.65+.27*fine.r+.092*fine.g);
        float fog = clamp((distanceToEye-vFogInfos.y)/(vFogInfos.z-vFogInfos.y),0.,1.);
        gl_FragColor = vec4(mix(color,haze,fog),1.);
      }`,
  }, {
    attributes: ["position", "normal", "color"],
    uniforms: ["world", "viewProjection", "cameraPosition"],
  });
  mat.backFaceCulling = false;
  daylight.bind(mat);
  return mat;
}
