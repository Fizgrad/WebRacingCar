import "@babylonjs/core/Engines/Extensions/engine.query";
import type { Engine, Scene } from "../babylon";
import type { DrivingResolution } from "../render/resolution";
import { visibilityStats } from "../render/visibility";
import type { PhysicsWorld } from "../physics/world";

interface StreamStats {
  readonly loaded: number;
  readonly pending: number;
}

/** Frame intervals in milliseconds. Only sort when the visible readout refreshes. */
export class FrameHistory {
  private readonly frames = new Float32Array(240);
  private cursor = 0;
  count = 0;

  reset() {
    this.cursor = this.count = 0;
  }

  add(ms: number) {
    if (ms <= 0 || !Number.isFinite(ms)) return;
    this.frames[this.cursor] = ms;
    this.cursor = (this.cursor + 1) % this.frames.length;
    this.count = Math.min(this.count + 1, this.frames.length);
  }

  stats() {
    const times = this.frames.slice(0, this.count).sort();
    const slow = Math.ceil(this.count / 100);
    let sum = 0, tail = 0, long = 0;
    for (let i = 0; i < times.length; i++) {
      sum += times[i];
      if (i >= times.length - slow) tail += times[i];
      if (times[i] > 1000 / 30) long++;
    }
    return {
      fps: sum ? 1000 * this.count / sum : 0,
      low: tail ? 1000 * slow / tail : 0,
      ms: sum / Math.max(1, this.count), long,
    };
  }

  graph(ctx: CanvasRenderingContext2D) {
    const { width, height } = ctx.canvas;
    ctx.clearRect(0, 0, width, height);
    const n = Math.min(width / 2, this.count);
    for (let i = 0; i < n; i++) {
      const ms = this.frames[(this.frames.length + this.cursor - n + i) % this.frames.length];
      ctx.fillStyle = ms < 18 ? "#88e3cc" : ms < 34 ? "#ffce88" : "#ff8ca9";
      ctx.fillRect(width - (n - i) * 2, height, 2, -Math.min(height, ms * height / 55));
    }
  }
}

/** WebGL timer results arrive asynchronously. Missing or disjoint queries
 * are never substituted with CPU submission time. */
export class DriveMonitor {
  private readonly panel = document.getElementById("performance")!;
  private readonly text = this.panel.querySelector("pre")!;
  private readonly plot = this.panel.querySelector("canvas")!.getContext("2d")!;
  private readonly history = new FrameHistory();
  private readonly timer: boolean;
  private query: ReturnType<Engine["startTimeQuery"]> = null;
  private nextQuery = 0;
  private nextReadout = 0;
  private draws = 0;
  private start = 0;
  private submit = 0;
  private frames = 0;
  private physicsSum = 0;
  private streamSum = 0;
  private streamMax = 0;
  private renderSum = 0;
  private cpuSum = 0;
  private lastGpu = 0;
  private queryRevision = 0;
  revision = 0;
  get gpuStamp() { return this.lastGpu; }
  cpu = 0;
  gpu = 0;
  gpuPending = 0;
  speedKmh = 0;
  physics = 0;
  streaming = 0;

  constructor(private readonly engine: Engine, private readonly scene: Scene,
    private readonly phys: PhysicsWorld, private readonly stream: StreamStats,
    private readonly resolution: DrivingResolution) {
    this.timer = !!engine.getCaps().timerQuery;
  }

  get visible() { return !this.panel.hidden; }

  toggle() {
    this.panel.hidden = !this.panel.hidden;
    this.reset();
  }

  private clearAverages() {
    this.cpuSum = this.physicsSum = this.streamSum = this.streamMax = this.renderSum = this.frames = 0;
  }

  reset() {
    this.revision++;
    this.gpu = this.lastGpu = 0;
    this.history.reset();
    this.clearAverages();
    this.gpuPending = 0;
    this.nextReadout = 0;
  }

  begin(now: number, elapsed: number) {
    this.start = now;
    if (this.visible && !document.hidden && this.nextReadout) this.history.add(elapsed * 1000);
    if (now - this.lastGpu > 1500) this.gpu = 0;
  }

  beforeRender() {
    if (this.timer && !this.query && this.start >= this.nextQuery) {
      this.query = this.engine.startTimeQuery();
      this.queryRevision = this.revision;
      this.nextQuery = this.start + (this.visible ? 75 : 180);
    }
    this.draws = this.engine._drawCalls.current;
    this.submit = performance.now();
  }

  end(speed: number) {
    this.speedKmh = speed;
    const now = performance.now();
    this.cpu = now - this.start;
    if (this.query) {
      const ns = this.engine.endTimeQuery(this.query);
      if (ns >= 0) {
        this.query = null;
        this.gpuPending = 0;
        if (this.queryRevision === this.revision) {
          this.lastGpu = now;
          this.gpu = ns / 1e6;
        }
      } else if (this.queryRevision === this.revision) this.gpuPending++;
    }
    if (!this.visible) return;
    this.frames++;
    this.physicsSum += this.physics;
    this.streamSum += this.streaming;
    this.streamMax = Math.max(this.streamMax, this.streaming);
    this.renderSum += now - this.submit;
    this.cpuSum += this.cpu;
    if (now < this.nextReadout) return;
    this.nextReadout = now + 300;
    const { fps, low, ms, long } = this.history.stats();
    const avg = (sum: number) => (sum / this.frames).toFixed(1);
    const row = (name: string, n: string | number) => name.padEnd(13) + String(n).padStart(11);
    const counts = visibilityStats(this.scene);
    this.text.textContent = [
      row("FPS / 1% LOW", fps.toFixed(0) + " / " + (this.history.count >= 100 ? low.toFixed(0) : "–")),
      row("Frame", ms.toFixed(1) + " ms"),
      row("Over 33.3 ms", long + " / " + this.history.count),
      row("CPU", avg(this.cpuSum) + " ms"),
      row("Physics", avg(this.physicsSum) + " ms"),
      row("Stream / max", avg(this.streamSum) + "/" + this.streamMax.toFixed(1) + " ms"),
      row("Submit", avg(this.renderSum) + " ms"),
      row("GPU", this.gpu ? this.gpu.toFixed(1) + " ms" : "–"),
      "",
      row("Draw calls", this.engine._drawCalls.current - this.draws),
      row("Triangles", Math.round(this.scene.getActiveIndices() / 300) / 10 + " k"),
      row("Active mesh", this.scene.getActiveMeshes().length),
      row("Off / hidden", counts.offscreen + " / " + counts.occluded),
      row("Resolution", this.engine.getRenderWidth() + "×" + this.engine.getRenderHeight()),
      row("Scale", Math.round(this.resolution.ratio * 100) + "% " + this.resolution.reason),
      row("Detail", ["Low", "Medium", "High"][this.resolution.quality.tier]),
      row("Tiles / wait", this.stream.loaded + " / " + this.stream.pending),
      row("Colliders", this.phys.world.colliders.len()),
      row("Speed", Math.round(speed) + " km/h"),
    ].join("\n");
    this.history.graph(this.plot);
    this.clearAverages();
  }
}
