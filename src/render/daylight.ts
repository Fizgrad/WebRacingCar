import type { valleyRelief } from "./valleyLight";
import { airInputsGLSL } from "./relative";
import { RenderQuality } from "./quality";
import { Color3, RawTexture, ShaderMaterial, Vector3 } from "../babylon";
import { sampleMemoryChapter, setColor3, type Weather } from "./memoryAtmosphere";

/** Shared by the world and the car. Uniforms reference these same mutable
 * colors so a change of chapter is reflected in the windows on that frame. */
export class Daylight {
  readonly quality = new RenderQuality();
  county = false;
  readonly sun = new Vector3();
  readonly light = new Color3();
  readonly sky = new Color3();
  readonly haze = new Color3();
  readonly cloud = new Color3();
  readonly blush = new Color3();
  readonly ground = new Color3();
  readonly road = new Color3();
  readonly roadEdge = new Color3();
  weather: Weather = "clear";
  readonly climate = new Vector3();
  // The unrounded streaming centre. A free camera can be outside the
  // transition margins even with the vehicle parked.
  readonly terrainFocus = new Vector3();
  private readonly horizonLimits = new Vector3();
  private readonly wind = new Vector3();

  constructor(readonly noise?: RawTexture, private readonly relief?: ReturnType<typeof valleyRelief>) {
    this.update(0);
  }

  animate(seconds: number) {
    const { skyline, forest } = this.quality.visibleRange;
    this.horizonLimits.set(skyline-29, forest-31, this.quality.tier);
    this.wind.set(.00081 * seconds, .00022 * seconds, seconds);
  }

  update(mood: number, seconds = 0): void {
    this.animate(seconds);
    const { current, next, mix } = sampleMemoryChapter(mood);
    for (const key of ["sky", "cloud", "ground", "road", "roadEdge"] as const) {
      setColor3(this[key], current[key], next[key], mix);
    }
    setColor3(this.light, current.sun, next.sun, mix);
    setColor3(this.haze, current.fog, next.fog, mix);
    setColor3(this.blush, current.cloudBlush, next.cloudBlush, mix);
    const a = current.direction, b = next.direction;
    this.sun.set(a[0]+(b[0]-a[0])*mix, a[1]+(b[1]-a[1])*mix, a[2]+(b[2]-a[2])*mix).normalize();
    const rain = this.weather === "rain" ? 1 : 0;
    const fog = this.weather === "mist" ? .82 : .42*rain;
    this.climate.set(
      current.daylight + (next.daylight-current.daylight)*mix,
      current.mist + (next.mist-current.mist)*mix + fog,
      rain,
    );
    // Keep the sky fill cooler than the low key light. The western
    // glow is applied directionally, leaving the opposite ridge in shade.
    if (this.quality.tier>0) {
      const dusk = Math.max(0,1-this.sun.y*2.56)*this.quality.tier*.5;
      this.sky.r *= 1-.19*dusk;
      this.sky.g *= 1+.055*dusk;
      this.haze.r *= 1-.15*dusk;
      this.haze.g *= 1+.115*dusk;
      this.haze.b *= 1+.204*dusk;
      this.light.g *= 1+.16*dusk;
      this.light.b *= 1+.13*dusk;
      if (this.quality.tier===2) {
        // Cool skylight remains on the shaded side of the valley. Warm
        // the illuminated cloud edges as the western sun drops.
        const west = Math.min(1,Math.max(0,-this.sun.x*1.4));
        const amber = dusk*west*Math.min(1,Math.max(0,(this.climate.x-.29)*3))*(1-rain);
        this.haze.g *= 1+.116*amber;
        this.haze.b *= 1-.119*amber;
        this.light.g *= 1+.132*amber;
        this.blush.g *= 1+.155*amber;
        this.sky.r *= 1-.11*amber;
      }
    }
    if (this.noise) this.noise.anisotropicFilteringLevel = 1 << this.quality.tier;
    if (fog > 0) {
      const overcast = .53*rain + .41*fog;
      Color3.LerpToRef(this.sky, this.haze, overcast, this.sky);
      Color3.LerpToRef(this.blush, this.haze, .48*rain + .22*fog, this.blush);
      this.light.scaleInPlace(1-.4*rain-.24*fog);
      this.haze.set(this.haze.r*(1-.156*rain),this.haze.g*(1-.092*rain),this.haze.b*(1-.028*rain));
    }
  }

  bind(material: ShaderMaterial): void {
    material.setVector3("sunDir", this.sun);
    material.setVector3("climate", this.climate);
    material.setVector3("horizonLimits", this.horizonLimits);
    material.setColor3("sunColor", this.light);
    material.setColor3("skyColor", this.sky);
    material.setColor3("haze", this.haze);
    if (this.relief) {
      material.setTexture("reliefMap",this.relief.map);
      material.setArray4("reliefFrame",this.relief.frame);
    }
    if (this.noise) {
      material.setTexture("noiseMap", this.noise);
      material.setVector3("wind", this.wind);
    }
  }
}

export const daylightGLSL = `
uniform vec3 sunDir, sunColor, skyColor, haze, climate, horizonLimits;
vec3 zenith(vec3 dir) {
  float altitude = clamp(dir.y, 0., 1.);
  vec3 upper = skyColor * vec3(.34,.606,.846);
  if (horizonLimits.z>.5) {
    float sunward = pow(max(0.,dot(dir,sunDir)),3.);
    vec3 horizon = mix(haze, sunColor, .13*sunward*(1.-climate.z));
    upper = skyColor * vec3(.306,.528,.706);
    return mix(horizon,upper,1.-exp(-4.36*altitude));
  }
  return mix(haze, upper, 1. - exp(-7.3 * altitude));
}
// Retain variations in bright clouds, paint and specular streaks instead
// of clipping the whole red channel at sunset.
vec3 softHighlights(vec3 c) {
  vec3 excess = max(vec3(.0), c - .76);
  return min(c,vec3(.76)) + excess / (1. + 4.17 * excess);
}
float daylightStrength() {
  return climate.x;
}
`;

export const cloudGLSL = `
${airInputsGLSL}
vec2 cloudUV(vec3 dir) {
  return dir.xz / (max(.0, dir.y) + .08) * .092 + wind.xy;
}
`;

/** The wet road and windows see the same lunar limb
 * as the sky without drawing a second copy of the scene. */
export const moonGLSL = `
vec3 lunarDirection() {
  return normalize(vec3(-.251, .241-.055*sunDir.y, 1.));
}
float lunarRadius() {
  return horizonLimits.z>1.5 ? .012 : horizonLimits.z>.5 ? .022 : .082;
}
float moonReflection(vec3 dir) {
  if (horizonLimits.z>.5) {
    float core = length(dir-lunarDirection())/lunarRadius();
    return (1.-smoothstep(.71,1.3,core))*(1.-smoothstep(.14,.56,climate.x));
  }
  return (1.-smoothstep(.057,.105,length(dir-lunarDirection())))
       * (.89 - .47*daylightStrength());
}
`;

/** Patchy ground fog sampled at the surfaces instead of translucent
 * sheets facing the camera.
 * Keep the stopping distance clear and let distant ridges take over. */
export const groundMistGLSL = `
float groundMist(vec3 p, float d) {
  vec2 uv = p.xz * vec2(.0021,.0041) + wind.xy*1.67;
  vec4 air = texture2D(noiseMap,uv);
  float density = smoothstep(.34,.681,.72*air.b+.28*air.g);
  float height = 1.-smoothstep(6.,88.+83.*density,p.y);
  float band = smoothstep(24.,119.,d) * (1.-smoothstep(180.,390.,d));
  return height * band * (.025+density*(.08+.21*climate.y));
}
`;
