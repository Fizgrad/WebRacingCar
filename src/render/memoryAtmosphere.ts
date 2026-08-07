import { Color3, Scene, StandardMaterial } from "../babylon";
import type { Materials } from "./scene";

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
  groundDark: Rgb;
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
    sky: [0.68, 0.74, 0.92],
    fog: [0.89, 0.77, 0.82],
    cloud: [1.0, 0.96, 0.91],
    cloudBlush: [0.96, 0.78, 0.84],
    sun: [1.0, 0.84, 0.63],
    ground: [0.63, 0.73, 0.61],
    groundDark: [0.49, 0.60, 0.55],
    road: [0.31, 0.28, 0.39],
    roadEdge: [0.96, 0.77, 0.83],
    shardA: [0.94, 0.52, 0.68],
    shardB: [0.55, 0.49, 0.76],
  },
  {
    name: "BLEACHED NOON",
    caption: "太阳从未移动 / THE SUN NEVER MOVED",
    sky: [0.82, 0.86, 0.80],
    fog: [0.96, 0.90, 0.74],
    cloud: [1.0, 0.98, 0.88],
    cloudBlush: [0.92, 0.86, 0.69],
    sun: [1.0, 0.94, 0.72],
    ground: [0.74, 0.78, 0.61],
    groundDark: [0.58, 0.66, 0.53],
    road: [0.39, 0.35, 0.44],
    roadEdge: [1.0, 0.92, 0.77],
    shardA: [0.98, 0.70, 0.69],
    shardB: [0.66, 0.75, 0.66],
  },
  {
    name: "LILAC DUSK",
    caption: "这里曾经是家 / THIS USED TO BE HOME",
    sky: [0.56, 0.50, 0.72],
    fog: [0.86, 0.61, 0.74],
    cloud: [0.96, 0.83, 0.89],
    cloudBlush: [0.84, 0.55, 0.72],
    sun: [1.0, 0.63, 0.61],
    ground: [0.48, 0.60, 0.56],
    groundDark: [0.38, 0.49, 0.50],
    road: [0.22, 0.18, 0.32],
    roadEdge: [0.90, 0.60, 0.76],
    shardA: [0.94, 0.52, 0.68],
    shardB: [0.67, 0.56, 0.84],
  },
  {
    name: "BLUE HOUR",
    caption: "天黑之前不要回头 / DON'T TURN BACK BEFORE DARK",
    sky: [0.30, 0.39, 0.62],
    fog: [0.60, 0.58, 0.74],
    cloud: [0.73, 0.72, 0.86],
    cloudBlush: [0.68, 0.52, 0.72],
    sun: [0.96, 0.56, 0.66],
    ground: [0.36, 0.48, 0.48],
    groundDark: [0.27, 0.37, 0.43],
    road: [0.15, 0.14, 0.24],
    roadEdge: [0.72, 0.67, 0.88],
    shardA: [0.88, 0.48, 0.73],
    shardB: [0.47, 0.55, 0.82],
  },
] as const;

/**
 * Slowly moves the existing flat scene materials through four memory
 * chapters. It owns no meshes or textures and can therefore be reset without
 * rebuilding the world.
 */
export class MemoryAtmosphere {
  private readonly scene: Scene;
  private readonly materials: Materials;
  private lastChapterIndex = 0;

  constructor(scene: Scene, materials: Materials) {
    this.scene = scene;
    this.materials = materials;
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
    this.scene.fogStart = 150 - event * 58 + Math.sin(journeySeconds * 0.18) * event * 7;
    this.scene.fogEnd = 520 - event * 165 + Math.sin(journeySeconds * 0.13) * event * 12;

    applyMaterial(this.materials.ground, sample.current.ground, sample.next.ground, sample.mix, 0.25);
    applyMaterial(this.materials.groundDark, sample.current.groundDark, sample.next.groundDark, sample.mix, 0.25);
    applyMaterial(this.materials.road, sample.current.road, sample.next.road, sample.mix, 0.22);
    applyMaterial(this.materials.roadEdge, sample.current.roadEdge, sample.next.roadEdge, sample.mix, 0.32);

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

function applyMaterial(
  material: StandardMaterial,
  from: Rgb,
  to: Rgb,
  mix: number,
  emissiveScale: number,
): void {
  setColor3(material.diffuseColor, from, to, mix);
  material.emissiveColor.copyFrom(material.diffuseColor).scaleInPlace(emissiveScale);
}

function setColor3(target: Color3, from: Rgb, to: Rgb, mix: number): void {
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
