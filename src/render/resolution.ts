import type { Engine } from "../babylon";
import type { Quality, RenderQuality } from "./quality";

interface FrameLoad {
  cpu: number;
  gpu: number;
  gpuPending?: number;
  physics: number;
  streaming: number;
  speedKmh?: number;
}

/** Sample sustained load, excluding pauses and isolated map jumps. WebGL
 * timers are optional. With no GPU timer, try a single resolution step
 * and stop trading sharpness for a refresh cap that doesn't move. */
export class DrivingResolution {
  private scale = 1;
  private frames = 0;
  private nearThirty = 0;
  private moving = false;
  private restingWindows = 0;
  private seconds = 0;
  private fastWindows = 0;
  private cpu = 0;
  private gpu = 0;
  private samples = 0;
  private simulation = 0;
  private previousFps = 0;
  private previousScale = 1;
  private limit = 1;
  private blocked = false;
  private uncertainWindows = 0;
  private resizeCooldown = 0;
  private slowQuery = false;

  constructor(private readonly engine: Engine, readonly quality: RenderQuality,
    private readonly dpr = () => window.devicePixelRatio || 1) {
    this.scale = 1 / engine.getHardwareScalingLevel();
    this.reset();
  }

  get native() { return Math.min(this.dpr(), this.quality.pixels); }
  get density() { return this.scale; }

  select(preset: Quality) {
    if (this.quality.preset === preset) return;
    this.quality.preset = preset;
    this.reset();
  }

  reset() {
    this.clearWindow();
    this.quality.pressure = this.previousFps = this.fastWindows = this.restingWindows = 0;
    this.blocked = false;
    this.limit = this.native;
    this.resize(this.limit);
    this.resizeCooldown = this.uncertainWindows = 0;
  }

  viewportChanged() {
    if (this.limit !== this.native) this.reset();
  }

  private clearWindow() {
    this.moving = false;
    this.slowQuery = false;
    this.nearThirty = this.frames = this.seconds = this.cpu = this.gpu = this.samples = this.simulation = 0;
  }

  sample(dt: number, load: FrameLoad) {
    if (dt <= 0 || dt > .18) return;
    const quality = this.quality;
    const premium = quality.preset === "quality";
    const pending = load.gpuPending ?? 0;
    this.resizeCooldown = Math.max(0, this.resizeCooldown - dt);
    // A late timer result alone can be a driver quirk. Only act when
    // the last valid timing was also expensive at a fast frame cadence.
    // React once per query, before a long command queue stalls the page.
    if (pending >= 6 && load.gpu > 0) this.slowQuery = true;
    if (pending === 8 && dt < .023 && !premium && !this.resizeCooldown && load.gpu > 11.5) {
      const floor = quality.preset === "performance" ? .68 : .76;
      const ratio = Math.max(.77, Math.min(.88, Math.sqrt(10.5 / load.gpu)));
      const next = Math.max(floor, this.scale * ratio);
      if (next < this.scale - .035) {
        this.resize(next);
        this.clearWindow();
        this.previousFps = this.fastWindows = this.uncertainWindows = 0;
        return;
      }
    }
    this.frames++;
    if (dt >= .029 && dt <= .0365) this.nearThirty++;
    if ((load.speedKmh ?? 0) > 3) this.moving = true;
    this.seconds += dt;
    this.cpu += Math.min(load.cpu, 55);
    this.simulation += Math.min(load.physics + load.streaming, 40);
    if (load.gpu > 0) {
      this.gpu += Math.min(load.gpu, 80);
      this.samples++;
    }
    if (this.seconds < 1.5 || this.frames < 18) return;
    const fps = this.frames / this.seconds;
    const cpu = this.cpu / this.frames, sim = this.simulation / this.frames;
    const gpu = this.samples ? this.gpu / this.samples : 0;
    // A single slow shader compilation can skew a whole 30 Hz window.
    const mostlyThirty = this.nearThirty >= this.frames * .68;
    const slowQuery = this.slowQuery;
    this.restingWindows = this.moving ? 0 : this.restingWindows + 1;
    this.clearWindow();

    const floor = Math.min(this.native, premium ? .9 : quality.preset === "performance" ? .68 : .76);
    // Several mobile browsers deliver one callback every 33 ms. At that
    // cadence physics advances twice per frame, even on empty roads.
    const capped = (fps > 28.8 || (mostlyThirty && fps > 25))
      && fps < 31 && cpu < 23 && sim < 17 && gpu < 24;
    const cpuBound = sim > 7 || (cpu > 14 && (gpu ? cpu > gpu * 1.25 : cpu > 19));
    // A saturated GPU can queue seconds of work while the CPU still
    // submits 60 frames per second. Leave headroom for compositing.
    const saturated = gpu > (premium ? 29 : 15.25) && fps < 65;
    // Replacing the WebGL drawing buffer can itself cost several frames.
    // Keep full detail through a 46–50 fps stretch with headroom on both
    // processors. Below that, test for a compositor bottleneck after two
    // slow windows. Heavy GPU and simulation loads still react immediately.
    const spareGpu = gpu > 0 && gpu < (premium ? 19 : 11);
    const targetFps = premium ? 30 : spareGpu && !cpuBound ? 45.5 : 50;
    const busy = !capped && (saturated || fps < targetFps);
    const uncertain = busy && spareGpu && !cpuBound && fps >= (premium ? 26 : 30);
    this.uncertainWindows = uncertain ? this.uncertainWindows + 1 : 0;
    const probe = !gpu || spareGpu;
    if (!probe) this.blocked = false;
    if (probe && this.previousFps && fps < this.previousFps * 1.04) {
      this.blocked = true;
      this.resize(this.previousScale);
    }
    this.previousFps = 0;
    if (busy) {
      this.fastWindows = 0;
      if (uncertain && this.uncertainWindows < 2) return;
      if ((cpuBound && (!saturated || quality.tier > 0)) || this.blocked || this.scale <= floor + .01) {
        if (quality.tier > 0) quality.pressure++;
      } else {
        this.previousFps = probe ? fps : 0;
        this.previousScale = this.scale;
        // Resizing reallocates the WebGL drawing buffer. Aim for the
        // necessary pixel count in one cut instead of several small ones.
        const target = premium ? 25 : 12.35;
        const ratio = gpu > target ? Math.min(.92, Math.max(.77, Math.sqrt(target/gpu)))
          : fps < 30 ? .81 : .89;
        this.resize(Math.max(floor, this.scale * ratio));
      }
      return;
    }
    const headroom = (fps > (premium ? 43 : 55) && gpu < (premium ? 19 : 11.4) && cpu < 13)
      || (capped && fps >= 29.5 && gpu < 17 && cpu < 16 && sim < 12);
    this.fastWindows = headroom && !slowQuery ? this.fastWindows + 1 : 0;
    // A brief view of the sky between two dense blocks is a poor
    // opportunity to raise resolution. Require sustained spare capacity
    // in motion, while still recovering quickly at a stop.
    // Brief braking before a junction should not reallocate the canvas.
    if (this.fastWindows < (quality.pressure ? 3 : this.restingWindows >= 3 ? 4 : 23)) return;
    this.blocked = false;
    if (quality.pressure > 0) quality.pressure--;
    else {
      // Avoid allocating another framebuffer for a last few pixels.
      const next = this.scale * 1.13;
      this.resize(next >= this.native * .98 ? this.native : next);
    }
    this.fastWindows = 0;
  }

  private resize(next: number) {
    if (Math.abs(next - this.scale) < .002) return;
    this.scale = next;
    this.resizeCooldown = 3;
    this.engine.setHardwareScalingLevel(1 / next);
  }
}
