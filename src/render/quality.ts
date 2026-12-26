export type Quality = "performance" | "balanced" | "quality";
export type ViewDistance = "auto" | "near" | "medium" | "far";

const levels = ["performance", "balanced", "quality"] as const;
const profiles = [
  { pixels: 1, foliage: .5, facade: 42, props: 73, particles: .5, budget: 1.5 },
  { pixels: 1.5, foliage: .75, facade: 59, props: 94, particles: .75, budget: 2.2 },
  { pixels: 2, foliage: 1, facade: 73, props: 111, particles: 1, budget: 2.8 },
] as const;

// Distances in metres. Only automatic mode follows changes in load.
const automatic = ["near", "medium", "far"] as const;
const ranges = {
  near: { skyline: 350, forest: 265, ridge: 1800 },
  medium: { skyline: 526, forest: 389, ridge: 3000 },
  far: { skyline: 648, forest: 520, ridge: 3850 },
} as const;

/** Keep the driver's preference separate from temporary load shedding.
 * Nothing here selects different road geometry or changes the physics step. */
export class RenderQuality {
  preset: Quality = "balanced";
  viewDistance: ViewDistance = "auto";
  pressure = 0;

  get tier() { return Math.max(0, levels.indexOf(this.preset) - this.pressure); }
  get detail() { return profiles[this.tier]; }
  get range() { return ranges[this.viewDistance === "auto" ? automatic[this.tier] : this.viewDistance]; }
  get pixels() { return profiles[levels.indexOf(this.preset)].pixels; }
  get particles() { return this.detail.particles; }
}
