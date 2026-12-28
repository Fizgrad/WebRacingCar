import type { Engine } from "../babylon";
import type { Quality, RenderQuality } from "./quality";

export type ResolutionMode = "auto" | "fixed" | "adaptive";

interface FrameLoad {
  cpu: number;
  gpu: number;
  /** Timestamp of the last completed hardware query, held between results. */
  gpuStamp?: number;
  gpuPending?: number;
  /** Advances on a map jump, pause, visibility change or new vehicle. */
  revision?: number;
  physics: number;
  streaming: number;
  speedKmh?: number;
}

/** Keep one running sum per signal. Removing the largest reading prevents
 * one shader compilation, upload or timer spike from driving a resize. */
class Timing {
  private total = 0;
  private peak = 0;
  count = 0;

  add(ms: number) {
    this.count++;
    this.total += ms;
    this.peak = Math.max(this.peak, ms);
  }

  get mean() {
    return this.count > 2 ? (this.total - this.peak) / (this.count - 1) : 0;
  }

  reset() {
    this.count = this.total = this.peak = 0;
  }
}

const frameBudget = 1000 / 60;
const gpuBudget = frameBudget * .75; // reserve headroom for browser composition
const minimumDensity = { performance: .68, balanced: .76, quality: 1 };

/** Adjust the drawing buffer separately from the geometry and simulation.
 * Low and medium presets adapt by default. High resolution remains locked
 * for photography unless the player explicitly enables adaptive scaling. */
export class DrivingResolution {
  private policy: ResolutionMode = "auto";
  private state = "Native";
  private scale = 1;
  private limit = 1;
  private readonly frame = new Timing();
  private readonly cpu = new Timing();
  private readonly gpu = new Timing();
  private readonly simulation = new Timing();
  private revision?: number;
  private lastStamp?: number;
  private nearThirty = 0;
  private moving = false;
  private restingWindows = 0;
  private seconds = 0;
  private fastWindows = 0;
  private previousFps = 0;
  private previousScale = 1;
  private blockedAt = 0;
  private uncertainWindows = 0;
  private resizeCooldown = 0;
  private slowQuery = false;

  constructor(private readonly engine: Engine, readonly quality: RenderQuality,
    private readonly dpr = () => window.devicePixelRatio || 1) {
    this.scale = 1 / engine.getHardwareScalingLevel();
    this.reset();
  }

  get native() {
    const density = this.quality.preset === "quality" ? Math.max(1.4, this.dpr()) : this.dpr();
    return Math.min(density, this.quality.pixels);
  }
  get mode() { return this.policy; }
  get adaptive() {
    return this.mode === "adaptive" || (this.mode === "auto" && this.quality.preset !== "quality");
  }
  get density() { return this.scale; }
  get ratio() { return this.scale / this.limit; }
  get reason() { return this.adaptive ? this.state : "Fixed"; }
  private get floor() { return Math.min(this.limit, minimumDensity[this.quality.preset]); }

  setMode(mode: ResolutionMode) {
    if (mode === this.mode) return;
    this.policy = mode;
    this.reset();
  }

  select(preset: Quality) {
    if (this.quality.preset === preset) return;
    this.quality.preset = preset;
    this.reset();
  }

  reset() {
    this.quality.pressure = 0;
    this.limit = this.native;
    this.resize(this.limit);
    this.restart();
  }

  viewportChanged() {
    if (this.limit !== this.native) this.reset();
    else this.restart();
  }

  // Discard evidence from a different camera or viewport. Keep the current
  // drawing buffer to avoid another allocation on top of a map jump.
  private restart() {
    this.clearWindow();
    this.previousFps = this.fastWindows = this.restingWindows = 0;
    this.blockedAt = this.resizeCooldown = this.uncertainWindows = 0;
    this.state = this.scale < this.limit ? "Hold" : "Native";
  }

  private clearWindow() {
    this.moving = this.slowQuery = false;
    this.nearThirty = this.seconds = 0;
    this.frame.reset();
    this.cpu.reset();
    this.gpu.reset();
    this.simulation.reset();
  }

  sample(dt: number, load: FrameLoad) {
    const quality = this.quality;
    if (quality.viewDistance !== "auto") quality.pressure = 0;
    if (!this.adaptive && quality.preset === "quality") return;
    if (this.revision !== load.revision || dt > .75) {
      this.revision = load.revision;
      this.lastStamp = load.gpuStamp;
      this.restart();
      return;
    }
    if (!(dt > 0)) return;
    // A map upload may stall one frame. At very low refresh, however,
    // every frame can be this slow. Require fresh hardware evidence to
    // count such intervals, otherwise the controller could never recover.
    if (dt > .18 && !(load.gpuStamp && load.gpuStamp !== this.lastStamp && load.gpu > 80)) return;
    const pending = load.gpuPending ?? 0;
    this.resizeCooldown = Math.max(0, this.resizeCooldown - dt);
    // An asynchronous timer can hold the same reading for a dozen frames.
    // Only independent completions count toward the GPU budget.
    if (load.gpu > 0 && (load.gpuStamp === undefined || load.gpuStamp !== this.lastStamp)) {
      this.lastStamp = load.gpuStamp;
      this.gpu.add(Math.min(load.gpu, 100));
    }
    if (pending >= 6 && load.gpu > 0) this.slowQuery = true;
    // A deep queue can still report 60 callbacks/s. Ignore a lone
    // expensive compilation before the first few valid timer results.
    if (this.adaptive && pending === 8 && dt < .023 && !this.resizeCooldown &&
      load.gpu > 11.5 && (load.gpuStamp === undefined || this.gpu.mean > 11.5)) {
      if (this.lower(Math.sqrt(10.5 / load.gpu), "Queue")) {
        this.clearWindow();
        this.previousFps = this.fastWindows = this.uncertainWindows = 0;
        return;
      }
    }
    if (dt >= .029 && dt <= .0365) this.nearThirty++;
    if ((load.speedKmh ?? 0) > 3) this.moving = true;
    this.seconds += dt;
    this.frame.add(dt * 1000);
    this.cpu.add(Math.min(load.cpu, 55));
    this.simulation.add(Math.min(load.physics + load.streaming, 40));
    // Only shorten the observation window under confirmed GPU overload.
    // A 30 Hz device still has a full 33 ms budget for rendering.
    const gpu = this.gpu.mean;
    const cpu = this.cpu.mean, sim = this.simulation.mean;
    const cpuBound = (sim > 7 && gpu < 2 * cpu) || (cpu > 14 && (gpu ? cpu > gpu * 1.25 : cpu > 19));
    const urgent = this.adaptive && !this.resizeCooldown && this.scale > this.floor + .01 &&
      gpu > 25 && !cpuBound;
    if (this.seconds < (urgent ? .65 : 1.5) || this.frame.count < (urgent ? 8 : 18)) return;
    const fps = 1000 / this.frame.mean;
    const mostlyThirty = this.nearThirty >= this.frame.count * .68;
    const slowQuery = this.slowQuery;
    this.restingWindows = this.moving ? 0 : this.restingWindows + 1;
    this.clearWindow();

    // Several mobile browsers deliver one callback every 33 ms. At that
    // cadence physics advances twice per frame, even on empty roads.
    const capped = (fps > 28.8 || (mostlyThirty && fps > 25))
      && fps < 31 && cpu < 23 && sim < 17 && gpu < 24;
    const saturated = gpu > frameBudget * .915 && fps < 65;
    const spareGpu = gpu > 0 && gpu < 11;
    const targetFps = spareGpu && !cpuBound ? 45.5 : 50;
    const busy = !capped && (saturated || fps < targetFps);
    const probe = !saturated;
    const uncertain = busy && probe && gpu > 0 && !cpuBound && fps >= 30;
    this.uncertainWindows = uncertain ? this.uncertainWindows + 1 : 0;
    // Without a reliable hardware bottleneck, validate a single trial
    // against its baseline. Retry only if the workload changes.
    if (!probe || fps < this.blockedAt * .8) this.blockedAt = 0;
    if (probe && this.previousFps && fps < this.previousFps * 1.04) {
      this.blockedAt = this.previousFps;
      this.resize(this.previousScale);
    }
    this.previousFps = 0;
    if (busy) {
      this.fastWindows = 0;
      const shed = quality.viewDistance === "auto" && quality.rangeTier > 0;
      if (cpuBound && (!saturated || shed)) {
        this.state = "CPU";
        if (shed) quality.pressure++;
      } else if (this.blockedAt || (uncertain && this.uncertainWindows < 2)) {
        this.state = "Hold";
      } else if (this.adaptive && !this.resizeCooldown) {
        const before = this.scale;
        // Pixel cost is proportional to area. Take one measured step
        // rather than repeatedly reallocating the WebGL drawing buffer.
        const ratio = gpu > gpuBudget ? Math.sqrt(gpuBudget / gpu) : fps < 30 ? .81 : .89;
        if (this.lower(ratio, probe ? "Probe" : "GPU")) {
          this.previousFps = probe ? fps : 0;
          this.previousScale = before;
        } else {
          this.state = "Floor";
          if (shed) quality.pressure++;
        }
      }
      return;
    }
    this.state = capped ? "30 Hz" : this.scale < this.limit ? "Hold" : "Native";
    const headroom = (fps > 55 && gpu < 11.4 && cpu < 13)
      || (capped && fps >= 29.5 && gpu < 17 && cpu < 16 && sim < 12);
    this.fastWindows = headroom && !slowQuery ? this.fastWindows + 1 : 0;
    // Brief braking before a junction should not reallocate the canvas.
    if (this.fastWindows < (quality.pressure ? 3 : this.restingWindows >= 3 ? 4 : 23)) return;
    this.blockedAt = 0;
    if (quality.pressure > 0) quality.pressure--;
    else if (this.adaptive && this.scale < this.limit) {
      const next = this.scale * 1.13;
      this.resize(next >= this.limit * .98 ? this.limit : next);
      this.state = "Recover";
    }
    this.fastWindows = 0;
  }

  private lower(ratio: number, reason: string) {
    const density = this.scale * Math.max(.71, Math.min(.92, ratio));
    const next = density <= this.floor * 1.02 ? this.floor : density;
    if (next >= this.scale - .01) return false;
    this.resize(next);
    this.state = reason;
    return true;
  }

  private resize(next: number) {
    if (Math.abs(next - this.scale) < .002) return;
    this.scale = next;
    this.resizeCooldown = 3;
    this.engine.setHardwareScalingLevel(1 / next);
  }
}
