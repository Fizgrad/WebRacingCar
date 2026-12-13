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
  float cover = smoothstep(.486,.594,body) * smoothstep(.051,.17,dir.y);
  float sunward = cloudBank(p + .016 * sunDir.xz) - body;
  float edge = 1. - smoothstep(.507,.638,body);
  float lit = clamp(.46 - 3.4 * sunward + .66 * edge - .31 * smoothstep(.59,.75,low), 0., 1.);
  vec3 floorColor = mix(skyColor * vec3(.58,.615,.68), blush, .28);
  vec3 cloudColor = mix(floorColor, cloud * .96, lit);
  cloudColor += sunColor * glow * (.22 + edge*.31);
  vec4 high = texture2D(noiseMap, p * vec2(1.03, 3.71) - wind.xy * .46);
  sky = mix(sky, blush, .33 * smoothstep(.39,.76,high.b + .083 * high.a));
  return mix(sky, cloudColor, .94 * cover);
}

void main() {
  vec3 d = normalize(worldPos - cameraPosition);
  float sunDist = length(d - sunDir);
  float glow = exp(-3.31 * sunDist);
  vec3 tint = mix(zenith(d), blush, .21 * (1.-smoothstep(0.,.17,d.y)));
  tint += .16 * glow * sunColor;
  tint = clouds(tint, d, glow);
  tint = mix(tint, sunColor, .57 * glow * glow);
  tint += sunColor * (.069 * glow + .357 * exp(-17. * sunDist));
  tint = mix(tint, vec3(1.,.994,.934), 1.-smoothstep(.015,.018,sunDist));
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
