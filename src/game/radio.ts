import { filter, gain, glide, oscillator } from "./acoustics";
import { DREAM_TRACKS, type Score } from "./score";

const frequency = (key: number) => 438 * 2 ** ((key - 69) / 12);

/** A lightly warped tape. A whole bar is queued against the audio clock,
 * so rendering a new section of highway cannot interrupt a phrase. */
export class DreamRadio {
  private readonly dry: GainNode;
  private readonly air: BiquadFilterNode;
  private readonly send: GainNode;
  private readonly wow: OscillatorNode;
  private readonly wobble: GainNode;
  private readonly voices = new Map<OscillatorNode, GainNode>();
  private readonly left: StereoPannerNode;
  private readonly right: StereoPannerNode;
  private timer: number | undefined;
  private nextBar = 0;
  private bar = 0;
  private score = DREAM_TRACKS[0];
  private level = 1;

  constructor(
    private readonly ctx: AudioContext,
    output: AudioNode,
    hall: AudioNode,
  ) {
    this.dry = gain(ctx, 0);
    this.air = filter(ctx, "lowpass", 3250, -0.4);
    this.send = gain(ctx, 0.97);
    this.left = ctx.createStereoPanner();
    this.left.pan.value = -0.46;
    this.right = ctx.createStereoPanner();
    this.right.pan.value = 0.43;
    this.left.connect(this.air);
    this.right.connect(this.air);
    this.air.connect(this.dry);
    this.dry.connect(output);
    this.dry.connect(this.send).connect(hall);

    this.wow = oscillator(ctx, 0.219);
    this.wobble = gain(ctx, 5);
    this.wow.connect(this.wobble);
    this.wow.start();
  }

  get currentTrack() {
    return this.score.id;
  }
  get isPlaying() {
    return this.timer !== undefined;
  }

  setTrack(id: string) {
    const track = DREAM_TRACKS.find((item) => item.id === id);
    if (!track || this.score === track) return;
    if (this.isPlaying) this.release();
    this.score = track;
    this.bar = 0;
    this.nextBar = this.ctx.currentTime + 0.15;
    if (this.isPlaying) this.schedule();
  }

  start() {
    if (this.isPlaying) return;
    void this.ctx.resume();
    glide(this.dry.gain, this.level, this.ctx.currentTime, 0.16);
    this.nextBar = this.ctx.currentTime + 0.06;
    this.timer = window.setInterval(() => this.schedule(), 225);
    this.schedule();
  }

  stop() {
    if (!this.isPlaying) return;
    window.clearInterval(this.timer);
    this.timer = undefined;
    this.release();
    glide(this.dry.gain, 0, this.ctx.currentTime, 0.06);
  }

  toggle() {
    if (this.isPlaying) this.stop();
    else this.start();
  }

  volume(value: number) {
    this.level = 1.75 * value ** 2;
    if (this.isPlaying) glide(this.dry.gain, this.level, this.ctx.currentTime);
  }

  atmosphere(proximity: number, dusk: number) {
    const now = this.ctx.currentTime;
    glide(this.air.frequency, 3370 - 1100 * dusk - 1150 * proximity, now, 0.46);
    glide(this.send.gain, 1.06 + 0.53 * dusk + 0.74 * proximity, now, 0.55);
    glide(this.wobble.gain, 5 + 7 * proximity, now, 0.83);
  }

  dispose() {
    this.stop();
    this.wow.stop();
    this.dry.disconnect();
    this.send.disconnect();
  }

  private schedule() {
    const now = this.ctx.currentTime;
    if (this.nextBar > now + 0.82) return;
    // Background tabs may throttle the timer. Never play the missed bars at once.
    const start = Math.max(now + 0.01, this.nextBar);
    const { bpm, beats, bars, voice } = this.score;
    const index = this.bar % bars.length;
    const repeat = Math.floor(this.bar / bars.length);
    const [chord, melody] = bars[index];
    const beat = (60 / bpm) * (1 + 0.019 * Math.sin(this.bar * 2.53) + (index === bars.length - 1 ? 0.04 : 0));
    const length = beat * beats;
    for (const [i, key] of chord.entries()) {
      const onset = start + i * 0.073;
      if (!i) {
        this.tone(key, onset, 0.043, length * 1.38, 0.44, this.air);
        this.tone(key + 12, onset, 0.014, length * 1.12, 0.26, this.air);
      } else {
        // A pair of slowly beating, slightly detuned tape strings.
        const level = 0.015 - i * 0.001;
        this.tone(key, onset, level, length * 1.65, length * 0.33, this.left, 0.9974);
        this.tone(key, onset + 0.09, level, length * 1.76, length * 0.4, this.right, 1.003);
      }
    }
    if (voice === "box") this.strike("felt", chord[2], start + beat, 0.4);

    for (const [i, [offset, key, accent = 1]] of melody.entries()) {
      if (repeat % 3 === 2 && i === 1) continue;
      const when = start + offset * beat;
      this.strike(voice, key, when, accent);
      if (i === 0 && (this.bar + repeat) % 3 === 0) {
        this.tone(key + 12, when + 1.46 * beat, 0.011, 3.28, 0.41, this.right, 1.005);
      }
    }
    // A bowed swell breathes backwards into the next chord.
    if (index % 4 === 3 || (voice === "glass" && index % 2 === 0)) {
      const next = bars[(index + 1) % bars.length][0][2];
      this.tone(next + 12, start + length * 0.39, 0.015, length * 0.71, length * 0.59, this.left, 0.992);
    }
    this.bar++;
    this.nextBar = start + length;
  }

  private strike(voice: Score["voice"], key: number, when: number, accent: number) {
    const level = (voice === "glass" ? 0.049 : 0.061) * accent;
    const attack = voice === "glass" ? 0.31 : voice === "box" ? 0.009 : 0.021;
    const decay = voice === "glass" ? 6.84 : voice === "box" ? 2.43 : 4.5;
    this.tone(key, when, level, decay, attack, this.air);

    this.tone(key, when + 0.012, level * 0.4, decay * 0.85, attack, this.left, 1.0044);
    if (voice === "felt") {
      this.tone(key, when, level * 0.44, 1.82, 0.012, this.right, 2.003);
      this.tone(key, when, level * 0.24, 0.61, 0.008, this.left, 3.009);
      this.tone(key, when, level * 0.076, 0.132, 0.006, this.air, 5.12);
    } else if (voice === "glass") {
      this.tone(key, when, level * 0.22, 3.53, 0.076, this.right, 2.76);
      this.tone(key, when, level * 0.26, 4.1, 0.53, this.left, 0.5);
    } else {
      this.tone(key, when, level * 0.61, 1.12, 0.008, this.right, 2.034);
      this.tone(key, when, level * 0.29, 0.39, 0.005, this.left, 4.72);
    }
  }

  private tone(key: number, at: number, level: number, length: number, attack: number, channel: AudioNode, partial = 1) {
    const osc = oscillator(this.ctx, frequency(key) * partial);
    this.wobble.connect(osc.detune);
    const env = gain(this.ctx, 0);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + attack);
    env.gain.exponentialRampToValueAtTime(0.00001, at + length);
    osc.connect(env).connect(channel);
    this.voices.set(osc, env);
    osc.onended = () => {
      this.voices.delete(osc);
      this.wobble.disconnect(osc.detune);
      osc.disconnect();
      env.disconnect();
    };
    osc.start(at);
    osc.stop(at + length + 0.01);
  }

  private release() {
    const now = this.ctx.currentTime;
    for (const [osc, env] of this.voices) {
      const level = env.gain.value;
      env.gain.cancelScheduledValues(now);
      env.gain.setValueAtTime(level, now);
      env.gain.linearRampToValueAtTime(0, now + 0.12);
      osc.stop(now + 0.13);
    }
    this.voices.clear();
  }
}
