import type { Instrument } from "./instruments";

/** Original short scores. Chords run bass first; melody entries give the
 * (fractional) beat within that bar, MIDI note number, and optional accent.
 * Empty bars let both the instrument and the room decay. */
export type Note = [beat: number, key: number, accent?: number, duration?: number];
export type Measure = [number[], Note[]];
export type DreamVoice = "felt" | "glass" | "box";
export type ChamberVoice = "piano" | "harp" | "cello" | "flute" | "violin";
export type DanceVoice = "house" | "breaks" | "garage" | "wave" | "trance";

interface Composition {
  id: string;
  label: string;
  bpm: number;
  beats: number;
  bars: Measure[];
}

export interface DreamScore extends Composition {
  voice: DreamVoice;
  duet: [answer: Instrument, solo: Instrument];
  soloBars: [start: number, endExclusive: number];
}

export type Score = DreamScore | (Composition & {voice: ChamberVoice | DanceVoice});

export const DREAM_TRACKS: readonly DreamScore[] = [
  {
    id: "afternoon", label: "午后失物", bpm: 64, beats: 4, voice: "felt",
    duet: ["celesta","clarinet"], soloBars: [4,12],
    // A piano in an empty school. A different note is missing on each return.
    bars: [
      [[38, 54, 57, 61, 64], [[.18, 69], [1.52, 66, .77], [3.08, 64, .66]]],
      [[37, 52, 57, 61], [[.49, 61, .8], [2.56, 64]]],
      [[35, 50, 54, 57, 61], [[.06, 66], [1.54, 71, .85], [2.07, 69, .55]]],
      [[31, 50, 54, 59], []],
      [[40, 55, 59, 62, 66], [[.44, 71, .72], [1.05, 74], [2.56, 73, .76]]],
      [[42, 54, 57, 61, 64], [[.03, 69], [2.53, 66, .61]]],
      [[31, 50, 54, 59, 62], [[1.07, 64, .75], [2.03, 62], [3.04, 59, .56]]],
      [[31, 50, 58, 62, 64], [[1.01, 58, .72]]],
      [[38, 54, 57, 61, 64], [[.14, 69], [1.48, 66, .73], [2.98, 64, .66]]],
      [[33, 52, 57, 59, 61], [[.46, 61], [1.58, 64, .64], [3.56, 69, .47]]],
      [[35, 54, 57, 61, 62], [[.07, 71], [1.52, 73], [3.07, 78, .63]]],
      [[30, 52, 57, 61], [[.51, 76, .78], [2.04, 73, .53]]],
      [[31, 50, 54, 59, 62], [[.15, 71], [1.53, 69], [2.62, 66, .66]]],
      [[40, 55, 59, 62, 66], [[.53, 64], [2.06, 59, .64]]],
      [[33, 52, 55, 59, 62], [[1.56, 62, .66], [2.56, 64, .69]]],
      [[33, 52, 57, 61], []],
    ],
  },
  {
    id: "tide", label: "泳池潮汐", bpm: 52, beats: 5, voice: "glass",
    duet: ["vibes","flute"], soloBars: [4,8],
    // Slow 3+2 metre, high glass over low swells. One ceiling lamp goes flat.
    bars: [
      [[36, 51, 55, 62, 65], [[.38, 79, .73], [3, 74]]],
      [[32, 51, 55, 60, 62], [[1.05, 72, .84], [3.58, 67, .61]]],
      [[34, 53, 55, 60, 62], [[.12, 65], [2.97, 67, .72]]],
      [[31, 50, 53, 58, 62], []],
      [[29, 51, 55, 56, 60], [[.18, 72], [1.6, 70, .65], [3.04, 67]]],
      [[33, 52, 55, 60, 64], [[.61, 64, .85]]],
      [[32, 51, 55, 60, 63], [[1.55, 63], [2.98, 67], [4.1, 72, .6]]],
      [[34, 53, 56, 60, 62], [[.12, 74, .77]]],
      [[36, 51, 55, 62, 65], [[.35, 79, .65], [3.02, 74]]],
      [[39, 55, 58, 62, 65], [[.66, 75], [2.08, 74, .58], [3.55, 70]]],
      [[29, 48, 55, 56, 63], [[.22, 67], [3.09, 68, .67]]],
      [[31, 50, 55, 60, 62], []],
    ],
  },
  {
    id: "last-bus", label: "昨日末班", bpm: 72, beats: 3, voice: "box",
    duet: ["pizzicato","accordion"], soloBars: [4,12],
    // A wind-up waltz that forgets the third beat.
    bars: [
      [[33, 48, 52, 59], [[.05, 76], [.96, 72, .66], [1.51, 71, .6]]],
      [[28, 47, 55, 59], [[.06, 67], [2.02, 64, .6]]],
      [[29, 48, 52, 57], [[.03, 69], [1.54, 72, .83]]],
      [[36, 52, 55, 59], [[.17, 71, .67]]],
      [[38, 53, 57, 60], [[.06, 74], [1.07, 69, .83], [1.55, 65, .71]]],
      [[33, 52, 57, 60], [[.12, 64], [2.51, 67, .62]]],
      [[31, 50, 55, 59], [[.24, 71], [1.56, 74, .66]]],
      [[28, 50, 56, 59], []],
      [[33, 48, 52, 59], [[.07, 76], [.98, 72, .73], [1.53, 71, .61]]],
      [[31, 52, 55, 59], [[.06, 79], [1.54, 76, .72]]],
      [[29, 48, 52, 57], [[.13, 77], [1.16, 72, .71], [2.15, 69, .6]]],
      [[34, 53, 57, 62], [[.02, 65], [1.49, 62, .61]]],
      [[33, 52, 57, 60], [[.05, 64], [2.16, 69, .84]]],
      [[29, 48, 52, 57], [[.15, 72, .73], [1.53, 71, .6]]],
      [[28, 50, 57, 59], [[.19, 69], [1.59, 68, .81]]],
      [[28, 47, 52, 56], []],
    ],
  },
];
