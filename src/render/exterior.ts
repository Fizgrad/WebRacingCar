import { Scene, ShaderMaterial } from "../babylon";
import { groundMistGLSL, type Daylight } from "./daylight";
import { valleyMistGLSL } from "./relative";

/** Weathering at real-world scale on the existing vertex colours. World
 * coordinates keep the surface continuous across separate concrete panels. */
export function exterior(scene: Scene, daylight: Daylight, name: string, memory = false) {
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
      uniform vec3 cameraPosition;
      varying vec3 worldPos, n, pigment;
      varying float finish, height;
      #ifdef MEMORY
        varying vec3 local;
      #endif
      void main() {
        #ifdef INSTANCES
          mat4 model = mat4(world0,world1,world2,world3);
        #else
          mat4 model = world;
        #endif
        worldPos = (model*vec4(position,1.)).xyz;
        #ifdef HILLSIDE
          // Collapse each distant prop at its foot. Whitening it against
          // a nearby dark slope makes disconnected flecks on switchbacks.
          vec3 origin = model[3].xyz;
          float fade = smoothstep(139.,181.,distance(origin,cameraPosition));
          worldPos = mix(worldPos,origin-vec3(0.,1.,0.),fade);
        #endif
        finish = color.a;
        height = worldPos.y - model[3].y;
        #ifdef MEMORY
          local = position;
          mat3 m = mat3(model);
          n = mat3(cross(m[1],m[2]),cross(m[2],m[0]),cross(m[0],m[1])) * normal;
        #else
          n = mat3(model)*normal;
        #endif
        pigment = color.rgb;
        gl_Position = viewProjection*vec4(worldPos,1.);
      }`,
    fragmentSource: `
      precision highp float;
      uniform vec4 vFogInfos;
      uniform vec3 cameraPosition, sunDir, sunColor, skyColor, haze, climate;
      uniform sampler2D noiseMap;
      uniform vec3 wind;
      ${groundMistGLSL}
      ${valleyMistGLSL}
      varying vec3 worldPos, n, pigment;
      varying float finish, height;
      #ifdef MEMORY
        varying vec3 local;
      #endif
      void main() {
        vec3 view = cameraPosition - worldPos;
        float distanceToEye = length(view);
        view = normalize(view);
        vec3 face = normalize(n);
        if (dot(face,view) < 0.) face = -face;
        vec2 p = vec2(worldPos.x + .79*worldPos.z, worldPos.y);
        if (abs(face.y) > .69) p = worldPos.xz;
        #ifdef MEMORY
          p = local.xy + vec2(.61,-.13)*local.z;
          if (abs(face.y) > .69) p = local.xz;
        #endif
        vec4 fine = texture2D(noiseMap, p * .31);
        vec4 porous = texture2D(noiseMap, p * .076);
        vec4 runs = texture2D(noiseMap, p * vec2(.097,.009));
        float rain = smoothstep(.51,.82,runs.g);
        float ao = .46 + .54*smoothstep(.03,.67,height+.079*porous.g);
        float surface = .97 + (fine.g-.5)*.14 + .25*(fine.r-.5) + .21*(porous.b-.5) - rain*.11;
        vec3 color = pigment*surface;
        vec3 sky = mix(vec3(.232,.208,.221), skyColor, .5+.5*face.y);
        float key = max(0.,dot(face,sunDir));
        float light = max(0.,dot(reflect(-view,face),sunDir));
        float rim = pow(max(0.,1.-dot(face,view)),3.);
        color *= .17 + sky*.94 + .85*key*sunColor;
        color += (.041+.051*rim)*skyColor + sunColor*.267*pow(light,25.);
        #ifdef MEMORY
          // The geometry is animated, so grain is locked to the object, not
          // projected from the roadside. Reflect the same sky as the car.
          vec3 bounce = reflect(-view, face);
          float skyWeight = smoothstep(-.23,.24,bounce.y);
          vec3 horizon = mix(vec3(.19,.145,.16), mix(haze,skyColor,skyWeight), skyWeight);
          float streak = texture2D(noiseMap,p*vec2(.043,.72)).g;
          float fresnel = .09 + .91*rim;
          float glint = pow(light,84.);
          if (finish > 6.5) {
            // Pebbled hide, dark in the folds.
            float scales = smoothstep(.27,.67,fine.g);
            color *= .87 + .16*scales + .09*porous.g;
          } else if (finish > 5.5) {
            color = pigment*(.96+.16*rim);
          } else if (finish > 4.5) {
            float grain = sin(p.y*132.+streak*5.+13.*porous.b);
            color *= .92 + .21*streak + .056*grain*(1.-smoothstep(4.,18.,distanceToEye));
          } else if (finish > 3.5) {
            color = color*(.94+.11*fine.g) + skyColor*.083*rim;
          } else if (finish > 2.5) {
            color = mix(color,pigment*horizon*(1.04+.32*skyWeight),.43+.29*rim)
                  + .12*fresnel*horizon + .6*sunColor*glint;
          } else if (finish > 1.5) {
            color += .29*fresnel*horizon + .37*sunColor*glint;
          } else {
            float pits = smoothstep(.53,.84,porous.b+.25*(fine.g-.5));
            color *= 1.-.23*pits;
          }
        #endif
        #ifndef MEMORY
          // Reflectors respond to headlights near the driver's line of sight.
          if (finish > 5.5 && finish < 6.5) {
            float returnLight = pow(max(dot(face,view),0.),8.);
            color = pigment*(.55+.84*returnLight) + .14*returnLight;
          }
        #endif
        color *= ao;
        // Flat road paint remains lit by the sky instead of ground spill.
        if (height<.113 && face.y>.94) color = pigment*(.65+.27*fine.r+.092*fine.g);
        color = mix(color,haze+.054*sunColor,groundMist(worldPos,distanceToEye));
        #ifdef HILLSIDE
          float fog = valleyMist(distanceToEye,worldPos.y)+.073*smoothstep(37.,157.,distanceToEye);
        #else
          float fog = .64*smoothstep(vFogInfos.y,vFogInfos.z,distanceToEye);
          fog = max(fog,.88*smoothstep(105.,165.,distanceToEye));
        #endif
        gl_FragColor = vec4(mix(color,haze,fog),1.);
      }`,
  }, {
    defines: [memory ? "#define MEMORY" : "", daylight.county ? "#define HILLSIDE" : ""].filter(Boolean),
    attributes: ["position", "normal", "color"],
    uniforms: ["world", "viewProjection", "cameraPosition"],
  });
  mat.backFaceCulling = false;
  daylight.bind(mat);
  return mat;
}
