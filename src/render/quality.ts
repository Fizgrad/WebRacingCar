export type Quality = "performance" | "balanced" | "quality";
export type ViewDistance = "auto" | "near" | "medium" | "far";

const levels = ["performance", "balanced", "quality"] as const;
const profiles = [
  { pixels: 1, facade: 59, props: 94, particles: .75, budget: 2.2 },
  { pixels: 1.5, facade: 84, props: 112, particles: .9, budget: 3.2 },
  { pixels: 2, facade: 117, props: 144, particles: 1, budget: 4.8 },
] as const;

// Distances in metres. Only automatic mode follows changes in load.
const automatic = ["near", "medium", "far"] as const;
const ranges = {
  near: { skyline: 350, forest: 265, ridge: 1800 },
  medium: { skyline: 526, forest: 389, ridge: 3000 },
  far: { skyline: 648, forest: 520, ridge: 3850 },
} as const;

type Extent = { skyline: number; forest: number; ridge: number };

export const farthestRidge = ranges.far.ridge;
// Leave room for elevation, the camera boom and the outer grid. Use one
// perspective projection for every ring, the river and their reflections.
export const landscapeFarPlane = farthestRidge + 768;

/** Keep the driver's preference separate from temporary load shedding.
 * Nothing here selects different road geometry or changes the physics step. */
export class RenderQuality {
  preset: Quality = "balanced";
  viewDistance: ViewDistance = "auto";
  pressure = 0;

  // A slow frame can shorten the automatic horizon without changing
  // the building geometry immediately in front of the driver.
  get tier() { return levels.indexOf(this.preset); }
  get rangeTier() { return Math.max(0, this.tier - this.pressure); }
  get detail() { return profiles[this.tier]; }
  get range() { return ranges[this.viewDistance === "auto" ? automatic[this.rangeTier] : this.viewDistance]; }
  private destination?: Extent;
  private resident?: Extent;
  private readonly from: Extent = { ...ranges.medium };
  private readonly visible: Extent = { ...ranges.medium };
  private progress = 1;

  /** Allocate the larger horizon once, then fade the visible distance.
   * When shrinking, release the outer ring only after it becomes invisible.
   * Headless and one-off renders can use the target distances immediately. */
  advance(seconds: number) {
    const target = this.range;
    if (!this.destination) {
      this.destination = this.resident = target;
      Object.assign(this.visible,target);
      return false;
    }
    if (target!==this.destination) {
      this.destination = target;
      if (target.ridge>this.resident!.ridge) this.resident = target;
      Object.assign(this.from,this.visible);
      this.progress = 0;
    }
    if (this.progress===1) return false;
    this.progress = Math.min(1,this.progress+seconds/1.38);
    const t = this.progress*this.progress*(3-2*this.progress);
    this.visible.forest = this.from.forest + (target.forest-this.from.forest)*t;
    this.visible.skyline = this.from.skyline + (target.skyline-this.from.skyline)*t;
    this.visible.ridge = this.from.ridge + (target.ridge-this.from.ridge)*t;
    if (this.progress===1) this.resident = target;
    return true;
  }

  get streamRange() { return this.resident ?? this.range; }
  get visibleRange() { return this.destination ? this.visible : this.range; }
  get pixels() { return this.detail.pixels; }
  get particles() { return this.detail.particles; }
}
