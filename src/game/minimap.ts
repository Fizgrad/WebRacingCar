import type { TrialRun } from "./race";
import { CompassCourse, CoursePath } from "./trialMap";
import type { Fengjie } from "../world/fengjie/land";
import type { MapData, Road } from "../world/fengjie/network";

export interface MapPose { x: number; y: number; z: number; yaw: number }

export function streetName(road?: Road): string {
  if (!road) return "奉节县";
  return road.name || (road.zone === "hill" ? "盘山公路" : "城区支路");
}

// Trace 100 m contours directly from the same survey as the terrain. The
// full chart uses them as context for the switchbacks and river valleys.
function contours({ heights, west, north, step }: MapData["relief"]) {
  const path = new Path2D();
  for (let j = 1; j < heights.length; ++j) {
    for (let i = 1; i < heights[j].length; ++i) {
      const x = west + (i - 1) * step, z = north + (j - 1) * step;
      const values = [heights[j - 1][i - 1], heights[j - 1][i], heights[j][i], heights[j][i - 1]];
      const top = Math.max(...values);
      for (let y = Math.ceil(Math.min(...values) / 100) * 100; y < top; y += 100) {
        let first = true;
        for (let k = 0; k < 4; ++k) {
          const a = values[k], b = values[(k + 1) % 4];
          if ((a <= y) === (b <= y)) continue;
          const t = (y - a) / (b - a);
          const u = x + step * [t, 1, 1 - t, 0][k], v = z + step * [0, t, 1, 1 - t][k];
          if (first) path.moveTo(u, v);
          else path.lineTo(u, v);
          first = !first;
        }
      }
    }
  }
  return path;
}

/** Clip the two river polygons once when the compass moves out of its
 * cached area. Closing along the edge of the padded square keeps the
 * water fill correct even when the entire compass is over the river. */
export function clipBanks(banks: number[][], x: number, z: number, extent: number) {
  const result: number[][] = [];
  for (const ring of banks) {
    let points = ring;
    for (const axis of [0, 1]) for (const side of [-1, 1]) {
      if (!points.length) break;
      const limit = (axis ? z : x) + side * extent;
      const clipped: number[] = [];
      let j = points.length - 2;
      for (let i = 0; i < points.length; i += 2) {
        const a = side * (points[j + axis] - limit), b = side * (points[i + axis] - limit);
        if ((a > 0) !== (b > 0)) {
          const t = a / (a - b);
          clipped.push(points[j] + t * (points[i] - points[j]),
            points[j+1] + t * (points[i+1] - points[j+1]));
        }
        if (b <= 0) clipped.push(points[i], points[i+1]);
        j = i;
      }
      points = clipped;
    }
    if (points.length >= 6) result.push(points);
  }
  return result;
}

function waterPath(banks: number[][]) {
  const water = new Path2D();
  for (const points of banks) {
    water.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) water.lineTo(points[i], points[i+1]);
    water.closePath();
  }
  return water;
}

/** Cached world-space paths shared by the heading-up compass and the
 * north-up county plan. Every edge starts with a move, including dead ends. */
export class Cartography {
  private trial?: { run: TrialRun; line: CoursePath; compass: CompassCourse };

  setTrial(run?: TrialRun) {
    this.trial = run ? { run, line: new CoursePath(run.course), compass: new CompassCourse(run.course) } : undefined;
    this.focusX = Infinity;
  }

  trackProgress(s: number) {
    if (this.trial) this.trial.compass.progress = s;
  }

  get activeTrial() { return this.trial?.run; }

  private readonly water: Path2D;
  private localWater: Path2D;
  private readonly layers = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  private readonly hills: Path2D;
  private readonly directions = new Path2D();
  private readonly segments: { x: number; z: number; radius: number; path: Path2D; layer: number }[] = [];
  private close = this.layers;
  private focusX = Infinity;
  private focusZ = Infinity;
  private extent = 0;

  constructor(readonly map: Fengjie, relief: MapData["relief"]) {
    this.hills = contours(relief);
    this.localWater = this.water = waterPath(map.banks);
    for (const road of map.roads) {
      const { points, zone, half, oneWay } = road;
      if (oneWay) {
        const { x, z, yaw } = road.at(road.length / 2);
        const dx = oneWay * Math.sin(yaw), dz = oneWay * Math.cos(yaw);
        this.directions.moveTo(x-3*dx-2.35*dz,z-3*dz+2.35*dx);
        this.directions.lineTo(x+2*dx,z+2*dz);
        this.directions.lineTo(x-3*dx+2.35*dz,z-3*dz-2.35*dx);
      }
      const layer = zone === "bridge" ? 3 : zone === "hill" ? 0 : half >= 5.5 ? 2 : 1;
      const path = this.layers[layer];
      path.moveTo(points[0].x, points[0].z);
      let start = points[0], piece = new Path2D();
      piece.moveTo(start.x, start.z);
      for (let i = 1; i < points.length; ++i) {
        const { x, z, s } = points[i];
        path.lineTo(x, z);
        piece.lineTo(x, z);
        if (s - start.s < 190 && i < points.length - 1) continue;
        this.segments.push({ x: start.x, z: start.z, radius: s - start.s, path: piece, layer });
        start = points[i];
        piece = new Path2D();
        piece.moveTo(x, z);
      }
    }
  }

  /** Spin just the surrounding streets. The chart and map picker always
   * retain the original continuous paths, including the two bridge levels. */
  focus(x: number, z: number, radius: number) {
    if (Math.hypot(x - this.focusX, z - this.focusZ) + radius < this.extent) return;
    this.focusX = x;
    this.focusZ = z;
    this.extent = radius + 230;
    this.trial?.compass.focus(x,z,this.extent);
    this.localWater = waterPath(clipBanks(this.map.banks, x, z, this.extent + 35));
    this.close = this.layers.map(() => new Path2D());
    for (const part of this.segments) {
      if ((part.x-x)**2 + (part.z-z)**2 > (this.extent + part.radius + 35)**2) continue;
      this.close[part.layer].addPath(part.path);
    }
  }

  paint(ctx: CanvasRenderingContext2D, scale: number, local: boolean, preview = false, rotation = 0) {
    const layers = local ? this.close : this.layers;
    const racing = local && !!this.trial;
    if (!local) {
      ctx.strokeStyle = "#9ab6aa23";
      ctx.lineWidth = .8 / scale;
      ctx.stroke(this.hills);
    }
    const water = local ? this.localWater : this.water;
    ctx.fillStyle = racing ? "#274967" : "#35758c";
    ctx.fill(water, "evenodd");
    ctx.strokeStyle = racing ? "#48718e" : "#67a6b6";
    ctx.lineWidth = .9 / scale;
    ctx.stroke(water);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const colors = racing ? ["#646578","#666377","#878095","#998591"] : ["#bdcfa6", "#d0c7c6", "#ffebce", "#ffb161"];
    const widths = local ? [2.8, 2.8, 4.5, 5.5] : [1.5, 1.4, 2.6, 3.8];
    for (let i = 0; i < this.layers.length; ++i) {
      const width = Math.max(widths[i] / scale, [8, 8, 13, 16][i]);
      ctx.lineWidth = width + 1.8 / scale;
      ctx.strokeStyle = "#211d30";
      ctx.stroke(layers[i]);
      ctx.lineWidth = width;
      ctx.strokeStyle = colors[i];
      ctx.stroke(layers[i]);
    }
    // Keep the no-entry bar horizontal on the rotating compass.
    const stop = this.map.toll?.points.at(-1);
    if (stop && !preview && (!local || Math.hypot(stop.x-this.focusX,stop.z-this.focusZ) < this.extent)) {
      const r = Math.max(6/scale,7.5);
      ctx.save();
      ctx.translate(stop.x,stop.z);
      ctx.rotate(-rotation);
      ctx.beginPath();
      ctx.arc(0,0,r,0,Math.PI*2);
      ctx.fillStyle = "#cf4356";
      ctx.fill();
      ctx.lineWidth = 1.2/scale;
      ctx.strokeStyle = "#fff4e8";
      ctx.stroke();
      ctx.fillStyle = "#fff4e8";
      ctx.fillRect(-r*.7,-r*.17,r*1.4,r*.34);
      ctx.restore();
    }
    // Keep direction marks off the route highlight and distant overview.
    if (scale >= .66 && !racing) {
      ctx.strokeStyle = "#5c5066";
      ctx.lineWidth = 1.65;
      ctx.stroke(this.directions);
    }
    for (const { x, z, radius } of this.map.islands) {
      if (radius * scale < 1.1) continue;
      ctx.beginPath();
      ctx.arc(x, z, radius + 5.95, 0, Math.PI * 2);
      ctx.strokeStyle = colors[2];
      ctx.lineWidth = 10.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, z, radius - .8, 0, Math.PI * 2);
      ctx.fillStyle = "#689c7d";
      ctx.fill();
      ctx.lineWidth = Math.min(3, 1.2 / scale);
      ctx.stroke();
      // In the enlarged map the arrowheads follow the same circulation
      // as the painted ring. Keep the small, rotating HUD uncluttered.
      if (!local && (radius+6)*scale >= 13) {
        ctx.save();
        ctx.translate(x,z);
        ctx.rotate(Math.PI/4);
        ctx.fillStyle = "#906349";
        for (let i = 0; i < 4; ++i) {
          ctx.beginPath();
          ctx.moveTo(radius+6,-3.3);
          ctx.lineTo(radius+8.9,2.4);
          ctx.lineTo(radius+6,1.1);
          ctx.lineTo(radius+3.1,2.4);
          ctx.fill();
          ctx.rotate(Math.PI/2);
        }
        ctx.restore();
      }
    }
    if (!preview && this.trial) {
      const { run, compass, line } = this.trial;
      if (local) compass.paint(ctx, scale, run.target);
      else line.paint(ctx, scale, run.target);
    }
    if (local && !racing) {
      ctx.fillStyle = "#efa7c4";
      for (const place of this.map.places) {
        ctx.beginPath();
        ctx.arc(place.x, place.z, 3 / scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function carMarker(ctx: CanvasRenderingContext2D, x: number, y: number, rotation: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = "#ff99bb";
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 9);
  ctx.lineTo(0, 5);
  ctx.lineTo(-9, 9);
  ctx.closePath();
  ctx.strokeStyle = "#291d32";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

export class Minimap {
  private readonly size = 200;
  private readonly canvas = document.querySelector<HTMLCanvasElement>("#compass")!;
  private readonly ctx = this.canvas.getContext("2d")!;
  private readonly label = document.getElementById("streetName")!;
  private radius = 540;
  private target = 540;
  private lastRun?: TrialRun;
  private queryDue = 0;
  private drawDue = 0;
  private last = { x: Infinity, z: Infinity, yaw: Infinity, radius: Infinity };

  constructor(private readonly chart: Cartography) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.canvas.height = this.size * dpr;
    this.ctx.scale(dpr, dpr);
  }

  draw({ x, y, z, yaw }: MapPose, speed: number, dt: number) {
    const jumped = this.chart.activeTrial !== this.lastRun || (x-this.last.x)**2 + (z-this.last.z)**2 > 25**2;
    this.lastRun = this.chart.activeTrial;
    this.queryDue -= dt;
    this.drawDue -= dt;
    if (this.queryDue <= 0 || jumped) {
      this.queryDue = 1/12 + Math.min(0, this.queryDue);
      const spot = this.chart.map.nearest(x, z, 80, y);
      const road = spot?.road;
      const label = streetName(road);
      if (this.label.textContent !== label) this.label.textContent = label;
      const warning = this.chart.map.warning(spot, yaw, speed);
      if (this.label.dataset.next !== warning) this.label.dataset.next = warning;
      this.target = this.lastRun ? 185 + Math.min(112, speed*2.7) : (road?.zone === "bridge" && !road.crossing && !road.viaduct ? 550 : 192) + Math.min(275, speed * 4);
    }
    this.radius = jumped ? this.target : this.radius + (this.target - this.radius) * (1 - Math.exp(-3 * dt));
    if (this.drawDue > .001 && !jumped) return;
    this.drawDue = 1/25 + Math.min(0, this.drawDue);
    if (!jumped && Math.abs(this.last.x - x) + Math.abs(this.last.z - z) < .15 &&
        Math.abs(this.last.radius - this.radius) < .4 && Math.abs(this.last.yaw - yaw) < .002) return;
    this.last = { x, z, yaw, radius: this.radius };

    const ctx = this.ctx, c = this.size / 2, scale = c / this.radius;
    ctx.clearRect(0, 0, this.size, this.size);
    ctx.save();
    // Leave more room for the next gate and the road out of a bend.
    const driverY = this.lastRun ? c + 22 : c;
    ctx.translate(c, driverY);
    // Vehicle +Z is forward and -X is right at yaw zero in the RH scene.
    ctx.rotate(yaw + Math.PI);
    ctx.scale(scale, scale);
    ctx.translate(-x, -z);
    this.chart.focus(x, z, driverY/scale);
    this.chart.paint(ctx, scale, true, false, yaw + Math.PI);
    ctx.restore();
    ctx.strokeStyle = "#fff1eb60";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const angle = Math.PI * i / 24;
      const cos = Math.cos(angle), sin = Math.sin(angle), inner = c - (i % 6 ? 6 : 12);
      ctx.moveTo(c + cos * inner, c + sin * inner);
      ctx.lineTo(c + cos * (c - 2), c + sin * (c - 2));
    }
    ctx.stroke();
    // The north badge would cover a gate on a northbound straight.
    if (this.lastRun) {
      carMarker(ctx, c, driverY, 0);
      return;
    }
    const northX = c - 80 * Math.sin(yaw), northY = c + 80 * Math.cos(yaw);
    ctx.fillStyle = "#281f36";
    ctx.beginPath();
    ctx.arc(northX, northY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff2db";
    ctx.fillText("N", northX, northY + 5);
    carMarker(ctx, c, driverY, 0);
  }
}
