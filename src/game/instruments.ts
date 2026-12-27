import { filter, gain, noise } from "./acoustics";

export type Play = (source: AudioScheduledSourceNode, level: GainNode, at: number, length: number, lfo?: GainNode) => void;

interface Patch {
  harmonics: number[];
  // Times in seconds, sustain as a fraction of peak amplitude.
  attack: number;
  sustain: number;
  release: number;
  vibrato?: boolean;
  // A separately decaying partial for the hammer, string or mallet.
  strike?: [ratio: number, level: number, decay: number];
  bend?: number; // onset pitch offset in cents
}

function patch(harmonics: number[], attack: number, sustain: number, release: number,
  colour: Pick<Patch, "strike" | "vibrato" | "bend"> = {}): Patch {
  return { harmonics, attack, sustain, release, ...colour };
}

// Bell and tine overtones are intentionally inharmonic. Reeds favour odd
// harmonics, with a little pitch motion as the player starts blowing.
const patches = {
  piano: patch([1,.53,.25,.18,.09,.055,.052,.019],.007,.12,.56,{strike:[4.016,.14,.19]}),
  harp: patch([1,.46,.21,.034,.13,.07,.045],.006,.14,.62,{strike:[3.01,.18,.24]}),
  cello: patch([.59,1,.54,.39,.29,.26,.12,.15,.1,.06,.03,.06],.107,.72,.23,{vibrato:true}),
  violin: patch([1,.69,.58,.37,.22,.31,.19,.18,.13,.14,.06,.05,.1],.071,.74,.18,{vibrato:true}),
  viola: patch([.8,1,.45,.28,.34,.09,.16,.08],.16,.8,.38,{vibrato:true}),
  pizzicato: patch([.83,1,.36,.26,.11,.07],.004,.036,.12,{strike:[4.03,.36,.11],bend:18}),
  flute: patch([1,.086,.14,.032,.015],.088,.64,.19,{vibrato:true,bend:-16}),
  clarinet: patch([1,.055,.54,.04,.23,.08,.12,.018,.045],.093,.65,.21,{bend:-9}),
  oboe: patch([.49,.78,1,.67,.48,.22,.18,.14,.09],.07,.68,.16,{vibrato:true,bend:-13}),
  horn: patch([.78,1,.51,.28,.125,.052,.024],.19,.83,.32,{bend:-22}),
  accordion: patch([1,.43,.64,.21,.12,.14,.07,.05],.085,.88,.16,{vibrato:true}),
  celesta: patch([1,.14,.051],.005,.09,.74,{strike:[5.42,.26,.39]}),
  vibes: patch([1,.031,.075],.009,.23,1.12,{strike:[3.995,.29,.54]}),
  kalimba: patch([1,.19,.088],.003,.06,.25,{strike:[5.88,.4,.16],bend:12}),
  nylon: patch([1,.47,.13,.04,.09,.061,.02],.005,.084,.29,{strike:[3,.34,.23],bend:9}),
  tines: patch([1,.23,.13,.03],.009,.19,.54,{strike:[7.02,.21,.33]}),
  organ: patch([1,.62,.074,.39,.03,.16,.015,.073],.016,.92,.1),
  pad: patch([1,.35,.15,.23,.05,.08,.053],.32,.75,.63,{vibrato:true}),
  sub: patch([1,.21,.094],.007,.38,.075),
  rubber: patch([1,.45,.28,.19,.068],.004,.25,.063,{bend:108,strike:[4,.34,.14]}),
  pulse: patch([1,.73,.42,.02,.23,.18,.123,.03],.005,.29,.086,{bend:-19}),
  house: patch([1,.26,.33,.05,.117,.04],.007,.38,.075),
  breaks: patch([1,.42,.27,.17,.094,.12,.04],.006,.38,.075,{bend:65}),
  garage: patch([1,.05,.33,.01,.19,.01,.08],.007,.38,.075),
  wave: patch([1,.42,.2,.11,.1,.08,.071,.052],.021,.55,.16,{bend:-25}),
  trance: patch([1,.5,.333,.25,.2,.16,.143,.125,.11,.1,.09,.082],.007,.38,.075),
};
export type Instrument = keyof typeof patches;

export class Instruments {
  private readonly waves = new Map<Instrument,PeriodicWave>();
  private air?: AudioBuffer;
  private readonly vibrato: OscillatorNode;
  private readonly depth: GainNode;

  constructor(private ctx: BaseAudioContext, private play: Play) {
    this.vibrato = ctx.createOscillator();
    this.vibrato.frequency.value = 5.13;
    this.depth = gain(ctx, 7.5);
    this.vibrato.connect(this.depth);
    this.vibrato.start();
  }

  dispose() {
    this.vibrato.stop();
  }

  // A short puff precedes the reed. Opening the tone filter with the
  // breath makes a sustained note soften again as the pressure falls.
  private wind(channel: AudioNode, hz: number, at: number, length: number, attack: number, level: number) {
    const tone = filter(this.ctx,"lowpass",hz*2,-2);
    tone.frequency.setValueAtTime(hz*2,at);
    tone.frequency.exponentialRampToValueAtTime(hz*7,at+attack*1.6);
    tone.frequency.exponentialRampToValueAtTime(hz*3.2,at+length);
    tone.connect(channel);

    const breath = this.ctx.createBufferSource();
    breath.buffer = this.air ??= noise(this.ctx,.35);
    breath.playbackRate.value = .91+.16*Math.sin(at*13);
    const band = filter(this.ctx,"bandpass",Math.min(4300,1250+hz*2.5),1.7);
    const env = gain(this.ctx,0);
    env.connect(band).connect(channel);
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(level,at+attack*.45);
    env.gain.exponentialRampToValueAtTime(.00001,at+attack*3);
    this.play(breath,env,at,attack*3);
    return tone;
  }

  note(voice: Instrument, key: number, at: number, length: number, level: number, channel: AudioNode, cents = 0) {
    const sound = patches[voice];
    let wave = this.waves.get(voice);
    if (!wave) {
      const harmonics = sound.harmonics;
      wave = this.ctx.createPeriodicWave(new Float32Array(harmonics.length+1), [0,...harmonics]);
      this.waves.set(voice,wave);
    }
    const hz = 440 * 2 ** ((key-69+cents/100)/12);
    const source = this.ctx.createOscillator();
    source.setPeriodicWave(wave);
    source.frequency.value = hz;
    const attack = Math.min(sound.attack,length*.32);
    if (sound.bend) {
      source.detune.setValueAtTime(sound.bend,at);
      source.detune.linearRampToValueAtTime(0,at+Math.min(attack+.033,length*.6));
    }
    const env = gain(this.ctx,0);
    const wind = voice === "flute" || voice === "oboe" || voice === "clarinet";
    env.connect(wind ? this.wind(channel,hz,at,length,attack,level*(voice === "flute" ? .31 : .18)) : channel);
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(level,at+attack);
    env.gain.exponentialRampToValueAtTime(level*sound.sustain,at+length);
    env.gain.exponentialRampToValueAtTime(.00001,at+length+sound.release);
    this.play(source,env,at,length+sound.release,sound.vibrato ? this.depth : undefined);

    if (!sound.strike) return;
    const [ratio, strength, decay] = sound.strike;
    if (hz*ratio > this.ctx.sampleRate*.46) return;
    const overtone = this.ctx.createOscillator();
    overtone.frequency.value = hz*ratio;
    const hit = gain(this.ctx,0);
    hit.connect(channel);
    hit.gain.setValueAtTime(0,at);
    hit.gain.linearRampToValueAtTime(strength*level,at+.003);
    hit.gain.exponentialRampToValueAtTime(.00001,at+decay);
    this.play(overtone,hit,at,decay);
  }
}
