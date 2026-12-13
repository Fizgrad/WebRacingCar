import { Color3, RawTexture, ShaderMaterial, Vector3 } from "../babylon";
import { sampleMemoryChapter, setColor3 } from "./memoryAtmosphere";

/** Shared by the world and the car. Uniforms reference these same mutable
 * colors so a change of chapter is reflected in the windows on that frame. */
export class Daylight {
  readonly sun = new Vector3();
  readonly light = new Color3();
  readonly sky = new Color3();
  readonly haze = new Color3();
  readonly cloud = new Color3();
  readonly blush = new Color3();
  readonly ground = new Color3();
  readonly road = new Color3();
  readonly roadEdge = new Color3();
  private readonly wind = new Vector3();

  constructor(readonly noise?: RawTexture) {
    this.update(0);
  }

  update(mood: number, seconds = 0): void {
    this.wind.set(0.00071 * seconds, 0.00015 * seconds, 0);
    const { current, next, mix } = sampleMemoryChapter(mood);
    for (const key of ["sky", "cloud", "ground", "road", "roadEdge"] as const) {
      setColor3(this[key], current[key], next[key], mix);
    }
    setColor3(this.light, current.sun, next.sun, mix);
    setColor3(this.haze, current.fog, next.fog, mix);
    setColor3(this.blush, current.cloudBlush, next.cloudBlush, mix);
    const angle = mood * Math.PI / 2;
    this.sun.set(0.342 - 0.128 * Math.sin(angle), 0.147 + 0.083 * Math.sin(angle + 0.24), 1).normalize();
  }

  bind(material: ShaderMaterial): void {
    material.setVector3("sunDir", this.sun);
    material.setColor3("sunColor", this.light);
    material.setColor3("skyColor", this.sky);
    material.setColor3("haze", this.haze);
    if (this.noise) {
      material.setTexture("noiseMap", this.noise);
      material.setVector3("wind", this.wind);
    }
  }
}

export const daylightGLSL = `
uniform vec3 sunDir, sunColor, skyColor, haze;
vec3 zenith(vec3 dir) {
  float altitude = clamp(dir.y, 0., 1.);
  vec3 upper = skyColor * vec3(.50, .69, .89);
  return mix(haze, upper, 1. - exp(-4.6 * altitude));
}
`;

export const cloudGLSL = `
uniform sampler2D noiseMap;
uniform vec3 wind;
vec2 cloudUV(vec3 dir) {
  return dir.xz / (max(.0, dir.y) + .055) * .064 + wind.xy;
}
float cloudBank(vec2 p) {
  vec3 weather = texture2D(noiseMap, p).gba;
  vec3 turbulence = texture2D(noiseMap, p * 3.4 + weather.y * .027).gba;
  return weather.y * .66 + turbulence.y * .25 + .095 * weather.x + .061 * turbulence.z;
}
`;
