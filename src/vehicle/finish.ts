import { MeshBuilder, Scene, ShaderMaterial } from "../babylon";
import { cloudGLSL, Daylight, daylightGLSL } from "../render/daylight";
import type { CarSpec } from "./cars";

const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
uniform mat4 world, worldViewProjection;
varying vec3 vNormal, vWorld, vLocal;
varying vec4 vSurface;
void main() {
  vNormal = mat3(world) * normal;
  vWorld = (world * vec4(position, 1.)).xyz;
  vLocal = position;
  vSurface = color;
  gl_Position = worldViewProjection * vec4(position, 1.);
}
`;

const fragmentSource = `
precision highp float;
${daylightGLSL}
#ifdef MOVING_CLOUDS
${cloudGLSL}
#endif
uniform vec3 cameraPosition;
uniform float brake, reversing;
varying vec3 vNormal, vWorld, vLocal;
varying vec4 vSurface;

// A distant horizon and a soft bank of cloud reflected by curved panels.
vec3 reflection(vec3 r) {
  float slope = r.y - .094 - .036 * sin(r.x * 16.) - .021 * sin(r.z * 38.);
  vec3 env = mix(vec3(.065, .074, .094), zenith(r), smoothstep(-.035, .028, slope));
  float light = max(0., dot(sunDir, r));
  env += sunColor * (.38 * pow(light, 12.) + 1.7 * pow(light, 240.));
  float bank = .27 + .08 * sin(r.x * 19. + 8.*r.z);
  env += skyColor * .29 * smoothstep(.07,.24,slope) * (1.-smoothstep(.25,.36,slope));
  return env + skyColor * .16 * (1.-smoothstep(.0,.167,abs(r.y-bank)));
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 view = normalize(cameraPosition - vWorld);
  if (dot(n, view) < 0.) n = -n;
  vec3 r = reflect(-view, n);
  float grazing = pow(1. - clamp(dot(n, view), 0., 1.), 4.);
  float sun = max(0., dot(n, sunDir));
  float spec = max(0., dot(r, sunDir));
  float height = clamp(.5 + .5 * n.y, 0., 1.);
  float light = .22 + .60 * skyColor.g;
  vec3 ambient = mix(vec3(.25,.24,.3), vec3(.8,.89,1.) * light * 1.45, height);
  vec3 illumination = ambient + sun * sunColor * .73;
  vec3 base = vSurface.rgb;
  float finish = vSurface.a;
  vec3 c = base * illumination;
  if (finish < .5) {
    // Rubber and satin carbon.
    c += (.012 + .11 * grazing) * reflection(r) + .09 * pow(spec, 26.);
  } else if (finish < 1.5) {
    float occlusion = smoothstep(-.32, .25, vLocal.y);
    c = base * (illumination * .94 + .12) * mix(.49, 1., occlusion);
    c += reflection(r) * (.13 + .55 * grazing);
    c += sunColor * (.4 * pow(spec, 32.) + .8 * pow(spec, 210.));
  } else if (finish < 2.5) {
    c = base * .72 + reflection(r) * (.31 + .64 * grazing);
    #ifdef MOVING_CLOUDS
      float cloud = smoothstep(.46,.62,cloudBank(cloudUV(r)));
      c += haze * cloud * .21 * smoothstep(.01,.21,r.y);
    #endif
    c += .36 * pow(spec, 190.);
  } else if (finish < 3.5) {
    c = base * (.63 * illumination + 1.1 * reflection(r));
    c += .4 * pow(spec, 80.);
  } else if (finish < 4.5) {
    c = base * (.75 + .48 * brake) + vec3(.1,.21,.11) * brake;
  } else if (finish < 5.5) {
    c = base;
  } else {
    c = mix(c, vec3(1.,.97,.88), reversing);
  }
  gl_FragColor = vec4(c, 1.);
}
`;

export function carFinish(scene: Scene, daylight: Daylight): ShaderMaterial {
  const mat = new ShaderMaterial("car.finish", scene, { vertexSource, fragmentSource }, {
    attributes: ["position", "normal", "color"],
    defines: daylight.noise ? ["#define MOVING_CLOUDS"] : [],
    uniforms: ["world", "worldViewProjection", "cameraPosition"],
  });
  mat.backFaceCulling = false;
  mat.setFloat("brake", 0);
  mat.setFloat("reversing", 0);
  daylight.bind(mat);
  return mat;
}

/** Soft projected chassis and tyre contact. No shadow maps or render targets. */
export function carShadow(scene: Scene, spec: CarSpec) {
  const material = new ShaderMaterial("car.shadow", scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      varying vec2 local;
      void main() {
        local = position.xz;
        gl_Position = worldViewProjection * vec4(position, 1.);
      }`,
    fragmentSource: `
      precision highp float;
      varying vec2 local;
      uniform vec2 halfSize;
      uniform vec4 wheels;
      uniform float brake;
      float roundedBox(vec2 p, vec2 size) {
        vec2 d = abs(p) - size;
        return length(max(d, vec2(0.))) + min(max(d.x, d.y), 0.);
      }
      void main() {
        vec2 p = vec2(abs(local.x), local.y);
        float tyres = min(roundedBox(p - wheels.xy, vec2(.13,.15)),
                          roundedBox(p - wheels.zw, vec2(.15,.15)));
        float body = roundedBox(p, halfSize - vec2(.42)) - .32;
        float shade = .35 * (1. - smoothstep(-.55,.65,body));
        shade += .48 * (1. - smoothstep(-.28,.16,body));
        shade = max(shade, .92 * (1. - smoothstep(-.02,.18,tyres)));
        vec2 delta = (p - vec2(.632,-halfSize.y-.14)) * vec2(2.6,1.86);
        float spill = brake * .28 * exp(-dot(delta,delta));
        gl_FragColor = vec4(mix(vec3(.016,.012,.033), vec3(.84,.032,.016), spill/(.001+spill+shade)),
          min(.96,shade+spill));
      }`,
  }, {
    attributes: ["position"],
    uniforms: ["worldViewProjection"],
    needAlphaBlending: true,
  });
  const w = spec.wheelLocalPos;
  material.setFloat("brake", 0);
  material.setArray2("halfSize", [spec.chassisHalf.x, spec.chassisHalf.z]);
  material.setArray4("wheels", [w.frontX, w.frontZ, w.rearX, -w.rearZ]);
  material.zOffset = -6;
  material.backFaceCulling = false;
  const mesh = MeshBuilder.CreateGround("car.contact", { width: 3.6, height: 7.4 }, scene);
  mesh.isPickable = false;
  mesh.material = material;
  return { shadow: mesh, projection: material };
}
