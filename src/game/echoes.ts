import type { MemorySound } from "../world/memoryRoad";
import { filter, gain, glide, oscillator } from "./acoustics";

/** The sound belongs to a place, not to the timed text. Passing a site
 * changes its pan and distance even when the radio is switched off. */
export class Echoes {
  private readonly panner: StereoPannerNode;
  private readonly hum: OscillatorNode;
  private readonly ground: OscillatorNode;
  private readonly breeze: AudioBufferSourceNode;
  private readonly light: GainNode;
  private readonly rumble: GainNode;
  private readonly air: GainNode;
  private readonly band: BiquadFilterNode;
  private site?: number;
  private next = 0;
  private notes = 0;

  constructor(
    private readonly ctx: AudioContext,
    output: AudioNode,
    room: AudioNode,
    noise: AudioBuffer,
  ) {
    this.panner = ctx.createStereoPanner();
    this.panner.connect(output);
    this.panner.connect(gain(ctx, 1.83)).connect(room);
    this.hum = oscillator(ctx, 100, [1, 0.46, 0.17, 0.07, 0.14, 0.19, 0.12]);
    this.ground = oscillator(ctx, 54.9, [1, 0.52, 0.38, 0.19]);
    this.breeze = ctx.createBufferSource();
    this.breeze.buffer = noise;
    this.breeze.loop = true;
    this.band = filter(ctx, "bandpass", 1000, 0.69);
    this.light = gain(ctx, 0);
    this.rumble = gain(ctx, 0);
    this.air = gain(ctx, 0);
    this.hum.connect(this.light).connect(this.panner);
    this.ground.connect(this.rumble).connect(this.panner);
    this.breeze.connect(this.band).connect(this.air).connect(this.panner);
    this.hum.start();
    this.ground.start();
    this.breeze.start(0, 1.96);
  }

  listen(place: MemorySound | null, yaw: number) {
    if (!place && this.site === undefined) return;
    const now = this.ctx.currentTime;
    const distance = place ? Math.hypot(place.dx, place.dz) : 104;
    const close = Math.min(1, Math.max(0, (104 - distance) / 92)) ** 1.7;
    const voice = place?.voice;
    // With the camera looking down +Z, +X is on the driver's left.
    const pan = place ? (place.dz * Math.sin(yaw) - place.dx * Math.cos(yaw)) / Math.max(4, distance) : 0;
    glide(this.panner.pan, pan * 0.83, now, 0.15);
    glide(this.light.gain, voice === "lamp" ? close * (0.029 + 0.006 * Math.sin(now * 12)) : 0, now, 0.19);
    glide(this.rumble.gain, voice === "stone" ? close * 0.045 : 0, now, 0.39);
    glide(this.ground.frequency, 53 + 8 * close + Math.sin(now * 0.94), now, 0.28);
    glide(this.band.frequency, voice === "water" ? 1320 : voice === "lamp" ? 2180 : 286, now, 0.28);
    glide(this.air.gain, (voice === "lamp" ? 0.031 : 0.098) * close, now, 0.29);

    if (this.site !== place?.site) {
      this.site = place?.site;
      this.notes = 0;
      this.next = now;
    }
    if (!place || now < this.next || distance > 69) return;

    const note = this.notes++;
    const variation = 0.5 + 0.5 * Math.sin(note * 37 + place.site * 9);
    if (voice === "water") {
      this.chime(468 + 270 * variation, 0.05 * close, 0.52, 1.63);
      this.next = now + 0.24 + variation * 0.97;
    } else if (voice === "bell") {
      const key = [659, 493, 587, 330][note % 4];
      this.chime(key, 0.048 * close, 2.46, 0.995);
      this.chime(key * 2.41, 0.015 * close, 1.57, 0.992);
      this.next = now + (note % 2 ? 3.68 : 0.81);
    } else if (voice === "stone") {
      this.chime(156 + variation * 17, 0.041 * close, 3.25, 0.51);
      this.next = now + 3.71 + variation;
    }
  }

  private chime(hz: number, level: number, length: number, bend: number) {
    const tone = oscillator(this.ctx, hz);
    const env = gain(this.ctx, 0);
    const t = this.ctx.currentTime;
    tone.frequency.exponentialRampToValueAtTime(hz * bend, t + length * 0.34);
    env.gain.linearRampToValueAtTime(level, t + length * 0.052);
    env.gain.exponentialRampToValueAtTime(0.00001, t + length);
    tone.connect(env).connect(this.panner);
    tone.start();
    tone.stop(t + length + 0.03);
  }

  dispose() {
    this.hum.stop();
    this.ground.stop();
    this.breeze.stop();
    this.panner.disconnect();
  }
}
