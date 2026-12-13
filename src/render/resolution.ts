import type { Engine } from "../babylon";

/** Keep the DOM instruments at native resolution. Adjust only the 3D drawing
 * buffer, after sustained load, never on a single slow frame or a tab switch. */
export class DrivingResolution {
  private readonly native = Math.min(window.devicePixelRatio, 2);
  private readonly floor = Math.min(this.native, 0.78);
  private scale = this.native;
  private frames = 0;
  private seconds = 0;
  private fastWindows = 0;

  constructor(private readonly engine: Engine) {}

  reset(): void {
    this.frames = this.seconds = this.fastWindows = 0;
    this.resize(this.native);
  }

  sample(dt: number): void {
    if (dt <= 0 || dt > 0.75 || document.hidden) return;
    this.frames++;
    this.seconds += dt;
    if (this.seconds < 1.6 || this.frames < 24) return;
    const fps = this.frames / this.seconds;
    this.seconds = this.frames = 0;
    this.fastWindows = fps > 54 ? this.fastWindows + 1 : 0;
    if (fps < 29) {
      this.resize(Math.max(this.floor, this.scale * 0.81));
    } else if (this.fastWindows >= 3) {
      this.resize(Math.min(this.native, this.scale * 1.12));
      this.fastWindows = 0;
    }
  }

  private resize(next: number): void {
    if (next === this.scale) return;
    this.scale = next;
    this.engine.setHardwareScalingLevel(1 / this.scale);
  }
}
