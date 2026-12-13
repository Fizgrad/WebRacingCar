import type { Vec2 } from "../track/spline";

/**
 * Car-centred top-down minimap.
 *
 * - The view is always centred on the car.
 * - The visible world radius scales with car speed: slow → zoomed in
 *   (close detail), fast → zoomed out (more anticipation).
 * - Only centerline points whose world position falls inside the current
 *   viewport (with a small margin) are drawn each frame, so even very long
 *   tracks (endless mode) cost almost nothing per draw.
 */
export class Minimap {
  private canvas: HTMLCanvasElement;
  private gctx: CanvasRenderingContext2D;
  private size = 180; // CSS px
  private centerline: ReadonlyArray<Vec2> = [];
  private closed = false;

  /** Smoothed visible-radius (m) so the zoom doesn't jitter with speed. */
  private smoothedRadius = 80;

  // Tunables — view radius (in world meters) at the two endpoints of the
  // speed range. Values in between are interpolated linearly and then low-
  // pass filtered to avoid pumping.
  private static readonly RADIUS_AT_REST = 60;       // m visible at 0 km/h
  private static readonly RADIUS_AT_TOPSPEED = 280;  // m visible at ~300 km/h
  private static readonly TOP_SPEED_MS = 83;         // ≈ 300 km/h
  private static readonly RADIUS_LERP = 4;           // exponential smoothing rate

  constructor(container: HTMLElement) {
    const dpr = window.devicePixelRatio || 1;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "minimap";
    this.canvas.width = this.size * dpr;
    this.canvas.height = this.size * dpr;
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute("aria-label", "赛道小地图，车头朝上");
    this.canvas.style.display = "none";
    container.appendChild(this.canvas);

    const c = this.canvas.getContext("2d");
    if (!c) throw new Error("Failed to acquire 2D context for minimap");
    c.scale(dpr, dpr);
    this.gctx = c;
  }

  setCenterline(points: ReadonlyArray<Vec2>, closed = false): void {
    this.centerline = points;
    this.closed = closed;
  }

  show(): void { this.canvas.style.display = "block"; }
  hide(): void { this.canvas.style.display = "none"; }

  /**
   * Draw the minimap.
   * `speedMs` is the car's speed in m/s (used to set zoom).
   * `dt` is the frame delta in seconds (for smoothing the zoom).
   */
  draw(carX: number, carZ: number, yaw: number, speedMs: number, dt: number): void {
    const ctx = this.gctx;
    const s = this.size;

    // Target visible radius based on speed.
    const tNorm = Math.min(1, Math.max(0, speedMs / Minimap.TOP_SPEED_MS));
    const targetRadius =
      Minimap.RADIUS_AT_REST + (Minimap.RADIUS_AT_TOPSPEED - Minimap.RADIUS_AT_REST) * tNorm;
    const lerp = 1 - Math.exp(-Minimap.RADIUS_LERP * Math.max(0.001, dt));
    this.smoothedRadius += (targetRadius - this.smoothedRadius) * lerp;
    const r = this.smoothedRadius;

    // Pixels per meter so that `r` meters fit in half the canvas.
    const ppm = (s / 2) / r;
    const cx = s / 2;
    const cy = s / 2;

    ctx.clearRect(0, 0, s, s);
    // Registration rings evoke an analogue direction finder.
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,235,244,0.21)";
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.31, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const a = i * Math.PI / 24;
      const x = Math.cos(a), y = Math.sin(a);
      const inner = s / 2 - (i % 6 ? 7 : 13);
      ctx.moveTo(cx + x * inner, cy + y * inner);
      ctx.lineTo(cx + x * (s / 2 - 3), cy + y * (s / 2 - 3));
    }
    ctx.stroke();

    // Track polyline — convert world deltas into car-local space first.
    // local +X = car right, local +Z = car forward. The minimap is heading-up:
    // forward is always screen up, right is always screen right.
    const sy = Math.sin(yaw);
    const cyaw = Math.cos(yaw);
    if (this.centerline.length >= 2) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#fff1dd";
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();

      const margin = r + 5;
      let pen = false;
      const pointCount = this.centerline.length + (this.closed ? 1 : 0);
      for (let i = 0; i < pointCount; i++) {
        const p = this.centerline[i % this.centerline.length];
        const dx = p.x - carX;
        const dz = p.z - carZ;
        const localX = worldDeltaToHeadingUpRight(dx, dz, sy, cyaw);
        const localZ = worldDeltaToHeadingUpForward(dx, dz, sy, cyaw);
        const inView = Math.abs(localX) < margin && Math.abs(localZ) < margin;
        if (inView) {
          const px = cx + localX * ppm;
          const py = cy - localZ * ppm;
          if (!pen) {
            ctx.moveTo(px, py);
            pen = true;
          } else {
            ctx.lineTo(px, py);
          }
        } else if (pen) {
          pen = false;
        }
      }
      ctx.stroke();

      drawDotIfVisible(ctx, this.centerline[0], carX, carZ, yaw, r, cx, cy, ppm, "#69a98b");
      if (!this.closed) {
        drawDotIfVisible(
          ctx, this.centerline[this.centerline.length - 1],
          carX, carZ, yaw, r, cx, cy, ppm, "#e06f99",
        );
      }
    }

    // Car marker — heading-up minimap, so the car always points upward.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = "#ffabc8";
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(9, 9);
    ctx.lineTo(0, 5);
    ctx.lineTo(-9, 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#352c4b";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#fff5f3";
    ctx.font = "13px monospace";
    ctx.fillText(`${(r * 2).toFixed(0)}m`, 29, s - 42);
  }

  dispose(): void {
    this.canvas.remove();
  }
}

function drawDotIfVisible(
  ctx: CanvasRenderingContext2D,
  p: { x: number; z: number },
  carX: number,
  carZ: number,
  yaw: number,
  radius: number,
  cx: number,
  cy: number,
  ppm: number,
  color: string,
): void {
  const dx = p.x - carX;
  const dz = p.z - carZ;
  const sy = Math.sin(yaw);
  const cyaw = Math.cos(yaw);
  const localX = worldDeltaToHeadingUpRight(dx, dz, sy, cyaw);
  const localZ = worldDeltaToHeadingUpForward(dx, dz, sy, cyaw);
  if (Math.abs(localX) >= radius || Math.abs(localZ) >= radius) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx + localX * ppm, cy - localZ * ppm, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Rotate a world-space delta into the car's heading-up minimap space.
 * +X is always screen-right and +Z is always screen-up.
 */
export function worldDeltaToHeadingUpRight(
  dx: number,
  dz: number,
  sinYaw: number,
  cosYaw: number,
): number {
  // Right-handed world with +Z vehicle-forward: the driver's right basis is
  // (-cos(yaw), 0, sin(yaw)), not +X at yaw zero.
  return -dx * cosYaw + dz * sinYaw;
}

export function worldDeltaToHeadingUpForward(
  dx: number,
  dz: number,
  sinYaw: number,
  cosYaw: number,
): number {
  return dx * sinYaw + dz * cosYaw;
}
