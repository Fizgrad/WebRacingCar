import { RawTexture, type Scene } from "../babylon";
import type { MapData } from "../world/fengjie/network";

/** The outer elevation survey in metres above the reservoir. Pack the
 * integral height as two channels so even WebGL 1 can interpolate it.
 * Local road excavations are smaller than a cell and deliberately cast
 * no kilometre-scale shadows. */
export function valleyRelief(scene: Scene, survey: MapData["relief"]) {
  const { west, north, step, heights } = survey;
  const rows = heights.length, cols = heights[0].length;
  const pixels = new Uint8Array(4 * rows * cols);
  let i = 0;
  for (const row of heights) for (const h of row) {
    const y = 6 + Math.max(0, Math.round(h) - 161);
    pixels[i++] = y >> 8;
    pixels[i++] = y & 255;
    i += 2;
  }
  const map = RawTexture.CreateRGBATexture(pixels, cols, rows, scene, false, false, RawTexture.BILINEAR_SAMPLINGMODE);
  map.name = "fengjie.relief";
  map.wrapU = map.wrapV = RawTexture.CLAMP_ADDRESSMODE;
  const frame = [west-step/2,north-step/2,1/(step*cols),1/(step*rows)];
  return { map, frame };
}

export const valleyLightGLSL = `
uniform sampler2D reliefMap;
uniform vec4 reliefFrame;
float surveyAltitude(vec2 p) {
  vec2 uv = (p-reliefFrame.xy)*reliefFrame.zw;
  return dot(texture2D(reliefMap,uv).rg,vec2(65280.,255.));
}
// Trace the low sun towards the next ridges. The penumbra widens with
// range, both for the angular size of the sun and the survey spacing.
float valleySun(vec3 point) {
  if (horizonLimits.z<1.5 || reliefFrame.z<=0. || climate.x<.12) return 1.;
  float visible = 1.;
  if (sunDir.y<.87) {
    float span = 82.;
    for (int i=0;i<10;i++) {
      vec3 q = point + sunDir*span;
      float ridge = surveyAltitude(q.xz);
      float blur = 14.+.024*span;
      float key = smoothstep(-blur,blur,q.y+12.-ridge);
      visible = min(visible,key);
      span *= 1.524;
    }
    visible = mix(visible,1.,smoothstep(.69,.87,sunDir.y));
  }
  // The same broad pattern and advection as the cumulus deck.
  float shadow = smoothstep(.468,.628,cloudBank(cloudDeck(point,sunDir)));
  return visible*(1.-.52*shadow);
}
vec3 valleyLight(vec3 point) {
  if (horizonLimits.z<1.5 || reliefFrame.z<=0.) return vec3(1.);
  float day = smoothstep(.133,.61,climate.x)*(1.-.82*climate.z);
  vec3 shaded = vec3(.586,.708,.824);
  return mix(vec3(1.),mix(shaded,vec3(1.073,1.037,1.006),valleySun(point)),day);
}
`;
