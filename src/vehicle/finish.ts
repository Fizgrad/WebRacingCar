import { coatingsGLSL } from "./coatings";
import { MeshBuilder, Scene, ShaderMaterial } from "../babylon";
import { cloudGLSL, Daylight, daylightGLSL, moonGLSL } from "../render/daylight";
import { valleyLightGLSL } from "../render/valleyLight";
import { streetShadeGLSL, type StreetShade } from "../render/streetShade";
import type { CarSpec } from "./cars";
import { rimScale } from "./wheels";

const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
uniform mat4 world, worldViewProjection;
uniform vec3 sunDir, cameraPosition;
varying vec3 vNormal, vEye, vLocal, vKey;
varying vec4 vSurface;
void main() {
  vNormal = mat3(world) * normal;
  vEye = (cameraPosition - world[3].xyz) - mat3(world)*position;
  vLocal = position;
  vKey = sunDir * mat3(world);
  vSurface = color;
  gl_Position = worldViewProjection * vec4(position, 1.);
}
`;

const fragmentSource = `
#ifdef CAR_DERIVATIVES
#extension GL_OES_standard_derivatives : enable
#endif
precision highp float;
${daylightGLSL}
${moonGLSL}
#ifdef STREET_SHADE
${streetShadeGLSL}
#endif
#ifdef MOVING_CLOUDS
${cloudGLSL}
${valleyLightGLSL}
#endif
uniform vec3 cameraPosition;
uniform float brake, reversing, rollSpeed;
uniform vec3 dimensions, aero;
uniform mat4 world;
#ifdef CAR_REFLECTION
uniform samplerCube surroundings;
uniform vec3 probePosition;
#endif
varying vec3 vNormal, vEye, vLocal, vKey;
varying vec4 vSurface;

${coatingsGLSL}

// A darker, broken line of trees between the road and the bright sky.
// Near silhouettes shift with the body, distant clouds follow the sky's wind.
vec3 reflection(vec3 r, float roughness) {
  vec2 q = r.xz * .19 + .0041*(cameraPosition.xz-vEye.xz);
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
    vec2 deck = horizonLimits.z>1.5 ? cloudDeck(cameraPosition-vEye,r) : cloudUV(r);
    float cover = smoothstep(.451,.646,cloudBank(deck));
    env += vec3(.822,.733,.656) * moonReflection(r);
    env = mix(env,haze + .135*sunColor,.82 * cover * smoothstep(.093,.205,r.y));
  #endif
  #ifdef CAR_REFLECTION
    // The probe renders +Y into the bottom face and -Z into the front face.
    // At nearby surfaces the ray leaves the panel away from the probe
    // centre. Give the asphalt a short parallax depth and the sky none.
    vec3 offset = (cameraPosition-probePosition)-vEye;
    float ground = 1.-smoothstep(-.39,.0,r.y);
    vec3 ray = r + offset*mix(.063,max(.07,-r.y),ground);
    vec3 reflected = textureCube(surroundings, vec3(ray.x,-ray.yz),roughness).rgb;
    env = mix(env, reflected, .94);
  #endif
  float light = max(0.,dot(sunDir,r));
  return env + sunColor * (.43 * pow(light, 12.) + 1.31 * pow(light, 219.));
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 view = normalize(vEye);
  if (dot(n, view) < 0.) n = -n;
  bool wheel = vSurface.a > 15.;
  float finish = wheel ? floor(vSurface.a)-16. : vSurface.a;
  bool fine = horizonLimits.z>1.5;
  bool paint = finish>.5 && finish<1.5;
  bool glass = finish>1.5 && finish<2.5;
  bool carbonFibre = finish>13.5;
  vec3 weights = planes(n*mat3(world));
  #ifdef CAR_DERIVATIVES
    float pixel = max(length(dFdx(vLocal)),length(dFdy(vLocal)));
  #else
    float pixel = .001*length(vEye);
  #endif
  vec4 bead = vec4(0.);
  vec3 grain = vec3(0.);
  if (fine && (paint || glass || carbonFibre)) {
    if (paint) {
      grain = fleck(vLocal*2.56,weights);
      // Slight waviness in the clear resin, independent of the pigment.
      vec3 peel = fleck(vLocal*.86,weights);
      n = normalize(n + mat3(world)*(peel.yzx*.005));
    }
    if (climate.z>.5) {
      // Two sizes of droplets on the body and outer glass surface. Bend
      // their tangent slope into the panel frame, even when steering.
      vec3 run = fleck(vLocal*.65,weights).gbg*.014;
      bead = waterFilm((vLocal+run)*41.,weights,pixel*41.);
      bead += (1.-bead.w)*waterFilm(vLocal*98.,weights,pixel*98.);
      #if defined(TINTED_GLASS) && defined(MOVING_CLOUDS)
        if (vSurface.b<2.5) bead = runoff(bead,pixel);
      #endif
      vec3 slope = mat3(world)*bead.xyz;
      n = normalize(n + (slope - dot(slope,n)*n)*.78);
    }
  }
  vec3 r = reflect(-view, n);
  float grazing = pow(1. - clamp(dot(n, view), 0., 1.), 3.7);
  float sun = max(0., dot(n, sunDir));
  float spec = max(0., dot(r, sunDir));
  float height = clamp(.5 + .5 * n.y, 0., 1.);
  float light = .18 + .80 * skyColor.g;
  vec3 ambient = mix(vec3(.109,.118,.16), mix(skyColor,vec3(.91,.934,.987),.51)*light, height);
  vec3 illumination = ambient + sun * sunColor * .78;
  #ifdef TINTED_GLASS
    vec3 base = vec3(.026,.047,.072);
    float alpha = .67+.295*grazing;
  #else
    vec3 base = vSurface.rgb;
  #endif
  // Project the rear aerofoil along the local sunlight onto the
  // actual engine cover, pillars and glass. Smooth edges follow the gap.
  float wing = 0.;
  #ifndef STREET_VEHICLE
  if (!wheel && horizonLimits.z>.5 && vKey.y>.02) {
    float gap = aero.y-vLocal.y;
    vec2 hit = vLocal.xz + gap*vKey.xz/vKey.y;
    vec2 d = abs(hit-vec2(0.,aero.z))-vec2(aero.x,.156);
    float softness = .022+.061*max(.0,gap);
    wing = (1.-smoothstep(-softness,softness,max(d.x,d.y))) * smoothstep(.058,.121,gap)
         * smoothstep(.08,.19,vKey.y)*climate.x*(1.-.84*climate.z);
  }
  #endif
  vec3 c = base * illumination;
  float blur = glass ? -.3 : paint ? .36 : finish<3.5 ? 1.3 : 2.4;
  vec3 env = reflection(r,blur);
  if (carbonFibre && fine) {
    float fibres = weave(vLocal,weights,pixel);
    c = base*(.42+.79*illumination)*(1.+.52*fibres);
    c += env*(.132+.37*grazing+.07*fibres) + sunColor*(.132+.123*fibres)*pow(spec,96.);
  } else if (finish < .5 || carbonFibre) {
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
    if (horizonLimits.z>.5 && !wheel && vLocal.y<-.09) {
      // A satin graphite skirt picks up a narrow grazing highlight.
      c += env * (.09+.19*grazing) * carbon;
    }
  } else if (finish < 1.5) {
    // A coloured, fine-grained base coat under a clear specular layer.
    // Curved panels reflect light primarily at grazing angles. Overspray
    // and the metal flakes are locked to the shell rather than the road.
    float side = abs(vLocal.x);
    float occlusion = mix(.31,1.,smoothstep(-.331,.28,vLocal.y));
    float waist = 1.-smoothstep(.017,.15,abs(vLocal.y-.188));
    float edge = pow(1.-abs(n.y),5.);
    float coat = .156 + .655*grazing + .108*edge;
    if (horizonLimits.z>.5) coat = .29 + .53*grazing + .091*edge;
    float facing = clamp(dot(n,view),.0,1.);
    vec3 pigment = pow(base,vec3(1.34));
    float scratchNoise = 0.;
    #ifdef MOVING_CLOUDS
      vec2 uv = vLocal.xy + vLocal.z * vec2(.79,.47);
      scratchNoise = texture2D(noiseMap,uv*.968).r-.5;
    #endif
    if (fine) {
      // Transparent clearcoat over a colour layer containing oriented
      // metal flakes. Preserve rich shadows around the wheel arches.
      vec3 flake = normalize(n+mat3(world)*grain*.26);
      float flash = max(.0,dot(reflect(-view,flake),sunDir));
      float glint = pow(flash,94.) * (.63+grain.x);
      float metallic = pow(spec,7.)*.146 + .29*glint;
      float roll = smoothstep(.02,.369,abs(n.y))*(1.-smoothstep(.43,.88,abs(n.y)));
      float clear = .203+.678*grazing+.098*edge+.15*roll+.069*climate.z;
      vec3 pigmentLight = illumination*(.93+.16*facing-.17*waist*edge);
      vec3 colorLayer = pigment * (pigmentLight + env*.163);
      colorLayer *= 1.+.093*grain.r;
      colorLayer += base*metallic*sunColor;
      float fresnel = .042+.931*pow(1.-facing,5.);
      c = colorLayer*(1.-.62*fresnel) + env*clear;
      c += sunColor*(.143*pow(spec,49.)+1.14*pow(spec,508.));
      // Fine road spray collects below the door crease and along the
      // painted return of the wheel arches. Rain washes the dust away.
      float lower = 1.-smoothstep(-.239,.123,vLocal.y);
      float spray = smoothstep(.028,.31,grain.r+.46*grain.y);
      c = mix(c,vec3(.286,.258,.215)*illumination,lower*(.074+.18*spray)*(1.-climate.z));
      c *= occlusion;
    } else {
      vec3 lacquer = pigment * (illumination * 1.10 + .047);
      lacquer *= (.973 + .19*facing - .173*waist*edge);
      lacquer += base * (.183+.49*scratchNoise) * pow(spec,5.);
      c = (lacquer * (1.-.38*coat) + coat*env) * occlusion;
      c += sunColor * (.28 * pow(spec, 34.) + 1.11 * pow(spec, 323.));
      if (horizonLimits.z>.5) {
        float sky = smoothstep(.08,.37,r.y);
        float roll = smoothstep(.0,.45,abs(n.y)) * (1.-smoothstep(.51,.86,abs(n.y)));
        c += .106*roll*sky*env + .52*sunColor*pow(spec,750.);
        c *= 1.-.16*(1.-smoothstep(-.28,.15,vLocal.y));
      }
    }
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
      float score = abs(sin(y*177.+scratchNoise*1.4)+.37*sin(y*62.));
      float dent = smoothstep(.0,.36,finish-1.);
      float lines = (1.-smoothstep(.07,.39,score))*smoothstep(-.42,.14,scratchNoise);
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
    float transmission = pane*(1.-.46*edge)*(1.-grazing);
    c = mix(base*.41,vec3(.063,.088,.106),transmission)+env*(.244+.58*grazing);
    c *= 1.-.31*edge*pane;
    if (!fine && vLocal.z < -.57 && vLocal.y > .474) {
      float heater = 1.-smoothstep(.04,.25,abs(sin(vLocal.z*38. + .91*vLocal.x*vLocal.x)));
      c += vec3(.076,.051,.024)*heater*(1.-edge);
    }
    #endif
    c += .281 * pow(spec, 190.);
    if (horizonLimits.z>.5) c = c*.78 + env * (.19+.15*grazing);
    #ifdef TINTED_GLASS
      if (vSurface.b>2.5) {
        // A convex shield catches one moving light across the individual
        // projectors and guides. Keep the emitters visible under it.
        bool rear = vSurface.b>3.5;
        vec3 shield = rear ? vec3(.68,.43,.414) : vec3(.78,.911,1.);
        c = env*shield + sunColor*1.41*pow(spec,374.);
        alpha = (rear ? .148 : .187)+.49*grazing+.41*pow(spec,63.);
      } else if (fine) {
        vec3 coating = mix(vec3(.69,.93,1.),vec3(.913,.951,1.),grazing);
        c = c*coating + env*(.102+.14*grazing);
        alpha = .546+.423*grazing;
        c = laminate(c,pixel,alpha);
      }
    #endif
  } else if (finish < 3.5) {
    vec3 metal = mix(env,skyColor,.132) * 1.62 + illumination * .31;
    c = base * metal;
    // Bluing on the steel lip, darkening inside the heat shield.
    if (vLocal.z < -2.08 && vLocal.y < -.10) {
      c *= mix(vec3(.76,.83,.93),vec3(1.,.914,.79),smoothstep(-2.34,-2.26,vLocal.z));
    }
    c += .57 * pow(spec, 81.);
    if (fine) {
      float polish = smoothstep(.19,.61,base.g);
      float bright = pow(spec,257.) + .37*pow(spec,25.);
      c = mix(c,base*(1.85*env+.24*illumination),.614);
      c += sunColor*(.087+.79*polish)*bright;
      c += env*(.016+.1*polish+.071*grazing);
      c *= 1.+.126*fleck(vLocal*2.3,weights).r;
    }
  } else if (finish < 4.5) {
    float flutes = .059*cos(294.*vLocal.x) + .039*sin(307.*vLocal.y);
    flutes *= 1.-smoothstep(.003,.01,pixel);
    float core = .46 + .53*smoothstep(.25,.91,base.r);
    float led = core * (.81 + .156*cos(138.*vLocal.y) + flutes + .593*brake);
    c = base*led + env*.152 + led*led*vec3(.291,.087,.048) + vec3(.25,.163,.041)*brake;
    if (horizonLimits.z>.5) {
      float tube = smoothstep(.7,.95,base.r);
      float hot = (.71+.29*tube)*(.14+.44*brake+.114*(1.-climate.x));
      c += vec3(1.,.32,.192)*hot*hot + vec3(.153,.022,.011)*tube;
    }
  } else if (finish < 5.5) {
    c = base + env*.052;
    if (horizonLimits.z>.5) c += .128*env;
  } else if (finish < 6.5) {
    c = mix(c+env*.18, vec3(1.,.97,.88), reversing);
  } else if (finish < 7.5) {
    float lamp = .37 + .18*smoothstep(-.08,.07,vLocal.y);
    c = base * (.79*illumination + lamp) + env*.095;
    if (horizonLimits.z>.5) {
      vec2 delta = vec2(abs(vLocal.x)-.156,.085-vLocal.y);
      c += vec3(.31,.268,.17) * exp(-dot(delta,delta)*116.)*(1.-climate.x);
    }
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
    float fade = 1.-smoothstep(.004,.013,pixel);
    float web = mix(.4,smoothstep(.309,.45,length(hole)),fade);
    c = vec3(.014,.018,.024) + web * (base + env*.095) * (.83+.43*hole.y*fade);
  } else if (finish < 9.5) {
    float ribs = .068*cos(vLocal.x*183.) + .046*cos(vLocal.y*269.);
    ribs *= 1.-smoothstep(.003,.012,pixel);
    float band = exp(-abs(vLocal.y-.267)*26.);
    float glow = vLocal.y > .1 ? .24 + .49*brake : .0;
    c = base * (.532 + ribs + .36*band + glow) + env*.226 + .12*grazing;
    c += vec3(.34,.013,.009)*band*glow;
  } else if (finish < 10.5) {
    // Powder-coated brake casting behind the spokes.
    c = base*(.35+illumination*.845)+env*(.094+.16*grazing)+sunColor*.29*pow(spec,46.);
    if (fine) {
      float cavity = smoothstep(.13,.231,length(vLocal.yz));
      c *= (.64+.29*cavity)*(1.+.067*fleck(vLocal*1.93,weights).r);
      c += env*.118+sunColor*.39*pow(spec,143.);
    }
  } else if (finish < 11.5) {
    // Fine concentric wear rings on the swept face, away from the hub.
    float radial = length(vLocal.yz);
    float wear = .86+.063*sin(radial*521.)+.048*cos(radial*1121.);
    c = fine ? rotor(base,env,illumination,view,pixel) :
               base*wear*(.47+illumination*.684)+env*(.115+.21*grazing);
  } else if (finish < 12.5) {
    // Dry rubber has a broad sheen on the raised shoulders. A damp
    // tread picks up the same road and sky as the lacquer.
    float wet = .053*climate.z;
    c = base*(.53+.63*illumination)+(.018+.064*grazing+wet)*env;
    c += (.032+wet)*pow(spec,14.);
    if (fine) {
      vec3 rubber = fleck(vLocal*1.57,weights);
      float speedFade = 1.-smoothstep(1.,9.,rollSpeed);
      float sidewall = weights.x*speedFade*(1.-smoothstep(.0009,.004,pixel));
      float grooves = sin(1247.*length(vLocal.yz));
      c *= .933-.179*climate.z+.357*rubber.r*speedFade+.122*grooves*sidewall;
      c += env*(.03+.104*grazing+.09*climate.z);
      c += sunColor*(.043+.123*climate.z)*pow(spec,45.);
    }
  } else {
    // Curved projector optics pick up a cool coating and warm emitter.
    float activeLight = 1.-smoothstep(.24,.78,climate.x);
    c = base*(.47+.83*grazing)+env*(.28+.47*grazing);
    c += sunColor*1.21*pow(spec,66.) + vec3(.79,.872,.973)*activeLight;
    c += vec3(.143,.204,.31)*pow(1.-grazing,2.);

  }
  if (finish<3.5 || carbonFibre) c *= 1.-wing*vec3(.43,.38,.29);
  if (bead.w>0.) {
    c *= 1.-.19*bead.w;
    c += bead.w*(env*.406+sunColor*.29*pow(spec,16.));
    #ifdef TINTED_GLASS
      alpha += (1.-alpha)*.79*bead.w;
    #endif
  }
  if (horizonLimits.z>.5 && wheel) {
    // Ground contact and the wheel well are fixed while the tyre rotates.
    float radialY = (mat3(world)*vLocal).y/fract(vSurface.a);
    c *= .50+.50*smoothstep(-1.,-.53,radialY);
    c *= 1.-.31*smoothstep(.62,.99,radialY);
    float rubber = finish<.5 ? 1. : 0.;
    c *= 1.-.17*rubber;
    c += .051 * pow(spec,18.) * rubber;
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
    if (finish<3.5 || carbonFibre || wheel) c *= 1.-vec3(.326,.27,.19)*streetShadow(cameraPosition.xz-vEye.xz,cameraPosition.xz);
  #endif
  #ifdef MOVING_CLOUDS
    // Keep the reflected environment and the lamps luminous while the
    // paint and rubber pass into the same shade as the road.
    if (fine && (paint || carbonFibre || wheel || finish<.5)) {
      c *= mix(vec3(1.),valleyLight(cameraPosition-vEye),.87-.47*grazing);
    }
  #endif
  #ifdef TINTED_GLASS
    gl_FragColor = vec4(softHighlights(c), min(1.,alpha));
  #else
    gl_FragColor = vec4(softHighlights(c),1.);
  #endif
}
`;

export function carFinish(scene: Scene, daylight: Daylight, car: CarSpec, shade?: StreetShade, tint = false): ShaderMaterial {
  const defines = daylight.noise ? ["#define MOVING_CLOUDS"] : [];
  if (scene.getEngine().getCaps().standardDerivatives) defines.push("#define CAR_DERIVATIVES");
  if (car.profile) defines.push("#define STREET_VEHICLE");
  if (tint) defines.push("#define TINTED_GLASS");
  if (shade) defines.push("#define STREET_SHADE");
  const mat = new ShaderMaterial(tint ? "car.tint" : "car.finish", scene, { vertexSource, fragmentSource }, {
    attributes: ["position", "normal", "color"],
    defines, needAlphaBlending: tint,
    uniforms: ["world", "worldViewProjection", "cameraPosition"],
  });
  if (shade) {
    mat.setTexture("shadeMask",shade.texture);
    mat.setVector3("shadeFrame",shade.frame);
  }
  mat.backFaceCulling = false;
  mat.setArray3("dimensions", [car.chassisHalf.x, car.profile?.height ?? 1.3, rimScale(car)]);
  const gt = car.id==="apex-rs", retro = car.id==="retro-wedge";
  mat.setArray3("aero",[gt ? 1.03 : retro ? .869 : .961, gt ? .842 : retro ? .766 : .667,
    -car.chassisHalf.z+(gt ? .106 : retro ? .18 : .158)]);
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
      varying vec2 local, direction, street;
      void main() {
        local = position.xz;
        street = (world * vec4(position,1.)).xz;
        direction = vec2(dot(world[0].xyz,sunDir),dot(world[2].xyz,sunDir)) / (sunDir.y+.186);
        gl_Position = worldViewProjection * vec4(position, 1.);
      }`,
    fragmentSource: `
      precision highp float;
      varying vec2 local, direction, street;
      uniform vec2 halfSize;
      uniform vec4 wheels;
      uniform float brake, contact;
      uniform vec3 climate;
      uniform float detail;
      uniform vec2 tyreHalf;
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
        if (detail>.5) {
          float footprint = min(roundedBox(p-wheels.xy,vec2(tyreHalf.x,.09)),
                                roundedBox(p-wheels.zw,vec2(tyreHalf.y,.09)));
          float around = 1.-smoothstep(-.05,.47,footprint);
          shade = mix(shade,1.,.44*around*contact);
          shade = max(shade,contact*(1.-smoothstep(-.017,.066,footprint)));
        }
        // Project the cabin and body onto the tarmac in the car's frame.
        float shell = roundedBox(local + .79*direction,halfSize-vec2(.207,.18)) - .155;
        bool bike = halfSize.x < .5;
        float roof = roundedBox(local + 1.18*direction,bike ? vec2(.11,.31) : vec2(.52,.831)) - .161;
        float penumbra = 1.-smoothstep(-.066,.304,min(roof,shell));
        shade = mix(shade,1.,penumbra*(.18+.32*climate.x)*(1.-.66*climate.z));
        vec2 delta = (p - vec2(bike ? .0 : .632,-halfSize.y-.14)) * vec2(2.6,1.86);
        float spill = brake * (.28+.11*climate.z) * exp(-dot(delta,delta));
        if (detail>.5) {
          float dist = max(0.,-local.y-halfSize.y);
          float strip = (p.x-(bike ? .0 : halfSize.x*.67)) / (.109+.124*dist);
          float glow = exp(-strip*strip-1.4*dist)*smoothstep(.0,.13,dist);
          // Ripples break up the light on wet asphalt. Phase is fixed to
          // the ground, so the reflection slips over the texture in motion.
          float drift = sin(19.*street.x-24.*street.y)+sin(52.*street.y);
          float grain = sin(33.*street.x+79.*street.y+drift*3.) * sin(47.*street.x-36.*street.y);
          float sheen = .126+climate.z*(.332+.159*grain+.039*drift);
          spill += glow * sheen * (.13+.73*brake+.31*(1.-climate.x));
        }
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
  material.setFloat("detail",light.quality.tier);
  const half = spec.profile && spec.profile.tyreWidth/2;
  material.setArray2("tyreHalf", [half ?? .125, half ?? .155]);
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
