export type Quality = "performance" | "balanced" | "quality";

const levels = ["performance", "balanced", "quality"] as const;
const profiles = [
  { pixels: 1, skyline: 417, forest: 306, foliage: .5, facade: 42, props: 73, particles: .5, budget: 1.5 },
  { pixels: 1.5, skyline: 526, forest: 389, foliage: .75, facade: 59, props: 94, particles: .75, budget: 2.2 },
  { pixels: 2, skyline: 595, forest: 463, foliage: 1, facade: 73, props: 111, particles: 1, budget: 2.8 },
] as const;

/** Keep the driver's preference separate from temporary load shedding.
 * Nothing here selects different road geometry or changes the physics step. */
export class RenderQuality {
  preset: Quality = "balanced";
  pressure = 0;

  get tier() { return Math.max(0, levels.indexOf(this.preset) - this.pressure); }
  get detail() { return profiles[this.tier]; }
  get pixels() { return profiles[levels.indexOf(this.preset)].pixels; }
  get particles() { return this.detail.particles; }
}
