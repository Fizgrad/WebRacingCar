import { Color3, Scene } from "../babylon";

export type Rgb = readonly [number, number, number];

export interface MemoryChapterStyle {
  name: string;
  caption: string;
  sky: Rgb;
  fog: Rgb;
  cloud: Rgb;
  cloudBlush: Rgb;
  sun: Rgb;
  ground: Rgb;
  road: Rgb;
  roadEdge: Rgb;
  shardA: Rgb;
  shardB: Rgb;
}

export interface MemoryAtmosphereState {
  mood: number;
  chapterIndex: number;
  chapterName: string;
  caption: string | null;
}

export const MEMORY_CHAPTERS: ReadonlyArray<MemoryChapterStyle> = [
  {
    name: "FAMILIAR AFTERNOON",
    caption: "你又回到了这个下午 / AFTERNOON, AGAIN",
    sky: [0.55, 0.72, 0.87],
    fog: [0.88, 0.776, 0.742],
    cloud: [1.0, 0.937, 0.862],
    cloudBlush: [0.937, 0.68, 0.59],
    sun: [1.0, 0.78, 0.519],
    ground: [0.63, 0.73, 0.61],
    road: [0.31, 0.28, 0.39],
    roadEdge: [0.96, 0.77, 0.83],
    shardA: [0.94, 0.52, 0.68],
    shardB: [0.55, 0.49, 0.76],
  },
  {
    name: "BLEACHED NOON",
    caption: "太阳从未移动 / THE SUN NEVER MOVED",
    sky: [0.645, 0.848, 0.888],
    fog: [0.865, 0.884, 0.87],
    cloud: [1.0, 0.98, 0.88],
    cloudBlush: [0.92, 0.86, 0.69],
    sun: [1.0, 0.94, 0.72],
    ground: [0.74, 0.78, 0.61],
    road: [0.39, 0.35, 0.44],
    roadEdge: [1.0, 0.92, 0.77],
    shardA: [0.98, 0.70, 0.69],
    shardB: [0.66, 0.75, 0.66],
  },
  {
    name: "LILAC DUSK",
    caption: "这里曾经是家 / THIS USED TO BE HOME",
    sky: [0.526, 0.49, 0.746],
    fog: [0.86, 0.61, 0.74],
    cloud: [0.96, 0.83, 0.89],
    cloudBlush: [0.84, 0.55, 0.72],
    sun: [1.0, 0.63, 0.61],
    ground: [0.48, 0.60, 0.56],
    road: [0.22, 0.18, 0.32],
    roadEdge: [0.90, 0.60, 0.76],
    shardA: [0.94, 0.52, 0.68],
    shardB: [0.67, 0.56, 0.84],
  },
  {
    name: "BLUE HOUR",
    caption: "天黑之前不要回头 / DON'T TURN BACK BEFORE DARK",
    sky: [0.29, 0.385, 0.613],
    fog: [0.558, 0.586, 0.755],
    cloud: [0.73, 0.72, 0.86],
    cloudBlush: [0.68, 0.52, 0.72],
    sun: [0.96, 0.56, 0.66],
    ground: [0.36, 0.48, 0.48],
    road: [0.15, 0.14, 0.24],
    roadEdge: [0.72, 0.67, 0.88],
    shardA: [0.88, 0.48, 0.73],
    shardB: [0.47, 0.55, 0.82],
  },
] as const;

/**
 * Controls fog distance, chapter timing and caption transitions. Daylight
 * applies this same mood to all the materials without rebuilding the world.
 */
export class MemoryAtmosphere {
  private readonly scene: Scene;
  private lastChapterIndex = 0;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  update(journeySeconds: number, eventIntensity: number): MemoryAtmosphereState {
    const chapterDuration = 54;
    const chapterPosition = Math.max(0, journeySeconds) / chapterDuration;
    const cycle = Math.floor(chapterPosition);
    const chapterIndex = cycle % MEMORY_CHAPTERS.length;
    const local = chapterPosition - cycle;
    const transition = smoothstep(clamp01((local - 0.70) / 0.30));
    const mood = chapterIndex + transition;
    const sample = sampleMemoryChapter(mood);
    const event = clamp01(eventIntensity);

    setColor4(this.scene.clearColor, sample.current.sky, sample.next.sky, sample.mix);
    setColor3(this.scene.fogColor, sample.current.fog, sample.next.fog, sample.mix);
    this.scene.fogStart = 42 - event * 21 + Math.sin(journeySeconds * 0.18) * event * 7;
    this.scene.fogEnd = 520 - event * 165 + Math.sin(journeySeconds * 0.13) * event * 12;

    let caption: string | null = null;
    if (chapterIndex !== this.lastChapterIndex) {
      caption = MEMORY_CHAPTERS[chapterIndex].caption;
      this.lastChapterIndex = chapterIndex;
    }

    return {
      mood,
      chapterIndex,
      chapterName: MEMORY_CHAPTERS[chapterIndex].name,
      caption,
    };
  }

  reset(): void {
    this.lastChapterIndex = 0;
    this.update(0, 0);
  }
}

export function sampleMemoryChapter(mood: number): {
  current: MemoryChapterStyle;
  next: MemoryChapterStyle;
  mix: number;
} {
  const count = MEMORY_CHAPTERS.length;
  const wrapped = ((mood % count) + count) % count;
  const index = Math.floor(wrapped);
  return {
    current: MEMORY_CHAPTERS[index],
    next: MEMORY_CHAPTERS[(index + 1) % count],
    mix: smoothstep(wrapped - index),
  };
}

export function setColor3(target: Color3, from: Rgb, to: Rgb, mix: number): void {
  target.set(
    lerp(from[0], to[0], mix),
    lerp(from[1], to[1], mix),
    lerp(from[2], to[2], mix),
  );
}

function setColor4(
  target: { r: number; g: number; b: number; a: number },
  from: Rgb,
  to: Rgb,
  mix: number,
): void {
  target.r = lerp(from[0], to[0], mix);
  target.g = lerp(from[1], to[1], mix);
  target.b = lerp(from[2], to[2], mix);
  target.a = 1;
}

function lerp(from: number, to: number, mix: number): number {
  return from + (to - from) * mix;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
}
