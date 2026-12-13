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

// Sky, the tree line and the darker road below it form a continuous
// environment on curved panels. Moving highlights use the sky's wind.
vec3 reflection(vec3 r) {
  float tree = .014 * sin(r.x * 46. + r.z * 33.) + .009 * sin(r.z * 97. + r.x * 114.);
  float ridge = r.y - .104 - .038 * sin(r.x * 17. - r.z * 7.) - tree;
  vec3 land = mix(vec3(.105,.112,.131), vec3(.323,.284,.186), smoothstep(-.44,-.21,r.y));
  land *= .56 + .47 * smoothstep(-.134,-.051,ridge);
  vec3 env = mix(land, zenith(r), smoothstep(-.037,.044,ridge));
  #ifdef MOVING_CLOUDS
    float cover = smoothstep(.42,.66,cloudBank(cloudUV(r)));
    env = mix(env,haze + .115*sunColor,.86 * cover * smoothstep(.085,.23,r.y));
  #else
    env += skyColor * .26 * smoothstep(.045,.23,ridge) * (1.-smoothstep(.25,.36,ridge));
  #endif
  float light = max(0.,dot(sunDir,r));
  return env + sunColor * (.33 * pow(light, 15.) + 1.44 * pow(light, 244.));
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 view = normalize(cameraPosition - vWorld);
  if (dot(n, view) < 0.) n = -n;
  vec3 r = reflect(-view, n);
  float grazing = pow(1. - clamp(dot(n, view), 0., 1.), 3.7);
  float sun = max(0., dot(n, sunDir));
  float spec = max(0., dot(r, sunDir));
  float height = clamp(.5 + .5 * n.y, 0., 1.);
  float light = .18 + .80 * skyColor.g;
  vec3 ambient = mix(vec3(.109,.118,.16), mix(skyColor,vec3(.91,.934,.987),.51)*light, height);
  vec3 illumination = ambient + sun * sunColor * .78;
  vec3 base = vSurface.rgb;
  float finish = vSurface.a;
  vec3 c = base * illumination;
  vec3 env = reflection(r);
  if (finish < .5) {
    float carbon = smoothstep(.045,.089,base.g);
    c += (.012 + .062*carbon + .148*grazing) * env + .124 * pow(spec, 26.);
    if (vLocal.y > .55 && vLocal.z < -1.48) {
      // Satin reflections and a subtle alternating weave on the aerofoil.
      vec2 uv = vec2(vLocal.x,vLocal.z+vLocal.y);
      float weave = sin((uv.x+uv.y)*386.) * sin((uv.x-uv.y)*231.);
      c += .138*env + vec3(.021+.013*weave);
    }
  } else if (finish < 1.5) {
    // Two broad lobes on the base colour and a narrow clear coat.
    float occlusion = mix(.36,1.,smoothstep(-.329,.241,vLocal.y));
    float waist = 1.-smoothstep(.031,.148,abs(vLocal.y-.164));
    float edge = pow(1.-abs(n.y),6.);
    float coat = .217 + .55*grazing + .081*edge;
    vec3 lacquer = pow(base,vec3(1.21)) * (illumination * 1.29 + .022);
    lacquer *= 1. - .13*waist*edge;
    c = (lacquer + coat*env) * occlusion;
    c += base*sunColor*.29*pow(spec,5.) + sunColor * (.37 * pow(spec, 51.) + .89 * pow(spec, 351.));
    // Light trapped between the body, fins and the inset number plate.
    float rear = smoothstep(1.84,2.12,-vLocal.z);
    float side = abs(vLocal.x);
    float plate = length(max(abs(vLocal.xy)-vec2(.267,.089),vec2(.0)));
    float pocket = 1.-smoothstep(.0,.034,plate);
    c *= 1.-rear*(.48*pocket+.27*(1.-smoothstep(.087,.133,vLocal.y))*(1.-smoothstep(.38,.66,side)));
    float led = (1.-smoothstep(.023,.099,abs(vLocal.y-.233))) * smoothstep(.16,.51,side);
    c += rear * led * (.078+.35*brake) * vec3(1.,.032,.008);
  } else if (finish < 2.5) {
    c = base * .61 + env * (.398 + .51 * grazing);
    if (vLocal.y > .319) {
      float edge = smoothstep(.573,.844,abs(vLocal.x));
      c *= 1.-.195*edge;
      c += vec3(.024,.039,.052)*height;
    }
    c += .25 * pow(spec, 190.);
  } else if (finish < 3.5) {
    c = base * (.29 * illumination + 1.6 * env);
    c += .57 * pow(spec, 81.);
  } else if (finish < 4.5) {
    float flutes = .059*cos(294.*vLocal.x) + .039*sin(307.*vLocal.y);
    float core = .54 + .52*smoothstep(.29,.89,base.r);
    float led = core * (.83 + .19*cos(138.*vLocal.y) + flutes + .494*brake);
    c = base * led + env*.14 + led*led*vec3(.117,.106,.059) + vec3(.217,.201,.036)*brake;
  } else if (finish < 5.5) {
    c = base + env*.052;
  } else if (finish < 6.5) {
    c = mix(c+env*.18, vec3(1.,.97,.88), reversing);
  } else {
    float lamp = .27 + .13*smoothstep(-.08,.07,vLocal.y);
    c = base * (.74*illumination + lamp) + env*.085;
  }
  // Round over the brightest glints before they clip to paper white.
  vec3 highlights = max(c - .805, vec3(0.));
  gl_FragColor = vec4(min(vec3(.805),c) + highlights/(1.+5.17*highlights),1.);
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
export function carShadow(scene: Scene, spec: CarSpec, light: Daylight) {
  const material = new ShaderMaterial("car.shadow", scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection, world;
      uniform vec3 sunDir;
      varying vec2 local, direction;
      void main() {
        local = position.xz;
        direction = vec2(dot(world[0].xyz,sunDir),dot(world[2].xyz,sunDir)) / (sunDir.y+.186);
        gl_Position = worldViewProjection * vec4(position, 1.);
      }`,
    fragmentSource: `
      precision highp float;
      varying vec2 local, direction;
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
        // Project the cabin and body onto the tarmac in the car's frame.
        float shell = roundedBox(local + .79*direction,halfSize-vec2(.207,.18)) - .155;
        float roof = roundedBox(local + 1.18*direction,vec2(.52,.831)) - .161;
        float penumbra = 1.-smoothstep(-.066,.304,min(roof,shell));
        shade = mix(shade,1.,penumbra*.447);
        vec2 delta = (p - vec2(.632,-halfSize.y-.14)) * vec2(2.6,1.86);
        float spill = brake * .28 * exp(-dot(delta,delta));
        gl_FragColor = vec4(mix(vec3(.016,.012,.033), vec3(.84,.032,.016), spill/(.001+spill+shade)),
          min(.96,shade+spill));
      }`,
  }, {
    attributes: ["position"],
    uniforms: ["worldViewProjection", "world", "sunDir"],
    needAlphaBlending: true,
  });
  material.setVector3("sunDir", light.sun);
  const w = spec.wheelLocalPos;
  material.setFloat("brake", 0);
  material.setArray2("halfSize", [spec.chassisHalf.x, spec.chassisHalf.z]);
  material.setArray4("wheels", [w.frontX, w.frontZ, w.rearX, -w.rearZ]);
  material.zOffset = -6;
  material.backFaceCulling = false;
  const mesh = MeshBuilder.CreateGround("car.contact", { width: 9.8, height: 12.4 }, scene);
  mesh.isPickable = false;
  mesh.material = material;
  return { shadow: mesh, projection: material };
}
