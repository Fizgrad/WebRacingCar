import { field, fieldEdge, planted } from "./west";
import { grade } from "./grading";
import { tollSite } from "./toll";
import { Network, type MapData, type Projection } from "./network";

interface Edge {
  x: number;
  z: number;
  dx: number;
  dz: number;
  inverse: number;
}

export function ease(start: number, end: number, n: number): number {
  const u = Math.max(0, Math.min(1, (n - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

const band = (z: number) => Math.floor(z / 48);

/** The river outline comes from the reservoir, independently of the older
 * elevation survey. Heights in the game are relative to the water plane. */
export class Fengjie extends Network {
  private readonly edges = new Map<number, Edge[]>();
  private readonly sides = new Map<number, Int8Array>();
  private readonly relief: ReturnType<typeof grade>;
  private readonly cuts: {
    x: number; y: number; z: number; tx: number; tz: number;
    span: number; before: number; after: number; depth: number;
  }[];
  readonly banks: number[][];
  readonly square: Network["places"][number];
  readonly gate: Network["places"][number];
  private readonly fieldHeight: number;
  private readonly station?: ReturnType<typeof tollSite>;
  private readonly hall: { x: number; z: number; y: number; sin: number; cos: number };
  readonly sites: {
    kind: Network["places"][number]["kind"] | "field" | "museum" | "hospital" | "yidou" | "toll";
    x: number; z: number; yaw: number; radius: number;
  }[];

  constructor(data: MapData) {
    super(data);
    this.relief = grade(data.relief, this);
    this.fieldHeight = this.relief(field.x, field.z);
    this.cuts = this.overpasses.map(deck => {
      const { x, y, z, yaw } = deck.at(deck.crossing);
      const lower = this.nearest(x, z, 12, "land")!;
      return { x, y, z, tx: Math.sin(yaw), tz: Math.cos(yaw), span: deck.arch / 2,
        before: deck.crossing, after: deck.length - deck.crossing, depth: y - lower.y };
    });
    this.banks = data.banks;
    this.square = this.places.find(p => p.kind === "square")!;
    this.gate = this.places.find(p => p.kind === "gate")!;
    const hall = this.places.find(p => p.kind === "countyHall")!;
    this.hall = { x: hall.x, z: hall.z, y: hall.access.y + 5,
      sin: Math.sin(hall.access.yaw), cos: Math.cos(hall.access.yaw) };
    this.sites = [];
    for (const { kind, name, x, z, access } of this.places) {
      const yaw = Math.atan2(x - access.x, z - access.z);
      // Campus markers are centroids. Place their public entrances on
      // the approach side and reserve the full depth of each building.
      const facing = (distance: number, angle = 0) => ({
        x: access.x + distance * Math.sin(yaw), z: access.z + distance * Math.cos(yaw), yaw: yaw + angle,
      });
      if (kind === "countyHall") {
        this.sites.push({ kind, x, z, yaw, radius: 52 });
      } else if (kind === "primary" || kind === "experimental") {
        this.sites.push({ kind, ...facing(12), radius: 28 });
      } else if (kind === "hotel") {
        this.sites.push({ kind, ...facing(12.5), radius: 25 });
      } else if (kind === "yangyang") {
        // The curved entrance faces the north-east foot of the circular bridge.
        this.sites.push({ kind, x, z, yaw: 2.5, radius: 24 });
      } else if (name === "夔州博物馆") {
        this.sites.push({ kind: "museum", ...facing(26, -.6), radius: 40 });
      } else if (name === "奉节县人民医院") {
        this.sites.push({ kind: "hospital", ...facing(29, -.39), radius: 47 });
      } else if (name === "依斗门") {
        this.sites.push({ kind: "yidou", x, z, yaw: -.424, radius: 42 });
      } else if (kind === "station" || kind === "school") {
        this.sites.push({ kind, ...facing(21), radius: 19 });
      } else if (kind !== "place") {
        this.sites.push({ kind, x, z, yaw: kind === "square" ? .366 : yaw, radius: kind === "square" ? 63 : 14 });
      }
    }
    this.sites.push(field);
    if (this.toll) {
      this.station = tollSite(this.toll);
      this.sites.push(this.station);
    }
    for (const ring of data.banks) {
      for (let i = 2; i < ring.length; i += 2) {
        const x = ring[i - 2], z = ring[i - 1], dx = ring[i] - x, dz = ring[i + 1] - z;
        if (!dx && !dz) continue;
        const edge = { x, z, dx, dz, inverse: 1 / (dx * dx + dz * dz) };
        for (let j = band(Math.min(z, z + dz) - 48); j <= band(Math.max(z, z + dz) + 48); j++) {
          let edges = this.edges.get(j);
          if (!edges) this.edges.set(j, edges = []);
          edges.push(edge);
        }
      }
    }
    // Classify whole 48 m squares away from shore in one scan. Only
    // squares touched by a bank's 48 m margin need exact segment tests.
    for (const [row, edges] of this.edges) {
      const side = new Int8Array(1024).fill(1);
      for (const { x, z, dx, dz } of edges) {
        const v = row * 48 + 24 - z;
        if ((v < 0) !== (v < dz)) {
          const start = 512 + band(x + v * dx / dz);
          for (let i = start; i < side.length; ++i) side[i] *= -1;
        }
      }
      for (const { x, dx } of edges) {
        side.fill(0, 511 + band(Math.min(x, x + dx)), 514 + band(Math.max(x, x + dx)));
      }
      this.sides.set(row, side);
    }
  }

  behindHall(x: number, z: number) {
    const h = this.hall;
    return (x-h.x)*h.cos - (z-h.z)*h.sin > 23;
  }

  reserved(x: number, z: number, radius: number) {
    if (this.station && this.station.edge(x,z) < radius+5) return true;
    if (planted(x, z, radius) || fieldEdge(x, z) < radius + 6) return true;
    if (this.islands.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.radius + 18 + radius) ** 2)) return true;
    for (const c of this.cuts) {
      const along = (x-c.x)*c.tx + (z-c.z)*c.tz;
      if (along > -c.before-radius && along < c.after+radius &&
          Math.abs((x-c.x)*c.tz - (z-c.z)*c.tx) < 17 + radius) return true;
    }
    // The car faces across the street at Laiwei Gate. Leave the opposite
    // verge clear for the chase camera, including its longer portrait boom.
    const entry = this.gate.access, plaza = this.square.access;
    if ((entry.x - x) ** 2 + (entry.z - z) ** 2 < (entry.road.half + 10 + radius) ** 2 ||
        (plaza.x-x)**2 + (plaza.z-z)**2 < (plaza.road.half + 12 + radius)**2) return true;
    return this.sites.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.radius + radius) ** 2);
  }

  /** A flat riverfront plaza aligned with the mapped footprint. The
   * approach and apron share the same surface as the drivable ground. */
  plaza(x: number, z: number): number {
    const u = x - this.square.x, v = z - this.square.z;
    if (Math.abs(u) > 105 || Math.abs(v) > 86) return 0;
    const d = Math.max(Math.abs(u * .934 - v * .358) - 68, Math.abs(u * .358 + v * .934) - 36);
    return 1 - ease(0, 19, d);
  }

  /** The forecourt runs from Laiwei Gate towards the white pagoda. */
  courtyard(x: number, z: number): number {
    const u = x - this.gate.x, v = z - this.gate.z;
    if (Math.abs(u) > 80 || v < -12 || v > 128) return 0;
    return 1 - ease(0, 12, Math.max(Math.abs(u + v * .23) - 21, -v, v - 116));
  }

  /** Signed distance in a 48 m strip around the banks. Negative is water. */
  shore(x: number, z: number): number {
    const side = this.sides.get(band(z))?.[512 + band(x)];
    if (side) return side * 48;
    const edges = this.edges.get(band(z));
    if (!edges) return 48;
    let water = false, d2 = 48 * 48;
    for (const edge of edges) {
      const u = x - edge.x, v = z - edge.z;
      if ((v < 0) !== (v < edge.dz) && u < edge.dx * v / edge.dz) water = !water;
      if (Math.abs(u) > 48 + Math.abs(edge.dx)) continue;
      const t = Math.max(0, Math.min(1, (u * edge.dx + v * edge.dz) * edge.inverse));
      d2 = Math.min(d2, (u - t * edge.dx) ** 2 + (v - t * edge.dz) ** 2);
    }
    return (water ? -1 : 1) * Math.sqrt(d2);
  }

  /** Ease from the graded street out into the measured relief. The bridge
   * itself has a separate deck so the river can pass underneath it. */
  ground(x: number, z: number, street: Projection | undefined): number {
    if (street?.road.crossing) street = this.nearest(x, z, 38, "land");
    if (street && street.road.zone !== "bridge" && street.distance <= street.road.half + 2.6) return street.y;
    const shore = this.shore(x, z);
    // The same shoreline profile must continue under the bridge and
    // alongside the quay. Never switch to a second bank at a road bisector.
    const coast = ease(-2, 47, shore);
    let natural = shore < 0 ? -5 * ease(0, -12, shore) : this.relief(x, z) * coast;
    if (this.station) {
      const edge = this.station.edge(x,z);
      if (edge < 5) return this.station.y;
      if (edge < 23) natural = this.station.y + (natural-this.station.y)*ease(5,23,edge);
    }
    const fieldDistance = fieldEdge(x, z);
    if (fieldDistance < 5) return this.fieldHeight;
    if (fieldDistance < 34) natural = this.fieldHeight + (natural - this.fieldHeight) * ease(5, 34, fieldDistance);
    // The coarse survey misses the valleys under the decks. Use the
    // height of the actual lower road and blend to each abutment.
    for (const c of this.cuts) {
      if (Math.abs(x-c.x) > 215 || Math.abs(z-c.z) > 215) continue;
      const along = (x-c.x)*c.tx + (z-c.z)*c.tz;
      const d = Math.abs(along), end = along < 0 ? c.before : c.after;
      const side = Math.abs((x-c.x)*c.tz - (z-c.z)*c.tx);
      if (d > end + 24 || side > 57) continue;
      const rise = c.span ? 2.5 * ease(0, c.span, d) + (c.depth-2.5) * ease(c.span, end-4, d)
        : c.depth * ease(11, end-3, d);
      natural += (c.y - c.depth + rise - natural) * (1 - ease(13, 57, side)) * (1 - ease(end, end + 24, d));
    }
    // The two hillside viaducts follow curved, rising centre lines. Cut a
    // valley around the local station, leaving shoulders by both abutments.
    if (street?.road.viaduct) {
      const { y, road, s, distance } = street;
      const { width, drop } = street.road.viaduct;
      const edge = Math.min(s, road.length - s);
      const depth = (2.25 * ease(3, 13, edge) + (drop - 2.25) * ease(8, 77, edge)) *
        (.9 + .1 * Math.cos((s / road.length - .5) * 2 * Math.PI));
      const across = ease(width / 2 + 3, 37, distance);
      return y - depth + across * (natural - y + depth);
    }
    for (const p of this.islands) {
      const d2 = (x-p.x)**2 + (z-p.z)**2;
      if (d2 < (p.radius + 21)**2) natural += (p.y - natural) * (1 - ease(11, 21, Math.sqrt(d2) - p.radius));
    }
    // Cut one terrace for the former government compound. Its steps land
    // on the sloping pavement, so keep the street and both shoulders intact.
    const h = this.hall, dx = x-h.x, dz = z-h.z;
    if (Math.abs(dx) < 78 && Math.abs(dz) < 78) {
      const side = Math.abs(dx*h.sin + dz*h.cos);
      const back = dx*h.cos - dz*h.sin;
      const weight = (1-ease(36,67,side)) * ease(-37,-22,back) * (1-ease(20,55,back));
      natural += (h.y - natural)*weight;
    }
    const court = this.courtyard(x, z);
    const flat = court || this.plaza(x, z);
    const level = court ? this.gate.access.y : this.square.access.y;
    if (flat === 1) return level;
    natural += (level - natural) * flat;
    if (!street) return natural;
    const edge = street.distance - street.road.half;
    // Between stacked streets taper both terraces towards the same
    // profile. Switching the nearest street cannot create a vertical seam.
    if (edge > 26) return natural;
    const bed = ({ road, y, s }: Projection) => {
      if (road.zone !== "bridge") return y;
      // The embankment ends under the deck. Include it in the same
      // interpolation as the hillside approaching the bridge abutment.
      const span = ease(6, 36, Math.min(s, road.length - s));
      return y + (Math.min(natural, y - 3) - y) * span;
    };
    if (edge <= 2.6) return bed(street);
    const influence = (p: Projection) => {
      const width = p.road.zone === "hill" ? 11 : 15;
      const d = p.distance - p.road.half;
      const falloff = ease(2.6, width + (22 - width) * (1 - coast), d);
      return (1 - falloff) / Math.max(.0001, falloff);
    };
    const other = this.nearest(x, z, 32, "land", street);
    const a = influence(street);
    if (!other) return (bed(street) * a + natural) / (1 + a);
    const b = influence(other);
    return (bed(street) * a + bed(other) * b + natural) / (1 + a + b);
  }

  /** Surface used for suspension derivatives, contact shadows and tracks. */
  readonly elevation = (x: number, z: number, level?: number): number => {
    const street = this.nearest(x, z, 38, level ?? "land");
    if (street && street.distance <= street.road.half + .5) return street.y;
    return this.ground(x, z, street);
  };
}
