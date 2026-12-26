import type { Course, CoursePoint } from "./courses";

type Position = Pick<CoursePoint, "x" | "y" | "z">;

export function formatTime(ms: number | undefined) {
  if (ms === undefined) return "--:--.---";
  const mins = Math.floor(ms / 60000);
  const secs = String(Math.floor(ms / 1000) % 60).padStart(2, "0");
  return mins + ":" + secs + "." + String(Math.floor(ms) % 1000).padStart(3, "0");
}

function key(course: Course, car: string) {
  return "fengjie.trial.v" + (course.info.recordVersion ?? 1) + "." + course.info.id + "." + car;
}

type Records = Pick<Storage,"getItem"|"setItem">;
function browserStorage() {
  try { return typeof window === "undefined" ? undefined : window.localStorage; }
  catch { return; }
}

export function bestSplits(course: Course, car: string, storage: Records | undefined = browserStorage()): number[] | undefined {
  try {
    const record: unknown = JSON.parse(storage?.getItem(key(course, car)) ?? "null");
    if (Array.isArray(record) && record.length === course.gates.length &&
      record.every((v, i) => Number.isSafeInteger(v) && v > (record[i-1] ?? 0))) return record;
  } catch { /* Storage may be disabled or contain an interrupted write. */ }
}

function gateSide(point: Position, gate: CoursePoint) {
  return (point.x - gate.x) * Math.sin(gate.yaw) + (point.z - gate.z) * Math.cos(gate.yaw);
}

// Finite, one-way gate. Interpolate the crossing even if the entire
// timing line falls between physics ticks. Never count the floor below.
export function crossingFraction(a: Position, b: Position, gate: CoursePoint) {
  const before = gateSide(a, gate), after = gateSide(b, gate);
  if (before >= 0 || after < 0) return;
  const f = before / (before - after);
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = a.z + (b.z - a.z) * f;
  if (Math.abs(y - gate.y - .6) <= 2.5 && Math.hypot(x - gate.x, z - gate.z) <= gate.half + .8) return f;
}

/** One standing-start run. Feed only time integrated by Rapier. The
 * countdown, pause menus and hidden tabs never consume a timed tick. */
export class TrialRun {
  readonly best: number[] | undefined;
  readonly splits: number[] = [];
  countdown = 3;
  elapsed = 0;
  saved = false;
  private previous: Position;
  private segment = 0;

  constructor(readonly course: Course, readonly car: string, start: Position, private readonly storage: Records | undefined = browserStorage()) {
    this.previous = start;
    this.best = bestSplits(course, car, storage);
  }

  get complete() { return this.splits.length === this.course.gates.length; }
  get target() { return this.course.gates[this.splits.length]; }
  get record() { return this.complete && this.elapsed < (this.best?.at(-1) ?? Infinity); }

  advance(point: Position, seconds: number) {
    if (this.complete || seconds <= 0 || this.countdown > 0) return;
    const a = this.previous;
    // A relocation never earns a split even if it spans the timing line.
    const moved = (point.x-a.x)**2 + (point.y-a.y)**2 + (point.z-a.z)**2;
    const f = moved <= (130*seconds + .3)**2 ? crossingFraction(a,point,this.target) : undefined;
    this.previous = point;
    if (f !== undefined) {
      this.splits.push(Math.round(this.elapsed + 1000 * seconds * f));
      if (this.complete) {
        this.elapsed = this.splits.at(-1)!;
        if (this.record && this.storage) {
          try {
            this.storage.setItem(key(this.course, this.car), JSON.stringify(this.splits));
            this.saved = true;
          } catch { /* Keep the result visible even in private browsing. */ }
        }
        return;
      }
    }
    this.elapsed += 1000 * seconds;
  }

  /** Limit projection to the active leg, especially where the loop
   * returns to its start or two terraces run one above the other. */
  guide(p: Position, yaw: number) {
    const { points, gates } = this.course;
    const start = gates[this.splits.length - 1]?.s ?? 0;
    const end = this.target.s;
    while (points[this.segment + 1].s < start - 25) this.segment++;
    let distance = Infinity, s = start, heading = yaw;
    for (let i = this.segment; i < points.length - 1 && points[i].s < end + 25; ++i) {
      const a = points[i], b = points[i+1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((p.x-a.x)*dx + (p.z-a.z)*dz) / (dx*dx + dz*dz || 1)));
      const d = (p.x-a.x-dx*t)**2 + (p.z-a.z-dz*t)**2 + (p.y-.6-a.y-(b.y-a.y)*t)**2;
      if (d >= distance) continue;
      distance = d;
      s = a.s + t * (b.s - a.s);
      heading = Math.atan2(dx,dz);
    }
    const last = this.splits.length === gates.length - 1;
    const missed = (s > end + 1 || (last && s === end && distance > 9)) && gateSide(p,this.target) > 0;
    const warning = missed ? "漏过旗门 · 请折返" : distance > 14**2 ? "请返回路线" :
      Math.cos(yaw - heading) < -.46 ? "逆向 · 请掉头" : "";
    return { s: Math.min(end, s), warning, remaining: Math.max(0, Math.round(end - s)) };
  }
}
