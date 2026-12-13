import { elevationGLSL } from "./elevation";
import { relativeGLSL, relativeUniforms } from "../render/relative";
import { DirectionalLight, MeshBuilder, Scene, ShaderMaterial, Vector3 } from "../babylon";

/** One instanced ground projection for the trees, rocks and cottages. Its
 * horizontal scale is the crown radius; Z is the depth of its shadow at noon.
 * Keep this independent of the prop's random local rotation. */
export function groundShade(scene: Scene, paved = false, flat = false) {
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
      uniform vec3 lightDirection;
      varying vec2 local;
      varying float fade;
      void main() {
        #ifdef INSTANCES
          mat4 model = mat4(world0,world1,world2,world3);
        #else
          mat4 model = world;
        #endif
        vec3 origin = model[3].xyz;
        vec2 axis = normalize(lightDirection.xz);
        vec2 across = vec2(axis.y,-axis.x);
        float reach = length(model[2].xyz) * clamp(.36 / -lightDirection.y,.85,1.92);
        vec2 offset = axis * (position.z+.53) * reach + across * length(model[0].xyz) * position.x;
        local = position.xz;
        fade = 1. - smoothstep(85.,260.,length(cameraPosition-origin));
        vec2 p = origin.xz + offset;
        vec2 relative = (origin.xz-cameraPosition.xz) + offset;
        float height = ${flat ? "0." : "elevation(p)"}+${paved ? ".15" : ".031"};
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
  const sun = scene.getLightByName("sun");
  if (sun instanceof DirectionalLight) material.setVector3("lightDirection", sun.direction);
  else material.setVector3("lightDirection", new Vector3(-0.42, -0.22, -1));
  material.backFaceCulling = false;
  material.zOffset = -1;
  const mesh = MeshBuilder.CreateGround("shade.proto", { width: 2.2, height: 2, subdivisions: 4 }, scene);
  mesh.material = material;
  mesh.isVisible = false;
  mesh.isPickable = false;
  mesh.addLODLevel(269, null);
  return mesh;
}
