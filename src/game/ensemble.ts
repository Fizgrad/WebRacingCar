import { gain } from "./acoustics";
import type { ChamberVoice, DanceVoice, Measure } from "./score";

// Harmonic amplitudes for the soloists and synthesizers. Reuse a single
// band-limited PeriodicWave per timbre across the whole programme.
const spectra = {
  piano: [1,.53,.25,.18,.09,.055,.052,.019],
  harp: [1,.46,.21,.034,.13,.07,.045],
  cello: [.59,1,.54,.39,.29,.26,.12,.15,.1,.06,.03,.06],
  violin: [1,.69,.58,.37,.22,.31,.19,.18,.13,.14,.06,.05,.1],
  flute: [1,.086,.14,.032,.015],
  sub: [1,.21,.094],
  house: [1,.26,.33,.05,.117,.04],
  breaks: [1,.42,.27,.17,.094,.12,.04],
  garage: [1,.05,.33,.01,.19,.01,.08],
  wave: [1,.42,.2,.11,.1,.08,.071,.052],
  trance: [1,.5,.333,.25,.2,.16,.143,.125,.11,.1,.09,.082],
};
type Colour = keyof typeof spectra;
type Drum = "kick" | "snare" | "hat" | "open";
const kicks: Record<DanceVoice, number[]> = {
  house:[0,4,8,12], breaks:[0,6,10], garage:[0,7,10], wave:[0,4,8,11,12], trance:[0,4,8,12],
};
const bass: Record<DanceVoice, number[]> = {
  house:[2,5,7,10,14], breaks:[0,3,6,10,13], garage:[1,6,9,11,14],
  wave:[0,2,4,6,8,10,12,14], trance:[1,2,3,5,6,7,9,10,11,13,14,15],
};

export class Ensemble {
  private readonly waves = new Map<Colour,PeriodicWave>();
  private readonly kit = new Map<Drum,AudioBuffer>();
  private readonly vibrato: OscillatorNode;
  private readonly depth: GainNode;

  constructor(private ctx: BaseAudioContext, private centre: AudioNode,
    private left: AudioNode, private right: AudioNode,
    private play: (source: AudioScheduledSourceNode, level: GainNode, at: number, length: number, lfo?: GainNode) => void) {
    this.vibrato = ctx.createOscillator();
    this.vibrato.frequency.value = 5.13;
    this.depth = gain(ctx, 7.5);
    this.vibrato.connect(this.depth);
    this.vibrato.start();
  }

  dispose() {
    this.vibrato.stop();
  }

  private note(voice: Colour, key: number, at: number, length: number, level: number,
    channel = this.centre, cents = 0) {
    const source = this.ctx.createOscillator();
    let wave = this.waves.get(voice);
    if (!wave) {
      const harmonics = spectra[voice];
      wave = this.ctx.createPeriodicWave(new Float32Array(harmonics.length+1), [0,...harmonics]);
      this.waves.set(voice,wave);
    }
    source.setPeriodicWave(wave);
    source.frequency.value = 440 * 2 ** ((key-69)/12);
    source.detune.value = cents;
    const env = gain(this.ctx,0);
    env.connect(channel);
    const bowed = voice === "violin" || voice === "cello" || voice === "flute";
    const pluck = voice === "harp" || voice === "piano";
    const attack = bowed ? Math.min(.115,length*.25) : .007;
    const tail = bowed ? .23 : pluck ? .56 : .075;
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(level,at+attack);
    env.gain.exponentialRampToValueAtTime(level*(bowed ? .72 : pluck ? .12 : .38),at+length);
    env.gain.exponentialRampToValueAtTime(.00001,at+length+tail);
    this.play(source,env,at,length+tail,bowed ? this.depth : undefined);
  }

  chamber(voice: ChamberVoice, [chord,melody]: Measure, start: number, beat: number, beats: number, index: number) {
    const swell = .88 + .12*Math.sin(index*Math.PI/4);
    const duration = beat*beats;
    const piano = (key: number, t: number, n: number, level: number) =>
      this.note("piano",key,start+t*beat,n*beat,level*swell,this.left);
    if (voice === "harp") {
      for (const [j,k] of [0,1,2,3,2,1].entries()) {
        this.note("harp",chord[k],start+j*beat,beat*3.6,j%3 ? .035 : .058,this.left);
      }
    } else if (voice === "flute" || voice === "piano") {
      piano(chord[0],0,2.35,.072);
      for (let i = 1; i < beats; i++) {
        piano(chord[i],i,.92,.038);
        piano(chord[3],i+.028,.94,.032);
      }
    } else {
      this.note(voice === "cello" ? "piano" : "cello",chord[0],start,duration*.92,.053*swell,this.left);
      const order = voice === "cello" ? [1,2,3,2] : [1,2,3,2,1,3,2,3];
      order.forEach((k,j) => piano(chord[k],j*beats/order.length,1.25,.031));
    }
    for (const [t,key,accent=1,n=1] of melody) {
      const length = (voice === "piano" || voice === "harp" ? n+.92 : n*.94)*beat;
      const when = start+t*beat;
      this.note(voice,key,when,length,.099*accent*swell,this.right);
      if (voice === "piano") this.note("harp",key+12,when,.18,.018*accent);
      if (voice === "violin" || voice === "cello") this.note(voice,key,when+.019,length,.022*accent,this.centre,-4);
    }
  }

  // Synthesize a small drum kit once at the actual output rate. The kick
  // sweeps into the sub, while differencing white noise gives bright hats.
  private hit(kind: Drum, at: number, level: number) {
    let buffer = this.kit.get(kind);
    if (!buffer) {
      const seconds = { kick:.48, snare:.26, hat:.062, open:.25 }[kind];
      buffer = this.ctx.createBuffer(1,Math.ceil(seconds*this.ctx.sampleRate),this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let state = 35746, previous = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i/this.ctx.sampleRate;
        state = (Math.imul(state,1664525)+1013904223) >>> 0;
        const noise = state/2147483648 - 1;
        const phase = 2*Math.PI*(49*t + 2.55*(1-Math.exp(-49*t)));
        if (kind === "kick") data[i] = Math.sin(phase)*Math.exp(-11*t) + .18*noise*Math.exp(-310*t);
        else if (kind === "snare") data[i] = (.65*noise + .35*Math.sin(1194*t))*Math.exp(-23*t);
        else data[i] = .5*(noise-previous)*Math.exp(-5*t/seconds);
        previous = noise;
      }
      this.kit.set(kind,buffer);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const env = gain(this.ctx,level);
    env.connect(kind === "hat" ? this.right : this.centre);
    this.play(src,env,at,buffer.duration);
  }

  club(voice: DanceVoice, [chord,melody]: Measure, start: number, beat: number, index: number) {
    const breakdown = index >= 16 && index < 22;
    const last = index >= 46;
    const drop = index >= 24 && index < 40;
    const swing = voice === "garage" ? .19 : voice === "house" ? .08 : 0;
    const time = (step: number) => start+(step+(step%2 ? swing : 0))*beat/4;
    const bright = voice === "wave" || voice === "trance";
    if (!breakdown && !last) {
      for (const i of kicks[voice]) this.hit("kick",time(i),.21);
      for (const i of [4,12]) this.hit("snare",time(i),.124);
      for (let i = 0; i < 16; i += drop || voice === "breaks" ? 1 : 2) {
        if (i%4 === 2) this.hit("open",time(i),.084);
        else this.hit("hat",time(i),i%2 ? .039 : .057);
      }
      if (index%8 === 7) for (const step of [13,14,15]) this.hit("snare",time(step),.045+(step-13)*.03);
      for (const i of bass[voice]) {
        const octave = voice === "wave" && i%4 === 2 ? 12 : 0;
        this.note("sub",chord[0]+octave,time(i),beat*(voice === "trance" ? .21 : i%2 ? .32 : .44),.114);
      }
    } else this.note("sub",chord[0],start,beat*3.8,.079);
    for (const key of chord.slice(1)) {
      if (bright || breakdown || last) {
        this.note(voice,key,start,beat*3.93,.022,this.left,-5);
        this.note(voice,key,start+.017,beat*3.93,.019,this.right,5);
      } else {
        for (const s of voice === "garage" ? [3,9,14] : [2,6,10,14])
          this.note("house",key,time(s),beat*.35,.035,this.left);
      }
    }
    for (const [t,key,accent=1,n=1] of melody) {
      this.note(voice,key,time(t*4),n*beat,.083*accent);
      this.note(voice,key,time(t*4)+beat*.75,n*beat,.021*accent,this.right,4);
      if (drop && bright) this.note(voice,key-12,time(t*4),n*beat,.028*accent,this.left,-7);
    }
  }
}
