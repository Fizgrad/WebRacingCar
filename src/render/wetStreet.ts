import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Matrix, Vector4 } from "@babylonjs/core/Maths/math.vector";
import { Color4, FreeCamera, Plane, Vector3, type Scene, type ShaderMaterial } from "../babylon";
import type { Network } from "../world/fengjie/network";
import type { Daylight } from "./daylight";

function mirror(scene: Scene, asphalt: ShaderMaterial) {
  const eye = new FreeCamera("road.reflectedEye",new Vector3(),scene);
  eye.detachControl();
  const target = new RenderTargetTexture("road.reflection",{width:896,height:504},scene);
  target.activeCamera = eye;
  target.renderParticles = target.renderSprites = false;
  target.clearColor = new Color4(0,0,0,0);
  const view = new Matrix(), lens = new Matrix(), reflect = new Matrix();
  target.renderListPredicate = mesh => {
    const name = mesh.material?.name;
    // Never include the road itself, the water or the vehicle probes.
    // The mast and the tower belong to one long bridge mesh.
    if (name === "fengjie.riverfront") return true;
    if (name !== "county.masonry" && name !== "county.facade" &&
        name !== "fengjie.homes" && name !== "verge.leaf") return false;
    const b = mesh.getBoundingInfo().boundingSphere;
    return Vector3.DistanceSquared(eye.position,b.centerWorld) < (b.radiusWorld+129)**2;
  };
  target.onBeforeRenderObservable.add(() => scene.setTransformMatrix(view,lens));
  const visible: Scene["meshes"] = [];
  target.getCustomRenderList = (_,meshes) => {
    visible.length = 0;
    if (meshes) for (const mesh of meshes) {
      if (!mesh.isWorldMatrixFrozen || mesh.hasInstances || scene.skipFrustumClipping ||
          mesh.isInFrustum(scene.frustumPlanes)) visible.push(mesh);
    }
    return visible;
  };
  scene.customRenderTargets.push(target);
  asphalt.setTexture("streetView",target);
  return {
    aim(plane:Plane) {
      const camera = scene.activeCamera!;
      target.cameraForLOD = camera;
      Matrix.ReflectionToRef(plane,reflect);
      reflect.multiplyToRef(camera.getViewMatrix(),view);
      lens.copyFrom(camera.getProjectionMatrix());
      // The road and the scenery both subtract the eye in world space.
      // Use a separate eye so the mirrored rays start below the slope.
      Vector3.TransformCoordinatesToRef(camera.globalPosition,reflect,eye.position);
    },
    dispose() {
      target.dispose();
      eye.dispose();
    },
  };
}

/** Only the patch under the camera is locally planar. Taper the reflection
 * with height error on adjoining streets, crests and underpasses. */
export function wetStreet(scene: Scene, light: Daylight, map: Network, asphalt: ShaderMaterial) {
  const plane = new Plane(0,1,0,0), equation = new Vector4();
  asphalt.setVector4("streetPlane",equation);
  let pass: ReturnType<typeof mirror> | undefined;
  function release() {
    equation.set(0,0,0,0);
    if(light.noise) asphalt.setTexture("streetView",light.noise);
    else asphalt.removeTexture("streetView");
    pass?.dispose();
    pass=undefined;
  }
  release();
  const observer = scene.onBeforeRenderObservable.add(()=>{
    if(light.quality.tier<2 || light.weather!=="rain" || !scene.activeCamera) {
      if(pass) release();
      return;
    }
    const {x,y,z}=scene.activeCamera.globalPosition;
    const p=map.nearest(x,z,36,y);
    if(!p || y-p.y>21 || y-p.y<.08) {
      if(pass) release();
      return;
    }
    const a=p.road.at(p.s-5), b=p.road.at(p.s+5);
    const grade=(a.y-b.y)/(b.s-a.s);
    const n=plane.normal.set(grade*Math.sin(p.yaw),1,grade*Math.cos(p.yaw)).normalize();
    plane.d=-(p.x*n.x+p.y*n.y+p.z*n.z);
    equation.set(n.x,n.y,n.z,plane.d);
    pass??=mirror(scene,asphalt);
    pass.aim(plane);
  });
  return {
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      release();
    },
  };
}

export const streetReflectionGLSL = `
uniform sampler2D streetView;
uniform vec4 streetPlane;
varying vec3 streetClip;
vec3 puddle(vec3 color, vec3 normal, vec2 ripple, float wet, float dist) {
  if(streetPlane.y<.5 || climate.z<.5 || dist>69.) return color;
  float off=dot(streetPlane,vec4(toSurface+cameraPosition,1.));
  float area=(1.-smoothstep(.066,.63,abs(off)))*(1.-smoothstep(24.,68.,dist));
  area*=smoothstep(.988,.999,dot(normal,streetPlane.xyz));
  vec2 uv=.5+.5*streetClip.xy/streetClip.z;
  vec2 safe=smoothstep(vec2(.002),vec2(.072),min(uv,1.-uv));
  area*=safe.x*safe.y;
  if(area<.001) return color;
  // A broken, mostly vertical reflection in shallow water. The rough
  // aggregate diffuses the image most where the water film is thin.
  float rough=.008+.052*(1.-wet);
  uv+=ripple*vec2(.31,1.)*rough;
  vec2 stepY=vec2(.0,rough*.37);
  vec4 shop=.4*texture2D(streetView,uv);
  shop+=.21*(texture2D(streetView,uv-stepY)+texture2D(streetView,uv+stepY));
  shop+=.09*(texture2D(streetView,uv-2.*stepY)+texture2D(streetView,uv+2.*stepY));
  float film=.62+.46*smoothstep(-.19,.21,ripple.y+.33*ripple.x);
  float strength=area*wet*(.36+.72*wet)*film;
  vec3 flare=max(vec3(0.),shop.rgb-.29);
  return color*(1.-.4*strength*shop.a)+strength*(.39*shop.rgb+.68*flare);
}
`;
