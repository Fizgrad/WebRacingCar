import { Instruments, type Instrument, type Play } from "./instruments";
import { Percussion } from "./percussion";
import type { ChamberVoice, DanceVoice, Measure } from "./score";

const bass: Record<DanceVoice, number[]> = {
  house:[2,5,7,10,14], breaks:[0,3,6,10,13], garage:[1,6,9,11,14],
  wave:[0,2,4,6,8,10,12,14], trance:[1,2,3,5,6,7,9,10,11,13,14,15],
};

type Band = { chords: Instrument; bass: Instrument; breakLead: Instrument; echo: Instrument };
const bands: Record<DanceVoice, Band> = {
  house:  { chords:"organ",  bass:"sub",    breakLead:"tines",   echo:"vibes" },
  breaks: { chords:"pulse",  bass:"rubber", breakLead:"kalimba", echo:"pulse" },
  garage: { chords:"tines",  bass:"sub",    breakLead:"vibes",   echo:"organ" },
  wave:   { chords:"pad",    bass:"pulse",  breakLead:"nylon",   echo:"tines" },
  trance: { chords:"trance", bass:"rubber", breakLead:"celesta", echo:"house" },
};

export class Ensemble {
  readonly instruments: Instruments;
  private readonly percussion: Percussion;

  constructor(ctx: BaseAudioContext, private centre: AudioNode,
    private left: AudioNode, private right: AudioNode, play: Play) {
    this.instruments = new Instruments(ctx,play);
    this.percussion = new Percussion(ctx,centre,left,right,play);
  }

  dispose() {
    this.instruments.dispose();
  }

  chamber(voice: ChamberVoice, [chord,melody]: Measure, start: number, beat: number, beats: number, index: number) {
    const swell = .88 + .12*Math.sin(index*Math.PI/4);
    const note = (part: Instrument, key: number, t: number, n: number, level: number, channel = this.left) =>
      this.instruments.note(part,key,start+t*beat,n*beat,level*swell,channel);
    const [bass,low,mid,high] = chord;
    let lead: Instrument = voice;

    // Each score has its own phrase lengths and hand-offs. The player
    // taking the melody leaves the accompaniment for that phrase.
    if (voice === "piano") {
      const minor = index >= 16 && index < 24;
      if (minor) lead = "clarinet";
      note("piano",bass,0,2.35,.072);
      for (let i = 1; i < beats; i++) {
        note("piano",chord[i],i,.92,.038);
        note("piano",high,i+.028,.94,.032);
      }
      if (index%4 === 0 || minor) note("horn",low,.08,2.6,.037,this.centre);
      if (!minor && index%2 === 0) note("celesta",high+12,.02,2.2,.055,this.right);
    } else if (voice === "harp") {
      const quiet = index >= 12 && index < 20;
      if (quiet) lead = "clarinet";
      else if (index%8 >= 4 && index < 32) lead = "flute";
      for (const [j,k] of [0,1,2,3,2,1].entries()) {
        note("harp",chord[k],j,3.6,j%3 ? .035 : .058);
      }
      note(quiet ? "cello" : "viola",quiet ? bass : mid,.04,5.52,.034,this.centre);
    } else if (voice === "cello") {
      const crossing = index >= 8 && index < 16;
      if (crossing && index%4 < 2) lead = "horn";
      note("piano",bass,0,3.7,.065);
      [low,mid,high,mid].forEach((k,i) => note(crossing ? "harp" : "piano",k,i,1.32,.037));
      if (crossing || index%2 === 1) note("viola",high,.23,3.54,.033,this.centre);
    } else if (voice === "flute") {
      const bridge = index >= 16 && index < 28;
      if (bridge) lead = index%4 < 2 ? "oboe" : "clarinet";
      note(bridge ? "cello" : "pizzicato",bass,0,bridge ? 2.78 : 1.43,.072);
      for (const i of [1,2]) {
        note("piano",chord[i],i,.92,.041);
        note(bridge ? "harp" : "pizzicato",high,i+.035,.8,.049);
      }
      if (index%4 === 3 && index < 39) note(bridge ? "flute" : "clarinet",high+12,2,.8,.049,this.centre);
    } else {
      const legato = index >= 12 && index < 24;
      if (legato && index < 20 && index%4 < 2) lead = "oboe";
      note("cello",bass,0,3.68,.053);
      [low,mid,high,mid,low,high,mid,high].forEach((k,i) =>
        note(legato ? "harp" : i%2 ? "pizzicato" : "piano",k,i/2,legato ? 1.25 : .86,.038));
      if (legato || index >= 32) note("viola",mid,.12,3.5,.035,this.centre);
    }

    for (const [t,key,accent=1,n=1] of melody) {
      const plucked = lead === "piano" || lead === "harp";
      note(lead,key,t,plucked ? n+.92 : n*.94,.099*accent,this.right);
      if (lead === "piano" && n > 1) note("celesta",key+12,t,1.45,.024*accent,this.centre);
      if (lead === "violin" || lead === "cello") {
        this.instruments.note(lead,key,start+t*beat+.019,n*.94*beat,.022*accent,this.centre,-4);
      }
    }
  }

  club(voice: DanceVoice, [chord,melody]: Measure, start: number, beat: number, index: number) {
    const quiet = (index >= 16 && index < 22) || index >= 46;
    const drop = index >= 24 && index < 40;
    const swing = voice === "garage" ? .19 : voice === "house" ? .08 : 0;
    const time = (step: number) => start+(step+(step%2 ? swing : 0))*beat/4;
    const note = (part: Instrument, key: number, at: number, n: number, level: number, channel = this.centre, cents = 0) =>
      this.instruments.note(part,key,at,n*beat,level,channel,cents);
    const band = bands[voice];
    const bright = voice === "wave" || voice === "trance";
    if (!quiet) {
      this.percussion.bar(voice,index,time,drop);
      for (const i of bass[voice]) {
        const octave = voice === "wave" && i%4 === 2 ? 12 : 0;
        note(band.bass,chord[0]+octave,time(i),voice === "trance" ? .21 : i%2 ? .32 : .44,.114);
      }
    } else note("sub",chord[0],start,3.8,.079);

    for (const key of chord.slice(1)) {
      if (bright || quiet) {
        const backing = quiet ? "pad" : band.chords;
        note(backing,key,start,3.93,.022,this.left,-5);
        note(backing,key,start+.017,3.93,.019,this.right,5);
      } else {
        for (const s of voice === "garage" ? [3,9,14] : [2,6,10,14])
          note(band.chords,key,time(s),voice === "garage" ? .8 : .35,.032,this.left);
      }
    }
    // Exchange the lead and its delayed answer at the break. Keep the
    // long ringing notes in the gaps where the kick and hats rest.
    for (const [t,key,accent=1,n=1] of melody) {
      const at = time(t*4);
      note(quiet ? band.breakLead : voice,key,at,quiet ? n+1 : n,.083*accent);
      note(quiet ? voice : band.echo,key,at+beat*.75,n,.026*accent,this.right,4);
      if (drop && bright) note("pulse",key-12,at,n,.028*accent,this.left,-7);
    }
  }
}
