import { terrainGridGLSL } from "./terrainGrid";
import { groveFragmentGLSL, groveVertexGLSL } from "./grove";
import { limestoneGLSL } from "./geology";
import { forestGLSL } from "./forest";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Color4, ShaderMaterial, type Scene } from "../babylon";
import { daylightGLSL, type Daylight } from "./daylight";
import { coverageGLSL, relativeGLSL, relativeUniforms, valleyMistGLSL } from "./relative";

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
          point.xz += branchWind(point+cameraPosition,wind.z);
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
        ${coverageGLSL}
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
            float alpha = groveOpacity(length(point.xz));
            if (branchUV.x>=0.) {
              vec3 spray = branchTexture(length(ray),alpha);
              lit *= .42+.96*spray.b;
            }
            fadeOut(1.-alpha);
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
    attributes: ["position","normal",...(bank ? [] : ["color"]),...(grove ? ["uv","uv2"] : []),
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
    return !mesh.isBlocked;
  };
  scene.customRenderTargets.push(target);
  return {
    target,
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
  });
  if (light.noise) water.setTexture("riverView",light.noise);
  water.onDisposeObservable.addOnce(() => {
    scene.onBeforeRenderObservable.remove(observer);
    pass?.dispose();
  });
}
