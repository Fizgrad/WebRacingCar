import type { Vehicle } from "../vehicle/vehicle";
import type { Impact } from "../vehicle/damage";
import type { CarSpec } from "../vehicle/cars";
import type { MemorySound } from "../world/memoryRoad";
import { filter, gain, glide, noise, oscillator, room } from "./acoustics";
import { DreamRadio } from "./radio";
import { Echoes } from "./echoes";

function layer(ctx: AudioContext, buffer: AudioBuffer, output: AudioNode, hz: number, q: number, offset: number) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const band = filter(ctx, "bandpass", hz, q);
  const level = gain(ctx, 0);
  src.connect(band).connect(level).connect(output);
  src.start(0, offset);
  return { src, band, level };
}

/** Two crank revolutions per cycle. Alternate firings are unequal, with
 * a different exhaust resonance for each car. Only one bank plays at a time. */
function exhaust(ctx: AudioContext, cylinders: number) {
  const spectrum = Array<number>(cylinders * 4).fill(0);
  const harmonic = (n: number, value: number) => {
    spectrum[n - 1] = value;
  };
  harmonic(1, 0.14);
  harmonic(2, 0.39);
  harmonic(4, cylinders === 8 ? 0.83 : 0.25);
  harmonic(cylinders / 2, cylinders === 10 ? 0.38 : 0.72);
  harmonic(cylinders - 1, 0.18);
  harmonic(cylinders, 0.87);
  harmonic(cylinders + 2, cylinders === 6 ? 0.44 : 0.26);
  harmonic(cylinders * 2, 0.56);
  harmonic(cylinders * 3, 0.28);
  harmonic(cylinders * 4, 0.15);
  return oscillator(ctx, 7.5, spectrum);
}

/** One context for music, the roadside and the car. Stopping the radio
 * leaves the world audible. Returning to the menu fades the car away. */
export class DriveAudio {
  private readonly ctx = new AudioContext();
  private readonly output = gain(this.ctx, 1);
  private readonly sample = noise(this.ctx);
  private readonly hall = room(this.ctx, this.sample);
  private readonly effects = gain(this.ctx, 0.49);
  private readonly reflection = gain(this.ctx, 0.49);
  readonly radio = new DreamRadio(this.ctx, this.output, this.hall);
  private readonly echoes = new Echoes(this.ctx, this.effects, this.reflection, this.sample);

  private readonly bus = gain(this.ctx, 0);
  private readonly air = filter(this.ctx, "lowpass", 3150, -0.7);
  private readonly tunnel = gain(this.ctx, 0);
  private readonly muffler = filter(this.ctx, "lowpass", 445, -1);
  private readonly motor = gain(this.ctx, 0);
  private readonly wobble = oscillator(this.ctx, 10.8, [1, 0.43, 0.21]);
  private readonly airbox = layer(this.ctx, this.sample, this.bus, 355, 0.95, 0.03);
  private readonly buffeting = layer(this.ctx, this.sample, this.bus, 519, 0.57, 0.67);
  private readonly rolling = layer(this.ctx, this.sample, this.bus, 182, 0.81, 1.31);
  private readonly scrub = layer(this.ctx, this.sample, this.bus, 990, 2.3, 2.41);
  private engine?: OscillatorNode;
  private cylinders = 0;
  private gear = 0;
  private lastImpact = -1;

  constructor() {
    this.hall.connect(this.output);
    this.output.connect(this.ctx.destination);
    this.effects.connect(this.output);
    this.reflection.connect(this.hall);
    this.bus.connect(this.air).connect(this.effects);
    this.air.connect(this.tunnel).connect(this.reflection);
    this.muffler.connect(this.motor).connect(this.bus);
    this.wobble.start();
  }

  start() {
    if (this.ctx.state !== "running") void this.ctx.resume();
  }

  mix(music: number, effects: number) {
    const now = this.ctx.currentTime;
    this.radio.volume(music);
    glide(this.effects.gain, effects ** 2, now);
    glide(this.reflection.gain, effects ** 2, now);
  }

  stop() {
    this.gear = 0;
    this.lastImpact = -1;
    const now = this.ctx.currentTime;
    glide(this.bus.gain, 0, now, 0.066);
    this.echoes.listen(null, 0);
    this.radio.atmosphere(0, 1);
  }

  /** Short body knock followed by a brighter rattle. Rate-limit repeated
   * contacts with the same tumbling prop without hiding a hard collision. */
  impact({ strength, loose }: Impact) {
    const ctx = this.ctx, t = ctx.currentTime;
    if (ctx.state !== "running" || (t - this.lastImpact < .095 && strength < .65)) return;
    this.lastImpact = t;
    const thud = oscillator(ctx, loose ? 151 : 113, [1, .34, .16, .03]);
    const body = gain(ctx, 0);
    thud.frequency.exponentialRampToValueAtTime(39, t + .135);
    body.gain.linearRampToValueAtTime(.28 * strength, t + .005);
    body.gain.exponentialRampToValueAtTime(.0001, t + .31);
    thud.connect(body).connect(this.effects);
    thud.start(t);
    thud.stop(t + .32);
    const src = ctx.createBufferSource();
    src.buffer = this.sample;
    const band = filter(ctx, "bandpass", loose ? 1870 : 866, .86);
    const rattle = gain(ctx, 0);
    const end = t + .17 + .41 * strength;
    rattle.gain.linearRampToValueAtTime(.12 + .48 * strength, t + .007);
    rattle.gain.exponentialRampToValueAtTime(.0001, end);
    band.frequency.exponentialRampToValueAtTime(266, end);
    src.connect(band).connect(rattle).connect(this.effects);
    src.start(t, .4 + strength);
    src.stop(end);
  }

  update(
    car: Vehicle,
    spec: CarSpec,
    speed: number,
    yaw: number,
    dusk: number,
    proximity: number,
    place: MemorySound | null,
  ) {
    const ctx = this.ctx;
    if (ctx.state !== "running") return;
    const now = ctx.currentTime;
    const { rpm, gear, meadowWheels, tireSlip } = car;
    const { cylinders } = spec;
    if (!this.engine || this.cylinders !== cylinders) {
      this.engine?.stop();
      this.wobble.disconnect();
      this.engine = exhaust(ctx, cylinders);
      this.cylinders = cylinders;
      this.wobble.connect(gain(ctx, 13)).connect(this.engine.detune);
      this.engine.connect(this.muffler);
      this.engine.start();
    }

    const rev = rpm / spec.redline;
    const load = car.driveLoad();
    const pace = Math.min(1, speed / 59);
    const rolling = Math.min(1, speed / 12);
    const pulse = (rpm * cylinders) / 120;
    glide(this.bus.gain, 1, now, 0.071);
    glide(this.air.frequency, 3650 - 1950 * proximity - dusk * 580, now, 0.33);
    glide(this.tunnel.gain, 0.16 + proximity * 0.85, now, 0.24);
    glide(this.engine.frequency, rpm / 120, now, 0.024);
    glide(this.wobble.frequency, 6 + 9 * rev, now, 0.049);
    glide(this.muffler.frequency, 201 + pulse * (1.06 + 0.45 * load), now);
    glide(this.motor.gain, car.wrecked ? 0 : 0.015 + 0.011 * rev + 0.054 * load, now, 0.035);
    glide(this.airbox.band.frequency, 264 + pulse * 1.5, now);
    glide(this.airbox.level.gain, car.wrecked ? 0 : 0.005 + 0.12 * load + 0.026 * rev, now);

    if (this.gear > 0 && gear > 0 && gear !== this.gear) {
      // The muted mechanical thunk follows the gearbox and its torque cut.
      const knock = oscillator(ctx, 109, [1, 0.33, 0.14]);
      const env = gain(ctx, 0);
      knock.frequency.exponentialRampToValueAtTime(43, now + 0.148);
      env.gain.linearRampToValueAtTime(0.041, now + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.185);
      knock.connect(env).connect(this.bus);
      knock.start();
      knock.stop(now + 0.21);
    }
    this.gear = gear;

    glide(this.buffeting.band.frequency, 307 + pace * 392, now);
    glide(this.buffeting.level.gain, 0.119 * pace * pace, now, 0.31);

    let grass = 0,
      contact = 0;
    for (let i = 0; i < 4; i++) {
      if (meadowWheels & (1 << i)) grass += 0.25;
      if (car.groundedWheels & (1 << i)) contact += 0.25;
    }
    const spin = rolling * contact;
    const slip = Math.max(0, tireSlip - 0.071) * spin;
    glide(this.rolling.src.playbackRate, 0.49 + pace * 1.12, now);
    glide(this.rolling.band.frequency, 159 + pace * 244 - grass * 99, now);
    glide(this.rolling.level.gain, (0.068 + 0.053 * pace + 0.19 * grass) * spin, now);
    glide(this.scrub.band.frequency, 737 + 483 * slip + 411 * pace - 461 * grass, now, 0.048);
    glide(this.scrub.level.gain, 0.197 * slip * (1 - grass * 0.73), now, 0.043);
    this.radio.atmosphere(proximity, dusk);
    this.echoes.listen(place, yaw);
  }

  dispose() {
    this.radio.dispose();
    this.echoes.dispose();
    this.wobble.stop();
    this.engine?.stop();
    for (const bank of [this.airbox, this.buffeting, this.rolling, this.scrub]) bank.src.stop();
    this.hall.disconnect();
    this.output.disconnect();
    void this.ctx.close();
  }
}
