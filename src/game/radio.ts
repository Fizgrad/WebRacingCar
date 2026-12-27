import { filter, gain, glide, oscillator } from "./acoustics";
import { Ensemble } from "./ensemble";
import { stations } from "./stations";
import type { DreamScore, DreamVoice, Score } from "./score";

const tapePitch = 438;
const frequency = (key: number) => tapePitch * 2 ** ((key - 69) / 12);
const tapeCents = 1200 * Math.log2(tapePitch/440);

/** Queue each bar against the audio clock. The dream station uses
 * a lightly warped tape, the dance station a strict tempo. */
export class DreamRadio {
  private readonly dry: GainNode;
  private readonly air: BiquadFilterNode;
  private readonly send: GainNode;
  private readonly wow: OscillatorNode;
  private readonly wobble: GainNode;
  private readonly voices = new Map<AudioScheduledSourceNode, GainNode>();
  private readonly ensemble: Ensemble;
  private readonly left: StereoPannerNode;
  private readonly right: StereoPannerNode;
  private timer: number | undefined;
  private nextBar = 0;
  private bar = 0;
  private station = stations[0];
  private score = this.station.tracks[0];
  private dusk = 0;
  onChange?: () => void;
  private level = 1;

  // The drum kit and continuous bass roughly double the mean amplitude
  // of the other two stations. Match levels before the shared room send.
  private get outputLevel() {
    return this.level * (this.station.id === "electronic" ? .58 : 1);
  }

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
    this.ensemble = new Ensemble(ctx,this.air,this.left,this.right,this.play.bind(this));
  }

  get currentStation() {
    return this.station;
  }

  nextTrack() {
    const list = this.station.tracks;
    this.setTrack(list[(list.indexOf(this.score)+1)%list.length].id);
  }

  get currentTrack() {
    return this.score.id;
  }
  get isPlaying() {
    return this.timer !== undefined;
  }

  setTrack(id: string) {
    const station = stations.find(s => s.tracks.some(track => track.id === id));
    if (!station) return;
    const track = station.tracks.find(item => item.id === id);
    if (!track || this.score === track) return;
    if (this.isPlaying) this.release();
    this.station = station;
    this.score = track;
    this.atmosphere(this.dusk);
    this.bar = 0;
    this.nextBar = this.ctx.currentTime + 0.15;
    if (this.isPlaying) {
      glide(this.dry.gain,this.outputLevel,this.ctx.currentTime,.045);
      this.schedule();
    }
    this.onChange?.();
  }

  start() {
    if (this.isPlaying) return;
    void this.ctx.resume();
    glide(this.dry.gain, this.outputLevel, this.ctx.currentTime, 0.16);
    this.nextBar = this.ctx.currentTime + 0.06;
    this.timer = window.setInterval(() => this.schedule(), 225);
    this.schedule();
    this.onChange?.();
  }

  stop() {
    if (!this.isPlaying) return;
    window.clearInterval(this.timer);
    this.timer = undefined;
    // A pause can interrupt a bar already queued on the audio clock.
    this.bar = Math.max(0,this.bar-1);
    this.release();
    glide(this.dry.gain, 0, this.ctx.currentTime, 0.06);
    this.onChange?.();
  }

  toggle() {
    if (this.isPlaying) this.stop();
    else this.start();
  }

  volume(value: number) {
    this.level = 1.75 * value ** 2;
    if (this.isPlaying) glide(this.dry.gain, this.outputLevel, this.ctx.currentTime);
  }

  atmosphere(dusk: number) {
    const now = this.ctx.currentTime;
    this.dusk = dusk;
    const dream = this.station.id === "dream", club = this.station.id === "electronic";
    glide(this.air.frequency, (dream ? 3370 : club ? 11900 : 7750) - 1100*dusk, now, .46);
    glide(this.send.gain, dream ? 1.06 + .53*dusk : club ? .12 : .48, now, .55);
  }

  dispose() {
    this.onChange = undefined;
    this.stop();
    this.ensemble.dispose();
    this.wow.stop();
    this.dry.disconnect();
    this.send.disconnect();
  }

  private schedule() {
    const now = this.ctx.currentTime;
    if (this.nextBar > now + .46) return;
    if (this.bar === this.score.bars.length) {
      // A natural transition keeps the reverb tail and the musical clock.
      const tracks = this.station.tracks;
      this.score = tracks[(tracks.indexOf(this.score)+1)%tracks.length];
      this.bar = 0;
      this.onChange?.();
    }
    // Never bunch up missed bars when the browser wakes up.
    const start = Math.max(now+.01,this.nextBar);
    this.nextBar = start + this.renderBar(this.score,this.bar++,start);
  }

  private renderBar(score: Score, index: number, start: number) {
    const { bpm, beats, bars } = score;
    const beat = 60 / bpm;
    if ("duet" in score) {
      const tapeBeat = beat * (1 + .019*Math.sin(index*2.53) + (index === bars.length-1 ? .04 : 0));
      this.dream(score,index,start,tapeBeat);
      return beats*tapeBeat;
    }
    const { voice } = score;
    const measure = bars[index];
    if (voice === "house" || voice === "breaks" || voice === "garage" || voice === "wave" || voice === "trance") {
      this.ensemble.club(voice,measure,start,beat,index);
      return beats*beat;
    }
    const rubato = beat * (1 + .012*Math.sin(.81*index) + (index === bars.length-1 ? .12 : 0));
    this.ensemble.chamber(voice,measure,start,rubato,beats,index);
    return beats*rubato;
  }

  private dream({ voice, bars, beats, duet, soloBars }: DreamScore, index: number, start: number, beat: number) {
    const length = beats*beat;
    const [chord, melody] = bars[index];
    const [answer, solo] = duet;
    const instruments = this.ensemble.instruments;
    const middle = index >= soloBars[0] && index < soloBars[1];
    for (const [i, key] of chord.entries()) {
      const onset = start + i * 0.073;
      if (!i) {
        this.tone(key, onset, 0.043, length * 1.38, 0.44, this.air);
        this.tone(key + 12, onset, 0.014, length * 1.12, 0.26, this.air);
      } else {
        // A pair of slowly beating, slightly detuned tape strings.
        const level = (0.015 - i * 0.001) * (middle ? .69 : .89);
        this.tone(key, onset, level, length * 1.65, length * 0.33, this.left, 0.9974);
        this.tone(key, onset + 0.09, level, length * 1.76, length * 0.4, this.right, 1.003);
      }
    }
    // Answer the opening on the weak beat of the waltz or the second
    // group of a 3+2 / 3+3 bar. Leave the last chord alone to decay.
    if (index < bars.length-1) {
      const offset = beats === 3 ? 1 : beats === 4 ? 1.5 : 3;
      const octave = answer === "celesta" || answer === "kalimba" ? 12 : 0;
      const reply = (k: number, t: number, level: number) =>
        instruments.note(answer,chord[k]+octave,start+t*beat,beat*1.45,level,this.left,tapeCents);
      reply(index%2 ? 2 : 1,offset,middle ? .032 : .047);
      if (index%2 === 0 || !melody.length) reply(3,offset+.67,.029);
    }

    for (const [i, [offset, key, accent = 1]] of melody.entries()) {
      const when = start + offset * beat;
      // Pass the tune to the second player in the middle section. Keep
      // a trace of the original tape attack and let the soloist breathe.
      this.strike(voice, key, when, accent * (middle ? .39 : 1));
      if (middle || (index%4 === 2 && i === 0)) {
        const gap = (melody[i+1]?.[0] ?? beats)-offset;
        const octave = solo === "horn" || solo === "viola" || solo === "organ" ? -12 : 0;
        instruments.note(solo,key+octave,when,Math.min(1.83,gap*.86)*beat,
          (middle ? .055 : .029)*accent,this.right,tapeCents);
      }
      if (i === 0 && index % 3 === 0) {
        this.tone(key + 12, when + 1.46 * beat, 0.011, 3.28, 0.41, this.right, 1.005);
      }
    }
    // A bowed swell breathes backwards into the next chord.
    if (index+1 < bars.length && (index % 4 === 3 || (voice === "glass" && index % 2 === 0))) {
      const next = bars[(index + 1) % bars.length][0][2];
      this.tone(next + 12, start + length * 0.39, 0.015, length * 0.71, length * 0.59, this.left, 0.992);
    }
  }

  private strike(voice: DreamVoice, key: number, when: number, accent: number) {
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
    const env = gain(this.ctx, 0);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + attack);
    env.gain.exponentialRampToValueAtTime(0.00001, at + length);
    env.connect(channel);
    this.play(osc,env,at,length,this.wobble);
  }

  private play(osc: AudioScheduledSourceNode, env: GainNode, at: number, length: number, lfo?: GainNode) {
    if (lfo && osc instanceof OscillatorNode) lfo.connect(osc.detune);
    osc.connect(env);
    this.voices.set(osc, env);
    osc.onended = () => {
      this.voices.delete(osc);
      if (lfo && osc instanceof OscillatorNode) lfo.disconnect(osc.detune);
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
