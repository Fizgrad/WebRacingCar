import { elevationGLSL } from "./elevation";
import { relativeGLSL, relativeUniforms } from "../render/relative";
import { MeshBuilder, Scene, ShaderMaterial } from "../babylon";
import type { Daylight } from "../render/daylight";

/** One instanced ground projection for the trees, rocks and cottages. Its
 * horizontal scale is the crown radius; Z is the depth of its shadow at noon.
 * Keep this independent of the prop's random local rotation. */
export function groundShade(scene: Scene, light: Daylight, paved = false, flat = false) {
  const material = new ShaderMaterial("verge.shade", scene, {
    vertexSource: `
      precision highp float;
      ${elevationGLSL}
      attribute vec3 position;
      #ifdef INSTANCES
        attribute vec4 world0, world1, world2, world3;
      #else
        uniform mat4 world;
      #endif
      ${relativeGLSL}
      uniform vec3 sunDir, climate, horizonLimits;
      varying vec2 local;
      varying float fade;
      void main() {
        #ifdef INSTANCES
          mat4 model = mat4(world0,world1,world2,world3);
        #else
          mat4 model = world;
        #endif
        vec3 origin = model[3].xyz;
        vec2 axis = normalize(-sunDir.xz);
        vec2 across = vec2(axis.y,-axis.x);
        float low = 1.-smoothstep(.09,.76,sunDir.y);
        float reach = length(model[2].xyz)*(.81+1.76*low);
        vec2 offset = axis * (position.z+.53) * reach + across * length(model[0].xyz) * position.x;
        local = position.xz;
        float limit = 81.+21.*horizonLimits.z;
        fade = 1. - smoothstep(.54*limit,limit,length(cameraPosition-origin));
        fade *= (.39+.61*smoothstep(.12,.72,climate.x))*(1.-.53*climate.z);
        vec2 p = origin.xz + offset;
        vec2 relative = (origin.xz-cameraPosition.xz) + offset;
        vec3 up = normalize(model[1].xyz);
        ${flat ? `
        // A tangent plane on a very steep bank can cross the sky or the
        // opposite hillside. Keep only the contact patch as the tilt grows.
        float rise = -dot(up.xz,offset)/max(.25,up.y);
        fade *= smoothstep(.73,.957,up.y)*(1.-smoothstep(.9,2.5,abs(rise)));
        float height = origin.y + clamp(rise,-2.5,2.5);` : "float height = elevation(p);"}
        height += ${paved ? ".15" : ".031"};
        gl_Position = projectRelative(vec3(relative.x,height-cameraPosition.y,relative.y));
      }`,
    fragmentSource: `
      precision highp float;
      varying vec2 local;
      varying float fade;
      void main() {
        float d = length(local * vec2(1. + .33 * local.y,1.));
        float root = length((local+vec2(0.,.53))*vec2(1.4,2.4));
        float alpha = .49*(1.-smoothstep(.43,1.,d)) + .41*(1.-smoothstep(.02,.81,root));
        gl_FragColor = vec4(.023,.028,.06,fade*alpha);
      }`,
  }, { attributes: ["position"], uniforms: [...relativeUniforms], needAlphaBlending: true });
  light.bind(material);
  material.backFaceCulling = false;
  material.zOffset = -1;
  const mesh = MeshBuilder.CreateGround("shade.proto", { width: 2.2, height: 2, subdivisions: 4 }, scene);
  mesh.material = material;
  mesh.isVisible = false;
  mesh.isPickable = false;
  mesh.addLODLevel(128, null);
  return mesh;
}
