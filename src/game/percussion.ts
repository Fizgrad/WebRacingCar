import { gain } from "./acoustics";
import type { Play } from "./instruments";
import type { DanceVoice } from "./score";

const seconds = { kick:.48, snare:.26, hat:.062, open:.25, clap:.26, shaker:.105, rim:.11, tom:.36, ride:.54 };
type Drum = keyof typeof seconds;
const kicks: Record<DanceVoice, number[]> = {
  house:[0,4,8,12], breaks:[0,6,10], garage:[0,7,10], wave:[0,4,8,11,12], trance:[0,4,8,12],
};
const fills: Record<DanceVoice, Drum[]> = {
  house:["rim","rim","clap"], breaks:["snare","rim","snare"], garage:["rim","clap","rim"],
  wave:["tom","tom","tom"], trance:["snare","snare","clap"],
};

// Generate short mono hits on first use. Separate noise seeds keep layered
// attacks from reinforcing each other. All envelope times are in seconds.
function drum(ctx: BaseAudioContext, kind: Drum) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(rate*seconds[kind]), rate);
  const data = buffer.getChannelData(0);
  const tau = 2*Math.PI;
  const cutoff = 1-Math.exp(-tau*3800/rate);
  const clapGain = .73*Math.sqrt((2-cutoff)/cutoff);
  let state = 35746 + kind.charCodeAt(0)*10 + kind.length, previous = 0, smooth = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i/rate;
    state = (Math.imul(state,1664525)+1013904223) >>> 0;
    const noise = state/2147483648 - 1;
    const bright = .5*(noise-previous);
    previous = noise;
    if (kind === "kick") {
      const phase = tau*(49*t + 2.55*(1-Math.exp(-49*t)));
      data[i] = Math.sin(phase)*Math.exp(-11*t) + .18*noise*Math.exp(-310*t);
    } else if (kind === "snare") {
      data[i] = (.65*noise + .35*Math.sin(1194*t))*Math.exp(-23*t);
    } else if (kind === "clap") {
      // Three close, dry hand strikes followed by a diffuse tail.
      smooth += cutoff*(noise-smooth);
      const burst = t < .033 ? Math.exp(-185*(t%.011)) : .69*Math.exp(-21*(t-.033));
      data[i] = clapGain*smooth*burst;
    } else if (kind === "rim") {
      data[i] = (.54*Math.sin(tau*497*t)+.31*Math.sin(tau*1685*t)+.19*noise)*Math.exp(-59*t);
    } else if (kind === "tom") {
      const phase = tau*(116*t + 1.67*(1-Math.exp(-48*t)));
      data[i] = (.78*Math.sin(phase)+.15*Math.sin(1.54*phase))*Math.exp(-15*t);
    } else if (kind === "shaker") {
      data[i] = bright*Math.min(1,t/.016)*Math.exp(-42*t);
    } else if (kind === "ride") {
      const ring = .18*Math.sin(tau*583*t)+.13*Math.sin(tau*2272*t)+.09*Math.sin(tau*3137*t);
      data[i] = ring*Math.exp(-10*t)+.48*bright*Math.exp(-28*t);
    } else data[i] = bright*Math.exp(-5*t/seconds[kind]);
    data[i] *= Math.min(1, t*3000, (data.length-i-1)*125/rate);
  }
  return buffer;
}

export class Percussion {
  private readonly kit = new Map<Drum,AudioBuffer>();

  constructor(private ctx: BaseAudioContext, private centre: AudioNode,
    private left: AudioNode, private right: AudioNode,
    private play: Play) {}

  private hit(kind: Drum, at: number, level: number, channel = this.centre, rate = 1) {
    let buffer = this.kit.get(kind);
    if (!buffer) {
      buffer = drum(this.ctx,kind);
      this.kit.set(kind,buffer);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const env = gain(this.ctx,level);
    env.connect(channel);
    this.play(src,env,at,buffer.duration/rate);
  }

  bar(voice: DanceVoice, index: number, time: (step: number) => number, drop: boolean) {
    const fill = index%8 === 7;
    for (const i of kicks[voice]) this.hit("kick",time(i),.21);
    for (const i of [4,12]) {
      if (voice === "house" || (voice === "garage" && i === 12)) this.hit("clap",time(i),.124);
      else if (voice === "garage") this.hit("rim",time(i),.116);
      else this.hit("snare",time(i),.124);
      if (voice === "trance" && drop) this.hit("clap",time(i)+.012,.071,this.left);
    }
    for (let i = 0; i < (fill ? 13 : 16); i += drop || voice === "breaks" ? 1 : 2) {
      if (i%4 === 2) {
        if (voice === "trance" && drop) this.hit("ride",time(i),.055,this.right);
        else if (voice === "wave" && i === 14 && index%2) this.hit("tom",time(i),.067,this.left,1.23);
        else if (voice === "garage" || (voice === "house" && i%8 === 6)) this.hit("shaker",time(i),.092,this.left);
        else this.hit("open",time(i),.084);
      } else if (voice === "breaks" && i%8 === 3) this.hit("rim",time(i),.036,this.left);
      else this.hit("hat",time(i),i%2 ? .039 : .057,this.right);
    }
    if (fill) fills[voice].forEach((kind,i) => {
      this.hit(kind,time(13+i),.045+i*.03,this.centre,kind === "tom" ? 1.46-i*.26 : 1);
    });
  }
}
