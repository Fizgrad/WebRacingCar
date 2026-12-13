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

vec3 clouds(vec3 sky, vec3 dir, float glow) {
  vec2 p = cloudUV(dir);
  float body = cloudBank(p);
  float falloff = smoothstep(.012,.16,dir.y);
  float cover = smoothstep(.498,.642,body) * falloff;
  float sunSide = clamp(.45 + (body - cloudBank(p + .009 * sunDir.xz)) * 6., .0, 1.);
  vec3 shadow = mix(skyColor * .9, blush, .41);
  vec3 lit = mix(shadow, cloud, sunSide);
  lit += sunColor * .26 * glow;
  float wisps = texture2D(noiseMap, p * vec2(.61, 2.9)).b;
  sky = mix(sky, blush, .31 * smoothstep(.46,.79,wisps) * falloff);
  return mix(sky, lit, .95 * cover);
}

void main() {
  vec3 d = normalize(worldPos - cameraPosition);
  float sunDist = length(d - sunDir);
  float glow = exp(-4.3 * sunDist);
  vec3 tint = zenith(d) + (.145 * glow + .038) * sunColor;
  tint = mix(tint, blush, .19 * (1.-smoothstep(0.,.18,d.y)));
  tint = clouds(tint, d, glow);
  tint += sunColor * (.17 * glow + .35 * exp(-16. * sunDist));
  tint = mix(tint, vec3(1.,.992,.89), 1.-smoothstep(.042,.044,sunDist));
  tint = mix(haze, tint, smoothstep(.0,.05,d.y));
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
