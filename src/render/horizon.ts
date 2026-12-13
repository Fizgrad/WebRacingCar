import { MeshBuilder, ShaderMaterial } from "../babylon";
import { cloudGLSL, daylightGLSL } from "./daylight";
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
varying vec3 worldPos;
uniform vec3 cameraPosition;
uniform vec3 cloud, blush;
${cloudGLSL}

// Two moving layers: a broad bank with sunlit rims and thin, higher
// streaks. All lighting is evaluated on the sky mesh, never on the frame.
vec3 clouds(vec3 sky, vec3 dir, float glow) {
  vec2 p = cloudUV(dir);
  float low = cloudBank(p);
  vec4 billow = texture2D(noiseMap, p * 8.2 + low * .18);
  float body = low + .128 * (billow.b - .5) + .041 * (billow.g - .5);
  float cover = smoothstep(.477,.566,body) * smoothstep(.033,.165,dir.y);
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
  float glow = exp(-3.71 * sunDist);
  vec3 tint = mix(zenith(d), blush, .43 * (1.-smoothstep(.01,.235,d.y)));
  tint += .16 * glow * sunColor;
  tint = clouds(tint, d, glow);
  tint = mix(tint, sunColor, .51 * glow * glow);
  tint += sunColor * (.117 * glow + .44 * exp(-16. * sunDist));
  tint = softHighlights(tint);
  vec3 disk = mix(vec3(1.,.847,.698),vec3(1.,.995,.935),daylightStrength());
  tint = mix(tint, disk, 1.-smoothstep(.013,.016,sunDist));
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
  const mesh = MeshBuilder.CreateSphere("sky.gradient", { diameter: 2240, segments: 16, slice: 0.515 }, scene);
  mesh.material = material;
  mesh.applyFog = false;
  mesh.isPickable = false;
  return { mesh, material };
}
