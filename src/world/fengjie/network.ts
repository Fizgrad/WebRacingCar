import type { Vec2 } from "../../track/spline";

type Zone = "city" | "hill" | "bank" | "bridge" | "roundabout";

interface Place extends Vec2 {
  name: string;
  kind: "square" | "station" | "school" | "tower" | "gate" | "quay" | "place"
    | "countyHall" | "primary" | "experimental" | "hotel" | "yangyang";
}

/** Consecutive spans and total width in metres. Drop is the modelled
 * valley depth, independent of the surveyed plan dimensions. */
export interface Viaduct {
  spans: number[];
  width: number;
  drop: number;
}

export interface MapData {
  places: Place[];
  roads: { name: string; zone: Zone; width: number; points: number[]; apron?: number; arch?: number; crossing?: number;
    viaduct?: Viaduct; oneWay?: 1 | -1 }[];
  islands?: (Vec2 & { name: string; y: number; radius: number })[];
  banks: number[][];
  relief: { west: number; north: number; step: number; heights: number[][] };
}

export interface RoadPoint extends Vec2 {
  y: number;
  s: number;
}

export interface Projection extends RoadPoint {
  road: Road;
  distance: number;
  yaw: number;
}

/** One uninterrupted street between two junctions. X east and Z south keep
 * north up on the plan and the driver's right on the right in Babylon. */
export class Road {
  readonly points: RoadPoint[] = [];
  readonly length: number;
  readonly name: string;
  readonly zone: Zone;
  readonly half: number;
  /** Permitted travel with (+1) or against (-1) the point order. */
  readonly oneWay: 0 | 1 | -1;
  /** Straight approach at each end, outside the river bridge parapets. */
  readonly apron: number;
  /** Clear span of an arch carrying the road over a lower street. */
  readonly arch: number;
  /** Position of the lower road along the deck, in metres. Zero if absent. */
  readonly crossing: number;
  readonly viaduct?: Viaduct;

  constructor(data: MapData["roads"][number], readonly id: number) {
    const { points, name, zone, width } = data;
    this.zone = zone;
    this.name = name;
    this.half = width / 2;
    this.oneWay = data.oneWay ?? 0;
    this.apron = data.apron ?? 16;
    this.arch = data.arch ?? 0;
    this.viaduct = data.viaduct;
    let s = 0;
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i], z = points[i + 1], y = points[i + 2];
      if (i > 0) s += Math.hypot(x - points[i - 3], z - points[i - 2]);
      this.points.push({ x, z, y, s });
    }
    this.length = s;
    this.crossing = data.crossing ?? (this.arch ? s / 2 : 0);
  }

  at(metres: number): RoadPoint & { yaw: number } {
    const s = Math.max(0, Math.min(metres, this.length));
    let lo = 0, hi = this.points.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.points[mid].s < s) lo = mid;
      else hi = mid;
    }
    const a = this.points[lo], b = this.points[hi];
    const f = (s - a.s) / (b.s - a.s);
    return {
      x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f,
      y: a.y + (b.y - a.y) * f, s, yaw: Math.atan2(b.x - a.x, b.z - a.z),
    };
  }
}

interface Segment {
  road: Road;
  a: RoadPoint;
  dx: number;
  dz: number;
  dy: number;
  length: number;
  inverse: number;
}

const cell = (n: number) => Math.floor(n / 64);
const key = (x: number, z: number) => x + z * 1024;

/** Independent segments are indexed without ever connecting the end of
 * one street to the start of the next. All widths below are half-widths. */
export class Network {
  readonly roads: Road[];
  readonly bridge: Road;
  readonly toll?: Road;
  readonly overpasses: Road[];
  readonly viaducts: Road[];
  readonly islands: NonNullable<MapData["islands"]>;
  readonly places: (Place & { access: Projection })[];
  readonly deadEnds = new Set<RoadPoint>();
  private readonly cells = new Map<number, Segment[]>();
  private readonly nearRoad = new Set<number>();
  private readonly townCells = new Set<number>();
  private readonly all: Segment[] = [];

  constructor(data: MapData) {
    this.roads = data.roads.map((r, i) => new Road(r, i));
    this.bridge = this.roads.find(r => r.name === "夔门长江大桥")!;
    this.toll = this.roads.find(r => r.name === "奉节收费站");
    this.overpasses = this.roads.filter(r => r.crossing > 0);
    this.viaducts = this.roads.filter(r => r.viaduct);
    this.islands = data.islands ?? [];
    const ends = new Map<string, RoadPoint | null>();
    for (const road of this.roads) {
      for (const p of [road.points[0], road.points.at(-1)!]) {
        const id = p.x + "," + p.z;
        ends.set(id, ends.has(id) ? null : p);
      }
      for (let i = 1; i < road.points.length; ++i) {
        const a = road.points[i - 1], b = road.points[i];
        const length = b.s - a.s;
        const seg = {
          road, a, dx: b.x - a.x, dz: b.z - a.z, dy: b.y - a.y, length, inverse: 1 / (length * length),
        };
        this.all.push(seg);
        for (let x = cell(Math.min(a.x, b.x)); x <= cell(Math.max(a.x, b.x)); ++x) {
          for (let z = cell(Math.min(a.z, b.z)); z <= cell(Math.max(a.z, b.z)); ++z) {
            const k = key(x, z);
            let entries = this.cells.get(k);
            if (!entries) this.cells.set(k, entries = []);
            entries.push(seg);
          }
        }
      }
    }
    for (const point of ends.values()) if (point) this.deadEnds.add(point);
    for (const [k, streets] of this.cells) {
      for (let i = -2; i <= 2; ++i) {
        for (let j = -2; j <= 2; ++j) this.nearRoad.add(k + key(i, j));
      }
      if (streets.some(({ road }) => road.zone === "city" || road.zone === "bank")) {
        for (let i = -4; i <= 4; ++i) {
          for (let j = -4; j <= 4; ++j) this.townCells.add(k + key(i, j));
        }
      }
    }
    this.places = data.places.map(place => ({ ...place, access: this.nearest(place.x, place.z)! }));
  }

  /** Coarse urban extent only. Building footprints are generated on demand. */
  nearTown(x: number, z: number) {
    return this.townCells.has(key(cell(x), cell(z)));
  }

  /** Give fast cars more time to brake at the two T junctions and at
   * the outer ends of the network. Distances follow the road around bends. */
  warning(spot: Projection | undefined, yaw: number, speed: number): string {
    if (!spot) return "";
    const { road, s } = spot;
    const forward = Math.cos(yaw - spot.yaw) >= 0;
    if (road === this.toll && forward && spot.distance < 22) return "收费站关闭";
    if (spot.distance > road.half + 1) return "";
    const distance = forward ? road.length - s : s;
    if (distance > Math.max(80, speed * 1.6 + speed * speed / 16)) return "";
    const end = forward ? road.points.at(-1)! : road.points[0];
    if (road !== this.bridge && !this.deadEnds.has(end)) return "";
    const message = road === this.bridge ? "桥头转弯" : "道路尽头";
    return distance < 10 ? message : message + " " + Math.round(distance / 10) * 10 + " m";
  }

  /** A plan pick is horizontal. At driving height use the closest road in
   * 3D, while terrain queries deliberately look below a flyover. */
  nearest(x: number, z: number, radius = Infinity, level?: number | "land" | "deck",
    exclude?: Pick<Projection, "road" | "s">): Projection | undefined {
    if (radius <= 128 && !this.nearRoad.has(key(cell(x), cell(z)))) return;
    let best = Infinity, horizontal = radius * radius, fraction = 0, found: Segment | undefined;
    const scan = (segments: Segment[]) => {
      for (const seg of segments) {
        if (level === "land" && seg.road.crossing) continue;
        if (level === "deck" && !seg.road.crossing) continue;
        const rx = x - seg.a.x, rz = z - seg.a.z;
        const t = Math.max(0, Math.min(1, (rx * seg.dx + rz * seg.dz) * seg.inverse));
        // A tight switchback can have two different terraces on the same
        // road. Skip only the immediate run when finding its neighbour.
        if (exclude && seg.road === exclude.road
          && Math.abs(seg.a.s + t * seg.length - exclude.s) < 55) continue;
        const d2 = (rx - t * seg.dx) ** 2 + (rz - t * seg.dz) ** 2;
        if (d2 >= best || d2 >= radius * radius) continue;
        const score = typeof level === "number" ? d2 + (level - seg.a.y - t * seg.dy) ** 2 : d2;
        if (score < best) {
          best = score;
          horizontal = d2;
          fraction = t;
          found = seg;
        }
      }
    };
    if (radius === Infinity) scan(this.all);
    else {
      for (let i = cell(x - radius); i <= cell(x + radius); ++i) {
        for (let j = cell(z - radius); j <= cell(z + radius); ++j) {
          const entries = this.cells.get(key(i, j));
          if (entries) scan(entries);
        }
      }
    }
    if (!found) return;
    const { a, dx, dz, dy, length, road } = found;
    return {
      road, x: a.x + dx * fraction, z: a.z + dz * fraction, y: a.y + dy * fraction,
      s: a.s + length * fraction, yaw: Math.atan2(dx, dz), distance: Math.sqrt(horizontal),
    };
  }

  /** A plot close to a wide road and a lane must clear both, regardless
   * of which centreline happens to be nearer. */
  allows(x: number, z: number, radius: number, shoulder = 1.35): boolean {
    const gap = radius + shoulder;
    const reach = 10 + gap;
    for (let i = cell(x - reach); i <= cell(x + reach); ++i) {
      for (let j = cell(z - reach); j <= cell(z + reach); ++j) {
        const entries = this.cells.get(key(i, j));
        if (!entries) continue;
        for (const { a, dx, dz, inverse, road } of entries) {
          const rx = x - a.x, rz = z - a.z;
          const t = Math.max(0, Math.min(1, (rx * dx + rz * dz) * inverse));
          if ((rx - dx * t) ** 2 + (rz - dz * t) ** 2 < (gap + road.half) ** 2) return false;
        }
      }
    }
    return true;
  }
}
