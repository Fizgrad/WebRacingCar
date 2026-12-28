import { terrainGridGLSL } from "./terrainGrid";
import { groveFragmentGLSL, groveVertexGLSL } from "./grove";
import { limestoneGLSL } from "./geology";
import { forestGLSL } from "./forest";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Color4, ShaderMaterial, type Scene } from "../babylon";
import { daylightGLSL, type Daylight } from "./daylight";
import { coverageGLSL, relativeGLSL, relativeUniforms, valleyMistGLSL } from "./relative";
import { visibilityStats } from "./visibility";

// Looking into the river is equivalent to drawing the shoreline upside
// down below y=0. Use the main camera's actual lens, including photo mode.
// Transparent pixels leave room for the analytic sky and its sun streak.
function reflectionMaterial(scene: Scene, light: Daylight, kind: "bank" | "ridge" | "grove" | "stone" | "objects") {
  const bank = kind==="bank" || kind==="ridge", grove = kind==="grove";
  const material = new ShaderMaterial("river."+kind, scene, {
    vertexSource: `
      precision highp float;
      #ifdef INSTANCES
        attribute vec4 world0,world1,world2,world3;
      #else
        uniform mat4 world;
      #endif
      attribute vec3 position, normal;
      #ifdef GRID
        attribute vec2 uv,uv2,uv3;
        ${terrainGridGLSL}
      #endif
      #ifndef BANK
        attribute vec4 color;
      #endif
      #ifdef GROVE
        uniform vec3 wind;
        ${groveVertexGLSL}
      #endif
      ${relativeGLSL}
      varying vec4 pigment;
      varying vec3 face, point;
      void main() {
        #ifdef INSTANCES
          mat4 world = mat4(world0,world1,world2,world3);
        #endif
        point = relativePoint(world,position);
        #ifdef GROVE
          point.xz += branchWind(point+cameraPosition,world[3].xz-cameraPosition.xz,wind.z);
        #endif
        face = mat3(world)*normal;
        #ifdef GRID
          fitTerrain(world[3].xyz+position,uv2,uv3,uv.y,point,face);
        #endif
        #ifndef BANK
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
      #ifdef BANK
        ${forestGLSL}
      #elif defined(GROVE)
        ${groveFragmentGLSL}
      #elif defined(STONE)
        ${limestoneGLSL}
        ${coverageGLSL}
      #endif
      varying vec4 pigment;
      varying vec3 face, point;
      void main() {
        float y = -point.y-cameraPosition.y;
        if (y<.03) discard;
        vec3 n = normalize(face);
        vec3 ray = vec3(point.x,y-cameraPosition.y,point.z);
        vec3 pos = cameraPosition+ray;
        #ifdef BANK
          vec3 land = mountainSurface(pos,n,ray,vec2(0.));
          gl_FragColor = vec4(land,1.);
        #else
          float sun = max(0.,dot(n,sunDir));
          vec3 lit = pigment.rgb*(.13 + skyColor*(.46+.19*n.y) + .71*sun*sunColor);
          #ifdef GROVE
            vec3 spray = branchTexture(length(ray));
            if (branchUV.x>=0.) {
              lit *= .42+.96*spray.b;
            }
          #elif defined(STONE)
            float d = length(ray);
            float end = pigment.a>1.5 ? 76. : 177.;
            fadeOut(smoothstep(.59*end,end,d));
            if (dot(n,ray)>0.) n=-n;
            lit = limestone(pos,n,d)*pigment.rgb;
          #endif
          lit *= valleyLight(pos);
          if (abs(pigment.a-6.)<.5) lit=mix(lit,vec3(1.,.83,.52),1.-smoothstep(.23,.736,climate.x));
          float fog = valleyMist(ray,cameraPosition);
          gl_FragColor = vec4(mix(lit,airAlong(ray,cameraPosition),fog),1.);
        #endif
      }`,
  }, {
    defines: kind==="bank" ? ["#define GRID","#define BANK"] : ["#define "+(bank ? "BANK" : kind.toUpperCase())],
    attributes: ["position","normal",...(bank ? [] : ["color"]),...(grove ? ["uv","uv2","uv3"] : []),
      ...(kind==="bank" ? ["uv","uv2","uv3","parentSurface"] : [])],
    uniforms: [...relativeUniforms],
  });
  material.backFaceCulling = false;
  light.bind(material);
  if (kind==="bank") material.setVector3("terrainFocus",light.terrainFocus);
  if (grove || bank) {
    for (const name of bank ? ["forest"] : ["branches","leafSpray"]) {
      const texture = scene.getTextureByName("fengjie."+name);
      if (texture) material.setTexture(bank ? "crowns" : name,texture);
    }
  }
  return material;
}

function mirror(scene: Scene, light: Daylight) {
  const bank = reflectionMaterial(scene,light,"bank");
  const ridge = reflectionMaterial(scene,light,"ridge");
  const grove = reflectionMaterial(scene,light,"grove");
  const stone = reflectionMaterial(scene,light,"stone");
  const objects = reflectionMaterial(scene,light,"objects");
  const engine = scene.getEngine();
  // The water shader filters several taps across a moving ripple. Keep
  // that pass below the main view's pixel count, including small screens.
  const size = () => ({
    width: Math.min(1536,Math.max(320,64*Math.ceil(engine.getRenderWidth(true)/96))),
    height: Math.min(864,Math.max(192,32*Math.ceil(engine.getRenderHeight(true)/48))),
  });
  const target = new RenderTargetTexture("river.reflection",size(),scene);
  target.refreshRate = 0;
  target.clearColor = new Color4(0,0,0,0);
  target.renderParticles = false;
  target.renderSprites = false;
  const assigned = new WeakSet<Scene["meshes"][number]>();
  target.renderListPredicate = mesh => {
    if (!mesh.isVisible || !mesh.isEnabled()) return false;
    const name = mesh.material?.name;
    const land = mesh.name==="fengjie.terrain" || name==="fengjie.ridges";
    const foliage = name==="fengjie.leaves" && mesh.getBoundingInfo().boundingBox.minimumWorld.y<38;
    const rock = name==="fengjie.limestone";
    if (!land && !foliage && !rock && name!=="fengjie.riverfront" && name!=="fengjie.vessel" && name!=="fengjie.homes" &&
        name!=="county.facade" && name!=="county.masonry") return false;
    // Include the alternate LOD in the material override but let Babylon
    // select just one mesh for each physical structure.
    if (!assigned.has(mesh)) {
      const material = name==="fengjie.ridges" ? ridge : land ? bank : foliage ? grove : rock ? stone : objects;
      target.setMaterialForRendering(mesh,material);
      assigned.add(mesh);
    }
    if (mesh.isBlocked) return false;
    // The vertex shader mirrors y across the Yangtze. Test the reflected
    // box, not the object's direct visibility from the driver's seat.
    if (!land && mesh.isWorldMatrixFrozen && !mesh.hasInstances && !scene.skipFrustumClipping) {
      const {centerWorld:p,extendSizeWorld:r} = mesh.getBoundingInfo().boundingBox;
      for (const plane of scene.frustumPlanes) {
        const n = plane.normal;
        if (n.x*p.x-n.y*p.y+n.z*p.z+plane.d+Math.abs(n.x)*r.x+
            Math.abs(n.y)*r.y+Math.abs(n.z)*r.z < -2) return false;
      }
    }
    return true;
  };
  scene.customRenderTargets.push(target);
  return {
    target,
    update() {
      if (visibilityStats(scene).dry) return;
      const next = size();
      if (next.width!==target.getRenderWidth() || next.height!==target.getRenderHeight()) target.resize(next);
      target.resetRefreshCounter();
    },
    dispose() {
      target.dispose();
      bank.dispose();
      ridge.dispose();
      grove.dispose();
      stone.dispose();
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
    pass?.update();
  });
  if (light.noise) water.setTexture("riverView",light.noise);
  water.onDisposeObservable.addOnce(() => {
    scene.onBeforeRenderObservable.remove(observer);
    pass?.dispose();
  });
}
