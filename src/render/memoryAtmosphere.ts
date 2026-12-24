import type { Color3 } from "../babylon";

export type Rgb = readonly [number, number, number];
export type Weather = "clear" | "mist" | "rain";

interface MemoryChapterStyle {
  name: string;
  label: string;
  caption: string;
  sky: Rgb;
  fog: Rgb;
  cloud: Rgb;
  cloudBlush: Rgb;
  sun: Rgb;
  direction: Rgb;
  ground: Rgb;
  road: Rgb;
  roadEdge: Rgb;
  mist: number;
  daylight: number;
}

// Map axes are east (+X), up (+Y) and south (+Z). The low western light
// tracks the river. The night key is cool reflected light from the moon.
export const MEMORY_CHAPTERS: readonly MemoryChapterStyle[] = [
  {
    name: "BLEACHED NOON", label: "炽热正午",
    caption: "太阳从未移动 / THE SUN NEVER MOVED",
    sky: [.674,.865,.944], fog: [.92,.919,.835],
    cloud: [1,.98,.88], cloudBlush: [.95,.875,.704],
    sun: [1,.95,.74], direction: [-.13,.88,.46],
    ground: [.71,.775,.591], road: [.39,.35,.44], roadEdge: [1,.92,.77],
    mist: .29, daylight: 1,
  },
  {
    name: "FAMILIAR AFTERNOON", label: "盛夏午后",
    caption: "你又回到了这个下午 / AFTERNOON, AGAIN",
    sky: [.652,.818,.963], fog: [.824,.846,.847],
    cloud: [1,.957,.906], cloudBlush: [.997,.784,.702],
    sun: [1,.832,.615], direction: [-.799,.508,-.318],
    ground: [.642,.762,.607], road: [.33,.314,.38], roadEdge: [.97,.831,.78],
    mist: .17, daylight: .97,
  },
  {
    name: "LAST FERRY", label: "日落时分",
    caption: "最后一班船刚刚离开 / THE LAST FERRY",
    sky: [.659,.579,.836], fog: [.911,.616,.602],
    cloud: [1,.786,.69], cloudBlush: [1,.48,.359],
    sun: [1.19,.563,.298], direction: [-.933,.139,-.331],
    ground: [.535,.598,.555], road: [.272,.208,.329], roadEdge: [.956,.635,.62],
    mist: .38, daylight: .63,
  },
  {
    name: "BLUE HOUR", label: "蓝调时刻",
    caption: "天黑之前不要回头 / DON'T TURN BACK BEFORE DARK",
    sky: [.328,.394,.691], fog: [.495,.506,.754],
    cloud: [.646,.622,.851], cloudBlush: [.78,.479,.663],
    sun: [.70,.416,.551], direction: [-.912,.062,-.401],
    ground: [.401,.51,.56], road: [.186,.164,.286], roadEdge: [.72,.67,.88],
    mist: .46, daylight: .24,
  },
  {
    name: "THE OTHER BANK", label: "深夜",
    caption: "对岸还有一盏灯 / ACROSS THE RIVER",
    sky: [.155,.221,.407], fog: [.153,.201,.338],
    cloud: [.238,.303,.467], cloudBlush: [.321,.269,.441],
    sun: [.234,.326,.53], direction: [-.286,.419,.861],
    ground: [.266,.378,.494], road: [.144,.162,.218], roadEdge: [.57,.647,.802],
    mist: .23, daylight: .035,
  },
  {
    name: "WHITE EMPEROR", label: "清晨",
    caption: "朝辞白帝彩云间 / FIRST LIGHT",
    sky: [.589,.725,.846], fog: [.852,.814,.853],
    cloud: [.932,.89,.911], cloudBlush: [.975,.718,.755],
    sun: [1,.721,.621], direction: [.915,.153,-.371],
    ground: [.632,.684,.684], road: [.298,.299,.385], roadEdge: [.956,.79,.866],
    mist: .9, daylight: .67,
  },
];

/** Start in the afternoon and ease through each last third. Pinned hours
 * work in the garage, during driving and while the scene is frozen. */
export class MemoryAtmosphere {
  hour: number | null = null;
  private lastChapter = 1;

  update(seconds: number) {
    const cycle = 1 + Math.max(0, seconds) / 75;
    const chapter = this.hour ?? Math.floor(cycle) % MEMORY_CHAPTERS.length;
    const transition = this.hour === null ? Math.max(0, (cycle - Math.floor(cycle) - .62) / .38) : 0;
    const current = MEMORY_CHAPTERS[chapter];
    const caption = chapter !== this.lastChapter && this.hour === null ? current.caption : null;
    this.lastChapter = chapter;
    return { mood: chapter + transition, chapterName: current.name, caption };
  }

  reset() { this.lastChapter = 1; }
}

export function sampleMemoryChapter(mood: number) {
  const count = MEMORY_CHAPTERS.length;
  const wrapped = ((mood % count) + count) % count;
  const index = Math.floor(wrapped), t = wrapped - index;
  return {
    current: MEMORY_CHAPTERS[index],
    next: MEMORY_CHAPTERS[(index + 1) % count],
    mix: t*t*(3-2*t),
  };
}

export function setColor3(target: Color3, from: Rgb, to: Rgb, mix: number) {
  target.set(from[0] + (to[0] - from[0]) * mix, from[1] + (to[1] - from[1]) * mix,
    from[2] + (to[2] - from[2]) * mix);
}
