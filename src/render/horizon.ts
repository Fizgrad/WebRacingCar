import { cloudLightGLSL } from "./clouds";
import { valleyMistGLSL } from "./relative";
import { MeshBuilder, ShaderMaterial } from "../babylon";
import { cloudGLSL, daylightGLSL, moonGLSL } from "./daylight";
import type { RenderContext } from "./scene";

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform mat4 world;
varying vec3 worldPos;
void main() {
  worldPos = (world * vec4(position, 1.)).xyz;
  gl_Position = worldViewProjection * vec4(position, 1.);
}
`;

const fragmentSource = `
precision highp float;
${daylightGLSL}
${moonGLSL}
varying vec3 worldPos;
uniform vec3 cameraPosition;
uniform vec3 cloud, blush;
${cloudGLSL}
${valleyMistGLSL}
${cloudLightGLSL}

// A weathered moon behind both cloud layers, not a billboard. Its light
// catches the crater lips on the same side as the sun on the hills.
vec3 moon(vec3 sky, vec3 d) {
  vec3 mid = lunarDirection();
  float r = length(d-mid)/lunarRadius();
  float night = 1.-daylightStrength();
  vec3 pearl = mix(vec3(1.,.965,.817),vec3(1.,.807,.81),night);
  sky += pearl * (.056+.104*night)*exp(-2.2*abs(1.-r));
  if (r > 1.04) return sky;
  vec3 right = normalize(cross(mid,vec3(0.,1.,0.)));
  vec2 uv = vec2(dot(d,right),dot(d,cross(right,mid)))/lunarRadius();
  vec3 face = vec3(uv,sqrt(max(.0,1.-dot(uv,uv))));
  vec2 q = face.xy*.345 + face.z*vec2(.097,-.043);
  vec4 basins = texture2D(noiseMap, q + .227);
  vec4 grain = texture2D(noiseMap, q*2.43 + basins.g*.049);
  float sea = smoothstep(.377,.565,.73*basins.b+.27*grain.b);
  float ore = .677 + .265*sea + .127*(grain.g-.5)+.068*grain.r;
  // Baked orientation: grazing light on one side; a soft earthlit limb.
  float lit = smoothstep(-.19,.83,dot(face,vec3(-.59,.32,.742)));
  float body = 1.-smoothstep(.984,1.012,r);
  vec3 color = mix(sky*.55+pearl*.11,pearl*ore*1.21,lit);
  return mix(sky,color,body*(.924+.072*night));
}

// Two moving layers: a broad bank with sunlit rims and thin, higher
// streaks. All lighting is evaluated on the sky mesh, never on the frame.
vec3 clouds(vec3 sky, vec3 dir, float glow) {
  vec2 p = cloudUV(dir);
  float low = cloudBank(p);
  vec4 billow = texture2D(noiseMap, p * 8.2 + low * .18);
  float body = low + .128 * (billow.b - .5) + .041 * (billow.g - .5);
  float window = 1. - smoothstep(.085,.214,length(dir-lunarDirection()));
  float cover = smoothstep(.477,.566,body-.172*window) * smoothstep(.033,.165,dir.y);
  // Sample towards the sun twice. The first offset rims the small lobes;
  // the second shadows their bases beneath the thicker banks.
  vec2 stepUV = (sunDir.xz - dir.xz * sunDir.y) * .017;
  float lip = cloudBank(p + stepUV) - body;
  float bank = cloudBank(p + stepUV*3.6);
  float rim = 1. - smoothstep(.49,.58,body);
  float shadow = smoothstep(.45,.668,bank) * smoothstep(.51,.682,body);
  float lit = clamp(.51 - 3.3 * lip + .51 * rim - .57 * shadow, 0., 1.);
  vec3 floorColor = mix(skyColor * vec3(.529,.563,.65), blush, .205);
  vec3 cloudColor = mix(floorColor, cloud * .966, lit);
  cloudColor += sunColor * glow * (.105 + rim * .88 + .124 * lit);
  vec4 high = texture2D(noiseMap, p * vec2(1.09, 5.71) - wind.xy * .46);
  sky = mix(sky, blush, .33 * smoothstep(.39,.76,high.b + .083 * high.a));
  return mix(sky, cloudColor, .955 * cover);
}

void main() {
  vec3 d = normalize(worldPos - cameraPosition);
  float sunDist = length(d - sunDir);
  float strength = smoothstep(.22,.6,climate.x)*(1.-.91*climate.z);
  float glow = exp(-3.71 * sunDist)*strength;
  if (horizonLimits.z>.5) {
    vec3 air = valleyAir(d);
    float low = 1.-smoothstep(.141,.515,sunDir.y);
    float band = exp(-9.*abs(d.y-.082));
    float west = max(0.,dot(d,sunDir));
    vec3 sky = mix(air,zenith(d),smoothstep(.0,.24,d.y));
    sky = mix(sky,blush,band*low*(.095+.45*west)*strength);
    sky += sunColor*strength*(.23*exp(-3.9*sunDist)+.48*exp(-12.*sunDist));
    float night = 1.-smoothstep(.22,.63,climate.x);
    sky = mix(sky,moon(sky,d),night);
    sky = lightClouds(sky,d,glow);
    float disc = mix(.0076,.013,low);
    sky += sunColor*(1.24*exp(-42.*sunDist)+.61*exp(-21.*sunDist))*strength;
    sky = softHighlights(sky);
    sky = mix(sky,vec3(1.,.985,.878),strength*(1.-smoothstep(disc-.001,disc+.001,sunDist)));
    float mist = .66*climate.z+.27*climate.y*(1.-smoothstep(.03,.57,d.y));
    gl_FragColor = vec4(mix(air,sky,(1.-min(1.,mist))*smoothstep(.0,.043,d.y)),1.);
    return;
  }
  vec3 tint = mix(zenith(d), blush, .43 * (1.-smoothstep(.01,.235,d.y)));
  tint += .16 * glow * sunColor;
  tint = clouds(mix(tint,moon(tint,d),1.-smoothstep(.38,.91,climate.x)), d, glow);
  tint = mix(tint, sunColor, .51 * glow * glow);
  tint += sunColor * (.117 * glow + .44 * strength * exp(-16. * sunDist));
  tint = softHighlights(tint);
  vec3 disk = mix(vec3(1.,.847,.698),vec3(1.,.995,.935),daylightStrength());
  float radius = .014+.012*(1.-smoothstep(.09,.31,sunDir.y));
  tint = mix(tint, disk, strength*(1.-smoothstep(radius,radius+.003,sunDist)));
  tint = mix(tint,haze,.57*climate.z+.21*climate.y*(1.-smoothstep(.03,.59,d.y)));
  tint = mix(haze, tint, smoothstep(.0,.045,d.y));
  gl_FragColor = vec4(tint, 1.);
}
`;

/** A single gradient surface beyond the fog replaces hundreds of blended
 * cloud spheres. No cubemap, scene capture, or full-screen pass. */
export function buildHorizon({ scene, daylight }: RenderContext) {
  const material = new ShaderMaterial("sky.horizon", scene, { vertexSource, fragmentSource }, {
    attributes: ["position"], uniforms: ["world", "worldViewProjection", "cameraPosition"],
  });
  daylight.bind(material);
  material.setColor3("cloud", daylight.cloud);
  material.setColor3("blush", daylight.blush);
  material.backFaceCulling = false;
  const mesh = MeshBuilder.CreateSphere("sky.gradient", { diameter: 1720, segments: 16, slice: 0.515 }, scene);
  mesh.material = material;
  mesh.applyFog = false;
  mesh.isPickable = false;
  return { mesh, material };
}
