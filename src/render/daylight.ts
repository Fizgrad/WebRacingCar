import { Color3, RawTexture, ShaderMaterial, Vector3 } from "../babylon";
import { sampleMemoryChapter, setColor3 } from "./memoryAtmosphere";

/** Shared by the world and the car. Uniforms reference these same mutable
 * colors so a change of chapter is reflected in the windows on that frame. */
export class Daylight {
  readonly sun = new Vector3();
  readonly chaseTarget = new Vector3();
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
    this.sun.set(0.397 - 0.112 * Math.sin(angle), 0.159 + 0.116 * Math.sin(angle + 0.30), 1).normalize();
  }

  bind(material: ShaderMaterial): void {
    material.setVector3("chaseTarget", this.chaseTarget);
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
  vec3 upper = skyColor * vec3(.238, .508, .755);
  return mix(haze, upper, 1. - exp(-7.3 * altitude));
}
// Retain variations in bright clouds, paint and specular streaks instead
// of clipping the whole red channel at sunset.
vec3 softHighlights(vec3 c) {
  vec3 excess = max(vec3(.0), c - .76);
  return min(c,vec3(.76)) + excess / (1. + 4.17 * excess);
}
float daylightStrength() {
  return smoothstep(.31,.713,skyColor.g);
}
`;

export const cloudGLSL = `
uniform sampler2D noiseMap;
uniform vec3 wind;
vec2 cloudUV(vec3 dir) {
  return dir.xz / (max(.0, dir.y) + .08) * .092 + wind.xy;
}
float cloudBank(vec2 p) {
  vec3 weather = texture2D(noiseMap, p).gba;
  vec3 turbulence = texture2D(noiseMap, p * 3.4 + weather.y * .027).gba;
  return weather.y * .58 + turbulence.y * .28 + .11 * weather.x + .078 * turbulence.z;
}
`;

/** Only non-colliding objects crossing the line of sight to the car. Clip in
 * the opaque material instead of moving the camera or sorting transparency. */
export const chaseGLSL = `
uniform vec3 chaseTarget;
bool blocksCar(vec3 pos, vec3 eye) {
  if (chaseTarget.y <= 0. || pos.y < .20) return false;
  vec3 boom = chaseTarget - eye;
  float t = dot(pos.xz-eye.xz,boom.xz)/max(.01,dot(boom.xz,boom.xz));
  if (t < 0. || t > 1.17) return false;
  vec3 offset = pos-eye-t*boom;
  vec2 gap = abs(vec2(length(offset.xz),offset.y));
  return gap.x < 1.66 + .62*t && gap.y < 2.;
}
`;
