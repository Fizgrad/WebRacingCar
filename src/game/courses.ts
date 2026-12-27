import { Road, type Network, type RoadPoint } from "../world/fengjie/network";

interface Itinerary {
  id: string;
  name: string;
  via: string;
  kind: string;
  edges: number[];
  start: number;
  runout: number;
  circuit?: boolean;
  gateCount?: number;
  lastGateUnder?: number;
  recordVersion?: number;
}

// Signed road IDs follow the order of the map polyline (+) or run back
// along it (-). Leave braking space beyond the flying finish.
const itineraries: Itinerary[] = [
  { id: "kuimen", name: "夔门飞渡", via: "夔门长江大桥 · 北岸至南岸", kind: "直线冲刺",
    edges: [91], start: 24, runout: 138 },
  { id: "old-town", name: "夔州穿城", via: "人和街转盘 · 政通桥 · 明良街转盘", kind: "城区技巧",
    edges: [36,221,213,210,39,191,42,47,50,52,215,216,54,56], start: 38, runout: 92 },
  // Follow the eastern woodland edge to Shicheng First Road, pass
  // under the outbound deck at gate 18, then climb the west ramp.
  { id: "qingshui", name: "清水桥环线", via: "清水桥 · 三号桥 · 夔州路转盘 · 诗城一路 · 西侧匝道", kind: "环线一圈",
    edges: [197,198,33,217,218,219,220,194,195,192,37,115,117,-209,-200,-34,-199,-203,-202],
    start: 12, runout: 0, circuit: true, gateCount: 19, lastGateUnder: 198, recordVersion: 3 },
  { id: "pagoda", name: "宝塔坪追风", via: "梅溪河大桥 · 武大线 · 诗城东路", kind: "穿谷下坡",
    edges: [174,175,176,177], start: 25, runout: 126 },
  { id: "riverside", name: "沿江长街", via: "夔门大桥北口 · 滨江路 · 诗城中路口", kind: "滨江高速",
    edges: [90,92,94,66,67], start: 24, runout: 110 },
  { id: "south", name: "南岸九曲", via: "夔门大桥南口 · 九流子大桥 · 甘钦线", kind: "连续爬坡",
    edges: [183,185,186,187,189], start: 29, runout: 120 },
  { id: "terraces", name: "宝塔坪小环", via: "宝塔坪北坡 · 山腰街巷 · 折返弯", kind: "街巷短环",
    edges: [179,-180], start: 42, runout: 0, circuit: true },
  { id: "underpass", name: "海成穿拱", via: "夔门广场 · 政通桥下 · 人和街", kind: "桥下穿行",
    edges: [80,131,133,-45,43,135,-41], start: 27, runout: 80 },
  { id: "zhuyi", name: "朱衣双街", via: "诗城西路 · 北翔街 · 夔州西路", kind: "长直道环线",
    edges: [10,68,71,-16,-12,-9], start: 38, runout: 0, circuit: true },
  { id: "wansheng", name: "万胜逐风", via: "紫云街口 · 万胜路 · 清水桥西口", kind: "高速变向",
    edges: [0,2,6,101,102,103,104,105,106,107,-29,30,31], start: 25, runout: 104 },
  { id: "ridge", name: "云岭下山", via: "北山垭口 · 彩云街 · 诗仙西路", kind: "连续下坡",
    edges: [-171,-168,-166,-164,-127], start: 44, runout: 105 },
  // Finish midway up the mountain. The last 5.5 km of this single long
  // road remain open for untimed driving after the result screen.
  { id: "fengli", name: "奉利长途", via: "夔门大桥南口 · 奉利路 · 南岸山腰", kind: "山路耐力",
    edges: [182], start: 44, runout: 5500 },
  // Start on the open side of the toll plaza. Stay on the decks at
  // Qingshui and Zhengtong, then follow the river up to Meixi Bridge.
  { id: "cross-town", name: "横贯夔州", via: "奉节收费站 · 夔州路 · 梅溪河大桥 · 宝塔坪", kind: "东西穿城",
    edges: [-223,0,2,4,7,9,12,15,18,21,23,26,30,31,196,197,198,33,217,218,219,220,
      194,195,36,221,213,210,39,191,42,47,50,52,215,216,54,56,58,60,61,63,64,67,95,174,175,176,177],
    start: 17, runout: 340 },
  // Depart from the same point on Shicheng East Road in the opposite
  // direction. Turn north after Zhengtong Bridge to reach the lower road.
  { id: "grand-tour", name: "两岸天路", via: "宝塔坪 · 北山 · 夔门广场 · 长江大桥 · 奉利路", kind: "跨江耐力",
    edges: [-177,-176,-175,-174,-173,-172,-120,-118,-115,-37,193,194,195,36,221,213,210,39,191,
      42,48,-43,45,-133,-131,-80,79,81,83,86,87,89,91,182,184],
    start: 340, runout: 675 },
];

export interface CoursePoint {
  x: number;
  y: number;
  z: number;
  s: number;
  yaw: number;
  half: number;
}

interface Leg {
  road: Road;
  reverse: boolean;
  from: number;
  to: number;
}

// The two outbound roads meet at a point on the map. Following that
// point would demand an instant 153° change of heading. Round the racing
// line on the level fork apron, preserving the road graph for free roam.
function racingLine(map: Network, edges: number[]) {
  const roads = edges.map(id => map.roads[Math.abs(id)]);
  const i = edges.findIndex((id, j) => id === -172 && edges[j+1] === -120);
  if (i < 0) return roads;
  const a = roads[i], b = roads[i+1], trim = 22;
  const node = a.at(0), inPoint = a.at(trim), outPoint = b.at(b.length-trim);
  // Cubic controls lie 26% along each tangent towards the node.
  const arc = Array.from({ length: 25 }, (_, j) => {
    const t = j/24, u = 1-t;
    const k = u*u*(u+3*.74*t), l = t*t*(t+3*.74*u);
    return {
      x: node.x + (inPoint.x-node.x)*k + (outPoint.x-node.x)*l,
      z: node.z + (inPoint.z-node.z)*k + (outPoint.z-node.z)*l, y: node.y,
    };
  });
  // Both roads run backwards. Share the apex so checkpoints stay clear
  // of the turn, and measure the two legs along the actual driving line.
  const fit = (road: Road, path: Omit<RoadPoint,"s">[]) => new Road({
    name: road.name, zone: road.zone, width: road.half*2, points: path.flatMap(p => [p.x,p.z,p.y]),
  },road.id);
  roads[i] = fit(a,[...arc.slice(0,13).reverse(), ...a.points.filter(p => p.s > trim)]);
  roads[i+1] = fit(b,[...b.points.filter(p => p.s < b.length-trim), ...arc.slice(12).reverse()]);
  return roads;
}

export class Course {
  private readonly legs: Leg[] = [];
  readonly points: CoursePoint[] = [];
  readonly gates: CoursePoint[] = [];
  readonly length: number;
  readonly rise: number;
  private readonly turns: { s: number; angle: number }[] = [];

  constructor(readonly info: Itinerary, map: Network) {
    let from = -info.start;
    const edges = info.circuit ? [...info.edges, info.edges[0]] : info.edges;
    const roads = racingLine(map,edges);
    for (const [i,id] of edges.entries()) {
      const road = roads[i];
      const to = from + road.length;
      this.legs.push({ road, reverse: id < 0, from, to });
      from = to;
    }
    this.length = info.circuit ? this.legs.at(-1)!.from + info.start : from - info.runout;
    let rise = 0;
    for (const { road, reverse, from, to } of this.legs) {
      const start = Math.max(0, from), end = Math.min(this.length, to);
      const steps = Math.ceil((end - start) / 5);
      for (let i = 0; i < steps; ++i) {
        const s = start + i * (end - start) / steps;
        const p = road.at(reverse ? to - s : s - from);
        this.points.push({ ...p, s, yaw: p.yaw + (reverse ? Math.PI : 0), half: road.half });
      }
    }
    this.points.push(this.at(this.length));
    for (let i = 1; i < this.points.length; ++i) {
      rise += Math.max(0, this.points[i].y - this.points[i-1].y);
    }
    this.rise = rise;
    // Use the heading either side of a bend. Keep a single warning at
    // its sharpest point, including the short links around each island.
    for (const { s } of this.points) {
      const delta = this.at(s+13).yaw - this.at(s-13).yaw;
      const angle = Math.atan2(Math.sin(delta),Math.cos(delta));
      if (Math.abs(angle) < .48) continue;
      const last = this.turns.at(-1);
      if (last && s-last.s < 33 && last.angle*angle > 0) {
        if (Math.abs(angle) <= Math.abs(last.angle)) continue;
        this.turns.pop();
      }
      this.turns.push({ s, angle });
    }

    // Keep the banners out of shared intersection aprons and off the
    // traffic islands. The driver still follows the ring's actual curve.
    const count = info.gateCount ?? Math.max(3, Math.round(this.length / 185));
    // Anchor the last checkpoint before the finish to the underpass.
    // Changing the length of a ramp must not slide it out from under the bridge.
    const deck = info.lastGateUnder === undefined ? undefined : map.roads[info.lastGateUnder];
    const span = deck?.at(deck.crossing);
    const lower = span && map.nearest(span.x, span.z, 5, "land");
    const street = lower && this.legs.find(leg => leg.road === lower.road);
    const underpass = street && lower && (street.reverse ? street.to - lower.s : street.from + lower.s);
    for (let i = 1; i < count; ++i) {
      const target = i === count - 1 && underpass !== undefined ? underpass : this.length * i / count;
      for (let offset = 0; offset <= 78; ++offset) {
        const s = target + (offset % 2 ? 1 : -1) * Math.ceil(offset / 2) * 2;
        const leg = this.leg(s);
        if (leg.road.zone === "roundabout" || s < leg.from + 16 || s > leg.to - 16) continue;
        if (s - (this.gates.at(-1)?.s ?? 0) < 90) continue;
        this.gates.push(this.at(s));
        break;
      }
    }
    this.gates.push(this.points.at(-1)!);
  }

  note(s: number, speed: number) {
    const turn = this.turns.find(t => t.s > s+3);
    if (!turn || turn.s-s > Math.min(145,40+speed*2.2)) return "";
    const side = turn.angle > 0 ? "↰ 左" : "↱ 右";
    return side + (Math.abs(turn.angle) > 1 ? "急弯" : "弯") + " " + Math.ceil((turn.s-s)/5)*5 + " m";
  }

  private leg(s: number) {
    return this.legs.find(l => l.to >= s) ?? this.legs.at(-1)!;
  }

  at(metres: number): CoursePoint {
    const s = Math.max(0, Math.min(this.length, metres));
    const { road, from, to, reverse } = this.leg(s);
    const p = road.at(reverse ? to - s : s - from);
    return { ...p, s, yaw: p.yaw + (reverse ? Math.PI : 0), half: road.half };
  }

  get spawn() {
    const first = this.legs[0];
    return { road: first.road, s: first.reverse ? first.to : -first.from, yaw: this.points[0].yaw };
  }
}

export function buildCourses(map: Network) {
  return itineraries.map(info => new Course(info, map));
}
