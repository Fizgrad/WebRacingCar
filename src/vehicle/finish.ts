import { MeshBuilder, Scene, ShaderMaterial } from "../babylon";
import { cloudGLSL, Daylight, daylightGLSL, moonGLSL } from "../render/daylight";
import { streetShadeGLSL, type StreetShade } from "../render/streetShade";
import type { CarSpec } from "./cars";
import { rimScale } from "./wheels";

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
${moonGLSL}
#ifdef STREET_SHADE
${streetShadeGLSL}
#endif
#ifdef MOVING_CLOUDS
${cloudGLSL}
#endif
uniform vec3 cameraPosition;
uniform float brake, reversing, rollSpeed;
uniform vec3 dimensions;
varying vec3 vNormal, vWorld, vLocal;
varying vec4 vSurface;

// A darker, broken line of trees between the road and the bright sky.
// Near silhouettes shift with the body, distant clouds follow the sky's wind.
vec3 reflection(vec3 r) {
  vec2 q = r.xz * .19 + .0041*vWorld.xz;
  float terrain = .5, foliage = .5;
  #ifdef MOVING_CLOUDS
    vec4 trees = texture2D(noiseMap,q);
    terrain = trees.b;
    foliage = trees.g;
  #endif
  float ridge = r.y - .109 - .091*(terrain-.5) - .072*(foliage-.5);
  float lit = .34+.66*daylightStrength();
  vec3 verge = mix(vec3(.126,.145,.155), vec3(.324,.278,.198), smoothstep(-.53,-.16,r.y));
  vec3 land = mix(verge,vec3(.049,.069,.076),smoothstep(-.163,-.087,ridge));
  land *= lit + .167*foliage;
  vec3 env = mix(land, zenith(r), smoothstep(-.015,.02,ridge));
  #ifdef MOVING_CLOUDS
    float cover = smoothstep(.451,.646,cloudBank(cloudUV(r)));
    env += vec3(.822,.733,.656) * moonReflection(r);
    env = mix(env,haze + .135*sunColor,.82 * cover * smoothstep(.093,.205,r.y));
  #endif
  float light = max(0.,dot(sunDir,r));
  return env + sunColor * (.43 * pow(light, 12.) + 1.31 * pow(light, 219.));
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
  bool wheel = vSurface.a > 15.;
  float finish = wheel ? floor(vSurface.a)-16. : vSurface.a;
  vec3 c = base * illumination;
  vec3 env = reflection(r);
  if (finish < .5) {
    float carbon = smoothstep(.045,.089,base.g);
    c += (.012 + .062*carbon + .148*grazing) * env + .124 * pow(spec, 26.);
    #ifndef STREET_VEHICLE
    if (vLocal.y > .55 && vLocal.z < -1.48) {
      // Satin reflections and a subtle alternating weave on the aerofoil.
      vec2 uv = vec2(vLocal.x,vLocal.z+vLocal.y);
      float weave = sin((uv.x+uv.y)*386.) * sin((uv.x-uv.y)*231.);
      c += .155*env + vec3(.024+.011*weave);
    }
    #endif
  } else if (finish < 1.5) {
    // A coloured, fine-grained base coat under a clear specular layer.
    // Curved panels reflect light primarily at grazing angles. Overspray
    // and the metal flakes are locked to the shell rather than the road.
    float side = abs(vLocal.x);
    float occlusion = mix(.31,1.,smoothstep(-.331,.28,vLocal.y));
    float waist = 1.-smoothstep(.017,.15,abs(vLocal.y-.188));
    float edge = pow(1.-abs(n.y),5.);
    float coat = .156 + .655*grazing + .108*edge;
    float facing = clamp(dot(n,view),.0,1.);
    vec3 pigment = pow(base,vec3(1.34));
    float grain = 0.;
    #ifdef MOVING_CLOUDS
      vec2 uv = vLocal.xy + vLocal.z * vec2(.79,.47);
      grain = texture2D(noiseMap,uv*.968).r-.5;
    #endif
    vec3 lacquer = pigment * (illumination * 1.10 + .047);
    lacquer *= (.973 + .19*facing - .173*waist*edge);
    lacquer += base * (.183+.49*grain) * pow(spec,5.);
    c = (lacquer * (1.-.38*coat) + coat*env) * occlusion;
    c += sunColor * (.28 * pow(spec, 34.) + 1.11 * pow(spec, 323.));
    #ifdef STREET_VEHICLE
    // A soft reflection rolls across curved shoulders. Suppress it on
    // flat upright panels such as the walls of the cargo box.
    float flank = smoothstep(.11,.46,abs(n.x)) * (1.-smoothstep(.35,.79,abs(n.y)));
    float shoulder = smoothstep(-.12,.12,n.y)*(1.-smoothstep(.15,.41,n.y));
    c += flank * shoulder * (.025+.053*sun) * skyColor;
    c *= 1.-.13*flank*(1.-smoothstep(-.15,.23,vLocal.y));
    #else
    // The curved top of the bumper and lip under the lamps catch the
    // horizon. Under the engine lid the same lacquer falls into shade.
    float deck = smoothstep(1.49,1.93,-vLocal.z)*(1.-smoothstep(.495,.616,vLocal.y));
    float shade = (1.-smoothstep(.484,.805,side)) * smoothstep(.18,.89,n.y);
    c *= 1.-.27*shade*deck;
    float bumper = smoothstep(1.63,2.07,-vLocal.z);
    float line = abs(vLocal.y - .118 - .04*side*side);
    c += bumper * smoothstep(.218,.617,side) * exp(-line*47.) * skyColor*.146;
    c *= 1.-.29*bumper*(1.-smoothstep(.0,.082,abs(vLocal.y-.182)));
    // Light trapped between the body, fins and the inset number plate.
    float rear = smoothstep(1.84,2.12,-vLocal.z);
    float plate = length(max(abs(vLocal.xy)-vec2(.267,.089),vec2(.0)));
    float pocket = 1.-smoothstep(.0,.034,plate);
    c *= 1.-rear*(.48*pocket+.27*(1.-smoothstep(.087,.133,vLocal.y))*(1.-smoothstep(.38,.66,side)));
    float led = (1.-smoothstep(.023,.099,abs(vLocal.y-.233))) * smoothstep(.16,.51,side);
    c += rear * led * (.078+.35*brake) * vec3(1.,.032,.008);
    #endif
    // Low sun catches the ridge of the rear quarters and roof.
    float back = smoothstep(.08,.88,dot(-view,sunDir));
    c += sunColor*(.09+.39*back)*grazing*smoothstep(.0,.63,n.y+.23)*(1.-.7*climate.z);
    if (finish > 1.002) {
      float along = vLocal.x + .72*vLocal.z;
      float y = vLocal.y + .084*along + .008*sin(15.*along);
      float score = abs(sin(y*177.+grain*1.4)+.37*sin(y*62.));
      float dent = smoothstep(.0,.36,finish-1.);
      float lines = (1.-smoothstep(.07,.39,score))*smoothstep(-.42,.14,grain);
      c = mix(c,vec3(.51,.483,.441)*illumination,dent*(.14+.85*lines));
    }
  } else if (finish < 2.5) {
    // Dark cabin behind coated glass. A ceramic frit at the edge, headrests
    // and fine heater traces read through the reflection at shallow angles.
    #ifdef STREET_VEHICLE
    // Normalise the shaded cabin to each vehicle's own roof. Keep the
    // coloured seat and curtain panels visible through the glass coating.
    float h = (vLocal.y+.46)/dimensions.y;
    float edge = smoothstep(.66,.93,abs(vLocal.x)/dimensions.x);
    vec3 tint = mix(vec3(.042,.057,.068),vec3(.128,.176,.213), smoothstep(.41,.92,h));
    float window = smoothstep(.43,.66,h)*(1.-.54*edge);
    c = base*(.57+.22*light) + tint*window*(.36+.44*light);
    c += env * (.169+.56*grazing+.052*height);
    if (vLocal.z < -.56 && n.z < -.32 && h > .51 && dimensions.y < 2.) {
      float heater = 1.-smoothstep(.03,.19,abs(sin(vLocal.y*62.+vLocal.x*vLocal.x)));
      c += vec3(.047,.036,.028)*heater*(1.-edge);
    }
    #else
    float pane = smoothstep(.284,.414,vLocal.y);
    float edge = smoothstep(.466,.699,abs(vLocal.x));
    float window = smoothstep(.314,.49,vLocal.y) * (1.-smoothstep(.714,.871,abs(vLocal.x)));
    // Rounded bucket seats and harness slots seen through the tint.
    vec2 seat = vec2(abs(abs(vLocal.x)-.329),vLocal.y-.533);
    float width = mix(.142,.081,smoothstep(-.06,.089,seat.y));
    float bucket = length(max(vec2(.0),vec2(seat.x-width,seat.y-.092)));
    float slot = length(max(vec2(.0),abs(seat-vec2(.058,-.016))-vec2(.018,.012)));
    float shade = 1.-.71*(1.-smoothstep(.023,.053,bucket))*window;
    vec3 interior = mix(vec3(.035,.047,.061), vec3(.119,.157,.174), height) * shade;
    interior += vec3(.049,.051,.052)*(1.-smoothstep(.0,.016,slot))*window;
    float transmission = pane * (1.-.63*edge) * (1.-grazing);
    c = mix(base*.57,interior,transmission) + env*(.215+.61*grazing);
    c *= 1.-.31*edge*pane;
    if (vLocal.z < -.57 && vLocal.y > .474) {
      float heater = 1.-smoothstep(.04,.25,abs(sin(vLocal.z*38. + .91*vLocal.x*vLocal.x)));
      c += vec3(.076,.051,.024)*heater*(1.-edge);
    }
    #endif
    c += .281 * pow(spec, 190.);
  } else if (finish < 3.5) {
    vec3 metal = mix(env,skyColor,.132) * 1.62 + illumination * .31;
    c = base * metal;
    // Bluing on the steel lip, darkening inside the heat shield.
    if (vLocal.z < -2.08 && vLocal.y < -.10) {
      c *= mix(vec3(.76,.83,.93),vec3(1.,.914,.79),smoothstep(-2.34,-2.26,vLocal.z));
    }
    c += .57 * pow(spec, 81.);
  } else if (finish < 4.5) {
    float flutes = .059*cos(294.*vLocal.x) + .039*sin(307.*vLocal.y);
    float core = .46 + .53*smoothstep(.25,.91,base.r);
    float led = core * (.81 + .156*cos(138.*vLocal.y) + flutes + .593*brake);
    c = base*led + env*.152 + led*led*vec3(.291,.087,.048) + vec3(.25,.163,.041)*brake;
  } else if (finish < 5.5) {
    c = base + env*.052;
  } else if (finish < 6.5) {
    c = mix(c+env*.18, vec3(1.,.97,.88), reversing);
  } else if (finish < 7.5) {
    float lamp = .37 + .18*smoothstep(-.08,.07,vLocal.y);
    c = base * (.79*illumination + lamp) + env*.095;
  } else if (finish < 8.5) {
    // Staggered perforations in the engine screen. Fade the holes out
    // before their spacing falls below a pixel to avoid a moving moire.
    vec2 uv = vLocal.xy;
    #ifndef STREET_VEHICLE
    // Map the perforations along the door on side intakes and across the
    // engine cover on top, so rows don't stretch into stripes at an angle.
    if (abs(vLocal.z) < 1.) uv.x = vLocal.z;
    else if (vLocal.y > .397) uv.y = vLocal.z;
    #endif
    vec2 grid = uv * vec2(37.,45.);
    grid.x += mod(floor(grid.y),2.)*.5;
    vec2 hole = fract(grid)-.5;
    float fade = 1.-smoothstep(8.,15.,length(cameraPosition-vWorld));
    float web = mix(.4,smoothstep(.309,.45,length(hole)),fade);
    c = vec3(.014,.018,.024) + web * (base + env*.095) * (.83+.43*hole.y);
  } else {
    float ribs = .068*cos(vLocal.x*183.) + .046*cos(vLocal.y*269.);
    float band = exp(-abs(vLocal.y-.267)*26.);
    float glow = vLocal.y > .1 ? .24 + .49*brake : .0;
    c = base * (.532 + ribs + .36*band + glow) + env*.226 + .12*grazing;
    c += vec3(.34,.013,.009)*band*glow;
  }
  if (wheel && rollSpeed > 6.) {
    // At speed the rotating spokes blend into an annulus. Retain the
    // hub, polished rim and tyre edge even at full shutter blur.
    float radius = length(vLocal.yz) / (fract(vSurface.a)*dimensions.z);
    float spinning = smoothstep(6.,25.,rollSpeed) * smoothstep(.16,.28,radius)
                   * (1.-smoothstep(.70,.76,radius));
    vec3 ring = (.207+.046*sin(54.*radius))*(.24+skyColor*.84+sunColor*.22);
    c = mix(c,ring,.84*spinning);
  }
  #ifdef STREET_SHADE
    if (finish<3.5 || wheel) c *= 1.-vec3(.326,.27,.19)*streetShadow(vWorld.xz);
  #endif
  gl_FragColor = vec4(softHighlights(c),1.);
}
`;

export function carFinish(scene: Scene, daylight: Daylight, car: CarSpec, shade?: StreetShade): ShaderMaterial {
  const defines = daylight.noise ? ["#define MOVING_CLOUDS"] : [];
  if (car.profile) defines.push("#define STREET_VEHICLE");
  if (shade) defines.push("#define STREET_SHADE");
  const mat = new ShaderMaterial("car.finish", scene, { vertexSource, fragmentSource }, {
    attributes: ["position", "normal", "color"],
    defines,
    uniforms: ["world", "worldViewProjection", "cameraPosition"],
  });
  if (shade) {
    mat.setTexture("shadeMask",shade.texture);
    mat.setVector3("shadeFrame",shade.frame);
  }
  mat.backFaceCulling = false;
  mat.setArray3("dimensions", [car.chassisHalf.x, car.profile?.height ?? 1.3, rimScale(car)]);
  mat.setFloat("brake", 0);
  mat.setFloat("reversing", 0);
  mat.setFloat("rollSpeed", 0);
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
      uniform float brake, contact;
      uniform vec3 climate;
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
        shade *= .51+.49*contact;
        shade = max(shade, .98*contact * (1. - smoothstep(.0,.203,tyres)));
        // Project the cabin and body onto the tarmac in the car's frame.
        float shell = roundedBox(local + .79*direction,halfSize-vec2(.207,.18)) - .155;
        bool bike = halfSize.x < .5;
        float roof = roundedBox(local + 1.18*direction,bike ? vec2(.11,.31) : vec2(.52,.831)) - .161;
        float penumbra = 1.-smoothstep(-.066,.304,min(roof,shell));
        shade = mix(shade,1.,penumbra*(.18+.32*climate.x)*(1.-.66*climate.z));
        vec2 delta = (p - vec2(bike ? .0 : .632,-halfSize.y-.14)) * vec2(2.6,1.86);
        float spill = brake * (.28+.11*climate.z) * exp(-dot(delta,delta));
        gl_FragColor = vec4(mix(vec3(.016,.012,.033), vec3(.84,.032,.016), spill/(.001+spill+shade)),
          min(.96,shade+spill));
      }`,
  }, {
    attributes: ["position"],
    uniforms: ["worldViewProjection", "world", "sunDir"],
    needAlphaBlending: true,
  });
  material.setVector3("sunDir", light.sun);
  material.setVector3("climate", light.climate);
  material.setFloat("contact", 1);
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
