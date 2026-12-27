import type { CarSpec } from "./cars";
import {
  alloy, carbon, Coachwork, glass, grille, lens, mix, recess, reverse, running, tail, tube,
  type Finish, type Point,
} from "./coachwork";

const sides = [-1, 1];
const satin: Finish = [.25, .27, .29, 3];
const nickel: Finish = [.617, .647, .661, 3];
const graphite: Finish = [.131, .141, .162, 3];
const smoke: Finish = [.038, .046, .057, 0];
const amber: Finish = [.91, .41, .079, 7];

// All dimensions are metres in the shell frame. The tyres touch y = -.46.
// Stations on the bed rails, bulkhead and tailgate must meet exactly.
const bedBack = -2.505, bedFront = -.978, bedWidth = .748;
type Deck = (f: number, z: number) => Point;
type Face = (end: number, x: number, y: number, lift: number) => Point;

function bump(f: number) {
  return Math.exp(-f * f);
}

export function buildRoadCar(car: CarSpec): Coachwork {
  const body = new Coachwork();
  const { r, g, b } = car.bodyColor;
  const paint: Finish = [r, g, b, 1];
  const { x: w, z: l } = car.chassisHalf;
  const sedan = car.id === "sedan", pickup = car.id === "pickup";
  const { frontZ, rearZ } = car.wheelLocalPos;
  const sill = sedan ? -.302 : pickup ? -.196 : -.237;
  // All three chassis use the same tyre diameter front and rear.
  const radius = car.wheelRadiusFront;
  const hub = radius - .46;
  const arch = radius + (sedan ? .051 : .079);
  const bend = sedan ? .232 : pickup ? .128 : .19;
  const shroud = (z: number) => Math.max(0, 1 - (l - Math.abs(z)) / .617) ** 2;
  const axle = (z: number) => z > 0 ? frontZ : -rearZ;
  const flare = (z: number) => bump((z - axle(z)) / .53);
  const width = (z: number) => w - .064 + .034 * flare(z) - (pickup ? .046 : .071) * shroud(z);
  const sweep = (f: number, z: number) => z - Math.sign(z) * bend * f ** 4 * shroud(z);
  const belt = (z: number) => {
    const nose = Math.max(0, (z - .94) / (l - .94));
    const tailDrop = Math.max(0, -z - 1.78);
    if (pickup) return .737 - .025 * Math.max(z + .85, 0) - .124 * nose ** 2;
    const shoulder = sedan ? .426 + .046 * flare(z) : .581 + .025 * flare(z);
    return shoulder - .048 * z - .091 * tailDrop ** 2 - (sedan ? .133 : .087) * nose ** 2;
  };
  const deck: Deck = (f, z) => {
    const hood = Math.max(0, Math.min(1, (z - .991) * 2.45));
    const ridge = hood * bump((Math.abs(f) - .675) / .143);
    const crown = (.059 + (pickup ? .063 : .036) * ridge) * (1 - f ** 6);
    const lip = sedan && z < 0 ? .032 * bump((z + l - .09) / .123) * (1 - f ** 6) : 0;
    const roll = (pickup ? .043 : .075) * shroud(z) ** 4 * (1 - f ** 4);
    return [width(z) * f, belt(z) + crown - roll + lip, sweep(f, z)];
  };
  const opening = (z: number) => {
    const q = arch ** 2 - (z - axle(z)) ** 2;
    return q > 0 ? hub + Math.sqrt(q) : sill;
  };
  const panel = (s: number, z: number, y: number, lift = 0): Point => {
    const f = (y - sill) / (belt(z) - sill);
    const waist = .853 - .033 * z / l;
    const door = .028 * Math.sin(f * Math.PI) - .038 * (1 - f) ** 4
      + .023 * bump((f - waist) / .095) - .019 * bump((f - .32) / .117);
    const cheek = .044 * flare(z) * Math.sin(Math.PI * f);
    const corner = .027 * Math.sin(f * Math.PI) - .029 * (1 - f) ** 3;
    const inset = mix(door + cheek, corner, shroud(z)) * (1 - f ** 12);
    return [s * (width(z) + inset + lift), y, sweep(1, z)];
  };
  const face: Face = (end, x, y, lift) => {
    const z = end * l, f = x / width(z);
    const h = Math.min(1, (y - sill) / (deck(f, z)[1] - sill));
    const rim = panel(1, z, mix(sill, belt(z), h))[0];
    const bumper = .042 * bump((y - sill - .161) / .115);
    const crease = .013 * bump((y - .194) / .053) + .017 * bump((y - .429) / .112);
    const recess = end < 0 ? .051 * bump(y / .141) * bump((f / .41) ** 3) : 0;
    const lip = (bumper + crease - recess - .033 * (1 - h) ** 6) * (1 - h ** 12);
    return [x + f ** 3 * (rim - width(z)), y, sweep(f, z) + end * (lift + lip * (1 - f ** 4))];
  };

  // Swept front and rear corners, with extra samples near the arch tangencies.
  const zs: number[] = [];
  for (let i = 0; i <= 48; ++i) zs.push(mix(-l, l, i / 48));
  for (const s of sides) for (const d of [.015, .041, .072, .123, .149, .18]) zs.push(s * (l - d));
  if (pickup) zs.push(bedFront, bedBack);
  for (const z of [-rearZ, frontZ]) {
    zs.push(z - arch - .006, z + arch + .006);
    for (let i = 0; i <= 20; i++) zs.push(z + (arch - .00001) * Math.cos(i * Math.PI / 20));
  }
  zs.sort((a, b) => a - b);
  const n = zs.length - 1;
  const station = (u: number) => zs[Math.round(u * n)];
  function lid(start: number, end: number) {
    body.patch(paint, 36, end - start, (u, v) => deck(2 * u - 1, zs[start + Math.round(v * (end - start))]));
  }
  if (pickup) {
    const a = zs.indexOf(bedBack), b = zs.indexOf(bedFront);
    lid(0, a);
    lid(b, n);
    for (const s of sides) body.patch(paint, 4, b - a, (u, v) => {
      const z = zs[a + Math.round(v * (b - a))];
      return deck(s * mix(bedWidth / width(z), 1, u), z);
    });
  } else lid(0, n);
  for (const s of sides) {
    body.patch(paint, n, 22, (u, v) => {
      const z = station(u);
      return panel(s, z, mix(opening(z), belt(z), v));
    });
    body.patch(paint, 36, 22, (u, v) => {
      const [x, y] = deck(2 * u - 1, s * l);
      return face(s, x, mix(sill, y, v), 0);
    });
    body.patch(recess, n, 1, (u, v) => {
      const z = station(u);
      const p = panel(s, z, opening(z));
      p[0] = mix(p[0], .464 * s, v);
      return p;
    });
    body.patch(recess, n, 1, (u, v) => {
      const z = station(u);
      return [.464 * s, mix(sill, opening(z), v), sweep(1, z)];
    });
    body.patch(recess, 36, 1, (u, v) => {
      const p = face(s, (2 * u - 1) * width(s * l), sill, 0);
      p[2] = mix(s * (l - bend), p[2], v);
      return p;
    });
  }
  body.quad(recess, [-.464, sill, -l + bend], [.464, sill, -l + bend],
    [.464, sill, l - bend], [-.464, sill, l - bend]);
  body.closeShell();

  for (const s of sides) {
    // The liner folds outwards into a narrow enamel lip or a broad plastic flare.
    for (const z of [-rearZ, frontZ]) {
      const trim = sedan ? .016 : pickup ? .073 : .055;
      body.patch(sedan ? paint : carbon, 22, 4, (u, v) => {
        const a = Math.PI * (u * 22 - 1) / 20;
        const d = arch + v * trim;
        const dz = u === 0 ? d : u === 1 ? -d : d * Math.cos(a);
        const y = u === 0 || u === 1 ? sill : hub + d * Math.sin(a);
        return panel(s, z + dz, y, .006 + .013 * Math.sin(v * Math.PI));
      });
      body.patch(recess, 20, 1, (u, v) =>
        panel(s, z + arch * Math.cos(u * Math.PI), hub + arch * Math.sin(u * Math.PI) - v * .024, mix(.007, -.024, v)));
      if (!sedan) {
        body.patch(smoke, 20, 1, (u, v) => {
          const d = arch + trim - .009 * v;
          return panel(s, z + d * Math.cos(u * Math.PI), hub + d * Math.sin(u * Math.PI), .014);
        });
        body.fin(carbon, s * (w - .098), .174, [[sill - .117, z - arch - .069],
          [sill + .141, z - arch - .111], [sill + .105, z - arch - .04], [sill - .11, z - arch - .033]]);
      }
      if (pickup) for (let i = 0; i < 6; ++i) {
        const a = Math.PI * (i + .5) / 6;
        const d = arch + .5 * trim;
        body.patch(graphite, 8, 1, (u, v) => panel(s,
          z + d * Math.cos(a) + v * .014 * Math.cos(2 * u * Math.PI),
          hub + d * Math.sin(a) + v * .014 * Math.sin(2 * u * Math.PI), .025));
      }
    }
    // Wrap the outer tips of the light clusters and the bumper trim
    // from the end faces round onto the flanks.
    for (const end of sides) {
      const front = end === 1;
      const lamp = front ? (sedan ? .078 : pickup ? .231 : .296) : (sedan ? .267 : pickup ? .119 : .278);
      const h = front ? (sedan ? .082 : pickup ? .184 : .064) : (sedan ? .134 : pickup ? .462 : .271);
      const length = front ? .195 : pickup ? .077 : .229;
      body.patch(front ? recess : lens, 8, 3, (u, v) => panel(s, end * (l - u * length),
        lamp + h * v * (pickup ? 1 : 1 - u * .75) + (pickup ? 0 : u * h * .57), .005));
      body.patch(front ? amber : tail, 8, 1, (u, v) => panel(s, end * (l - u * length * .83),
        lamp + h * (pickup ? .6 : .7 + .04 * u) + .016 * v, .01));
      body.patch(carbon, 8, 3, (u, v) => {
        const z = end * l - u * (end * l - axle(end) - end * (arch + .037));
        return panel(s, z, sill + v * (sedan ? .089 : .137) * (1 - .29 * u), .006);
      });
    }
    const a = -rearZ + arch, b = frontZ - arch;
    body.fin(sedan ? paint : carbon, s * (w - .071), .121,
      [[sill - .005, a], [sill + .089, a], [sill + .093, b], [sill - .005, b]]);
    if (!sedan) {
      const x = w - (pickup ? .022 : .056);
      body.fin(satin, s * x, pickup ? .16 : .10, [
        [sill + .008, a + .052], [sill + .041, a], [sill + .041, b], [sill + .008, b - .052],
      ]);
      if (pickup) body.fin(recess, s * x, .154, [
        [sill + .04, a + .06], [sill + .054, a + .086], [sill + .054, b - .086], [sill + .04, b - .06],
      ]);
    }
    // The lower crease catches a narrow reflection below the door scallop.
    const span = b - a;
    body.patch(pickup ? carbon : paint, 24, 4, (u, v) => {
      const f = Math.sin(u * Math.PI);
      const bottom = sill + (pickup ? .139 : .119) + .051 * (1 - u) ** 2;
      return panel(s, mix(a + .044, b - .045, u), bottom + .034 * v * f, .004 + f * .014 * (1 - v));
    });
    if (!sedan) {
      body.patch(satin, 24, 1, (u, v) => {
        const z = a + .11 + u * (span - .22);
        return [s * (w - .003), sill + .061 + .011 * v, z];
      });
      if (pickup) {
        for (const center of [-.384, .613]) for (let i = -4; i <= 4; ++i) {
          const z = center + i * .059;
          body.fin(graphite, s * w, .069, [
            [sill + .055, z], [sill + .066, z + .011], [sill + .066, z + .026], [sill + .055, z + .036],
          ]);
        }
        // Black shut line between the cargo box and the cab.
        body.patch(recess, 1, 14, (u, v) => panel(s, -.98 + .018 * u, mix(sill, belt(-.98), v), .005));
      }
    }
    if (s < 0) {
      const z = -rearZ - .239, y = belt(z) - .132;
      body.patch(smoke, 24, 1, (u, v) => {
        const a = u * Math.PI * 2;
        return panel(s, z + (.078 + v * .007) * Math.cos(a), y + (.071 + v * .007) * Math.sin(a), .005);
      });
    }
    const pillar = pickup ? .065 : -.087;
    const back = pickup ? -.863 : -1.15;
    for (const end of [back, pillar, b - .059]) {
      body.patch(carbon, 1, 14, (u, v) => {
        const z = end + (end === back ? Math.max(0, a - back + .014) * (1 - v) ** 1.6 : -.038 * (1 - v)) + .009 * u;
        return panel(s, z, mix(Math.max(sill + .074, opening(z)), belt(z), v), .005);
      });
      if (end === b - .059) continue;
      const z = end + .213, y = belt(z) - .126;
      body.patch(smoke, 16, 2, (u, v) => panel(s, z + .099 * v * Math.cos(2 * u * Math.PI),
        y + .027 * v * Math.sin(2 * u * Math.PI), .007));
      body.patch(pickup ? carbon : paint, 12, 5, (u, v) => {
        const a = v * Math.PI;
        return panel(s, z + .164 * u - .082, y + .008 + .018 * Math.cos(a),
          .01 + .029 * (1 - (2 * u - 1) ** 4) + .008 * Math.sin(a));
      });
      body.patch(pickup ? graphite : nickel, 12, 1, (u, v) => panel(s, z + .164 * u - .082,
        y + .011 + .007 * v, .022 + .029 * (1 - (2 * u - 1) ** 4)));
    }
  }
  addCabin(body, car, paint, deck);
  if (pickup) addBed(body, deck, width);
  addEnds(body, car, face, deck);
  return body;
}

function addCabin(body: Coachwork, car: CarSpec, paint: Finish, deck: Deck) {
  const sedan = car.id === "sedan", suv = car.id === "suv";
  const height = sedan ? 1 : suv ? 1.221 : 1.38;
  const rear = sedan ? -1.63 : suv ? -2.13 : -.916;
  const front = sedan ? 1.118 : suv ? 1.18 : 1.344;
  const roofRear = sedan ? -.786 : suv ? -1.839 : -.807;
  const roofFront = sedan ? .299 : suv ? .517 : .633;
  const roofHalf = sedan ? .634 : suv ? .73 : .776;
  const pillar = car.id === "pickup" ? .065 : -.087;
  const roof = (f: number, t: number, lift = 0): Point => [
    f * roofHalf * (1 - (sedan ? .062 : .033) * (2 * t - 1) ** 2),
    height - .058 * f ** 6 - (sedan ? .051 : .023) * (2 * t - 1) ** 2 + lift,
    mix(roofRear, roofFront, t),
  ];
  body.patch(paint, 28, 20, (u, v) => roof(2 * u - 1, v));
  if (sedan || suv) {
    // A recessed rubber gasket surrounds the roof glass. The estate has
    // a larger two-panel roof with a narrow crossmember.
    for (const inset of [false, true]) {
      const d = inset ? .023 : 0;
      const pane = (f: number, t: number) => roof(
        f * ((suv ? .735 : .818) - d - .033 * (2 * t - 1) ** 8),
        mix((suv ? .078 : .297) + d, .912 - d, t), inset ? .008 : .004);
      body.patch(inset ? glass : recess, 20, 16, (u, v) => pane(2 * u - 1, v));
    }
    if (suv) body.patch(recess, 16, 1, (u, v) => roof((2 * u - 1) * .726, .469 + .039 * v, .012));
  }
  for (const s of sides) body.patch(smoke, 1, 20, (u, v) => roof(s * (.89 + u * .018), v, .004));
  // The side panes and both windscreens share a curved corner post.
  function join(a: Point, b: Point, h: number, lift: number): Point {
    const crown = Math.sin(h * Math.PI);
    return [
      mix(a[0], b[0], h) + b[0] * (.033 * crown + lift),
      mix(a[1] - .021, b[1], h) + .024 * crown + lift * .4,
      mix(a[2], b[2], h),
    ];
  }
  for (const s of sides) {
    const side = (t: number, h: number, lift = 0) => {
      const p = join(deck(.946 * s, mix(rear, front, t)), roof(s, t), h, lift);
      // Lift the sill into the rear quarter-light at the C/D pillar.
      p[1] += Math.max(0, 1 - 5 * t) ** 2 * (1 - h) * (suv ? .108 : sedan ? .067 : 0);
      return p;
    };
    // Preserve a closed shell beneath the swept lower edge of the glass.
    body.patch(paint, 12, 1, (u, v) => {
      const p = side(.242 * u, 0);
      p[1] -= .116 * v;
      return p;
    });
    body.patch(glass, 32, 14, side);
    for (const [from, to] of [[0, .077], [.934, 1]]) {
      body.patch(recess, 36, 1, (u, v) => side(u, mix(from, to, v), .006));
    }
    body.patch(sedan || suv ? alloy : carbon, 24, 1, (u, v) => side(u, .041 + .023 * v, .012));
    body.patch(sedan ? nickel : smoke, 24, 1, (u, v) => side(u, .927 + .02 * v, .01));
    for (const t of [0, 1]) {
      const taper = t ? .046 : sedan ? .143 : .078;
      body.patch(suv && !t ? smoke : paint, 5, 10, (u, v) => {
        const f = u * taper * (1 + .58 * (2 * v - 1) ** 8) * (sedan && !t ? .72 + .68 * v : 1);
        return side(t ? 1 - f : f, v, .018);
      });
    }
    for (const z of suv ? [pillar, -1.153] : [pillar]) {
      body.patch(recess, 4, 10, (u, v) => {
        const a = side(0, v), b = side(1, v);
        const pos = z + .111 * (u - .5) - .077 * v;
        return side((pos - a[2]) / (b[2] - a[2]), v, .013);
      });
    }

    if (sedan) {
      body.patch(smoke, 2, 12, (u, v) => side(.19 + .015 * u + .064 * v, .06 + v * .894, .017));
    }
    addMirror(body, car, paint, s, side(.886, .163));

    const wind = (f: number, v: number, lift = 0): Point => {
      const round = s > 0 ? .127 : sedan ? .139 : suv ? .069 : .023;
      const base = deck(.946 * f, (s > 0 ? front : rear) + s * (1 - f ** 2) * round);
      if (s < 0) base[1] += f ** 8 * (suv ? .108 : sedan ? .067 : 0);
      const p = join(base, roof(f, s > 0 ? 1 : 0), v, lift);
      p[2] += s * lift;
      return p;
    };
    body.patch(glass, 28, 14, (u, v) => wind(2 * u - 1, v));
    if (s < 0) {
      body.patch(suv ? smoke : paint, 24, 1, (u, v) => {
        const p = wind(2 * u - 1, 0);
        p[1] -= .13 * v;
        return p;
      });
      if (car.id === "pickup") {
        for (const edge of sides) body.patch(carbon, 1, 8, (u, v) => wind(edge * (.362 + .019 * u), v, .009));
      }
    }
    for (const h of [0, .94]) body.patch(recess, 20, 1, (u, v) => wind(2 * u - 1, h + .06 * v, .004));
    for (const edge of sides) {
      const post = s > 0 ? .06 : sedan ? .16 : .083;
      body.patch(s < 0 && suv ? smoke : paint, 4, 10, (u, v) => wind(edge * (1 - u * post), v, .013));
    }
    if (s < 0 && !suv) {
      const high = sedan ? .086 : .889;
      body.patch(carbon, 8, 1, (u, v) => wind(.508 * (u - .5), high - .012 + .069 * v, .011));
      body.patch(tail, 8, 1, (u, v) => wind(.475 * (u - .5), high + .045 * v, .017));
    }
    if (s > 0 || suv) {
      for (const blade of s > 0 ? [-.471, .362] : [.095]) {
        body.patch(recess, 14, 2, (u, v) =>
          wind(blade + (u - .5) * .716, .116 + .056 * u + .025 * v + .013 * Math.sin(Math.PI * u), .015));
        body.patch(carbon, 10, 2, (u, v) =>
          wind(blade + (s > 0 ? .291 : -.184) * (1 - u), .059 + .079 * u + .036 * v, .02));
        body.patch(graphite, 12, 1, (u, v) => {
          const a = 2 * Math.PI * u;
          return wind(blade + (s > 0 ? .291 : -.184) + .034 * v * Math.cos(a),
            .084 + .043 * v * Math.sin(a), .024);
        });
      }
    }
  }
  if (suv) {
    addLuggageRack(body, paint);
  } else {
    body.fin(paint, 0, .062, [[height - .072, roofRear + .167], [height + .032, roofRear + .213],
      [height - .012, roofRear + .345], [height - .064, roofRear + .365]]);
  }
}

function addMirror(body: Coachwork, car: CarSpec, paint: Finish, side: number, anchor: Point) {
  const pickup = car.id === "pickup", sedan = car.id === "sedan";
  const h = sedan ? .068 : pickup ? .119 : .084;
  const x = car.chassisHalf.x + (pickup ? .137 : .096), y = anchor[1] + .055;
  const z = anchor[2] - .045;
  const start: Point = [anchor[0] - side * .031, y - .102, z + .112];
  tube(body, carbon, .041, start, [x * side, y - h * .58, z + .044], .025);
  const corner = (f: number) => Math.sign(f) * Math.abs(f) ** (pickup ? .51 : .749);
  const cap = (a: number, r: number, depth: number): Point => {
    const dx = corner(Math.cos(a)), dy = corner(Math.sin(a));
    return [side * (x + .129 * dx * r), y + h * dy * r, z + depth - .029 * dx * r];
  };
  body.patch(pickup ? carbon : paint, 24, 7, (u, v) =>
    cap(Math.PI * 2 * u, Math.sin(v * 1.713), .162 * Math.cos(v * 1.713)));
  body.patch(smoke, 24, 2, (u, v) => cap(Math.PI * 2 * u, .99 - .156 * v, -.023 - .009 * v));
  body.patch([.384, .456, .469, 3], 24, 4, (u, v) => cap(Math.PI * 2 * u, .834 * v, -.044 + .012 * v ** 2));
  body.patch(pickup ? amber : running, 12, 1, (u, v) => {
    const f = mix(.587, 1.573, u);
    return cap((v - .5) * .135 - .081, Math.sin(f) * 1.026, .167 * Math.cos(f));
  });
}

function addLuggageRack(body: Coachwork, paint: Finish) {
  for (const s of sides) {
    // Rails stand on two short feet so the roof is visible beneath them.
    for (const end of sides) {
      const z = end > 0 ? .193 : -1.497;
      body.fin(carbon, s * .608, .089, [
        [1.121, z - .143], [1.258, z - .103], [1.272, z + .084], [1.126, z + .138],
      ]);
    }
    tube(body, satin, .03, [s * .609, 1.263, -1.587], [s * .609, 1.263, .282]);
    for (const z of [-1.273, -.064]) {
      body.fin(smoke, s * .609, .104, [[1.218, z - .063], [1.305, z - .042], [1.305, z + .052], [1.218, z + .07]]);
    }
    body.fin(carbon, .658 * s, .083, [[.939, -2.035], [1.103, -2.183], [1.153, -1.835], [1.044, -1.91]]);
  }
  for (const z of [-1.273, -.064]) {
    body.patch(graphite, 12, 10, (u, v) => {
      const f = 2 * u - 1, a = 2 * Math.PI * v;
      return [.612 * f, 1.301 - .022 * f * f + .015 * Math.cos(a), z + .036 * Math.sin(a)];
    });
  }
  // A shallow spoiler overhangs the wiper, with a black underside.
  const lip = (f: number, t: number, h: number): Point => [
    f * (.7 - .043 * t), 1.17 - .044 * f ** 4 + .041 * h - .025 * t,
    -1.739 - .487 * t + .058 * t * f ** 4,
  ];
  for (const h of [0, 1]) body.patch(h ? paint : carbon, 24, 4, (u, v) => lip(2 * u - 1, v, h));
  for (const s of sides) body.patch(paint, 4, 1, (u, v) => lip(s, u, v));
  body.patch(paint, 24, 1, (u, v) => lip(2 * u - 1, 1, v));
  body.patch(tail, 12, 1, (u, v) => lip((u - .5) * .729, 1.012, .128 + .658 * v));
}

// A recessed load bed with a ribbed liner and intruding wheel tubs. The
// centre of the deck is open all the way to the lower floor.
function addBed(body: Coachwork, deck: Deck, width: (z: number) => number) {
  const floor = .269;
  const liner: Finish = [.121, .129, .137, 0];
  body.quad(liner, [-bedWidth, floor, bedBack], [bedWidth, floor, bedBack],
    [bedWidth, floor, bedFront], [-bedWidth, floor, bedFront]);
  for (let i = -6; i <= 6; ++i) {
    body.fin(carbon, i * .104, .042, [[floor, bedBack], [floor + .023, bedBack + .062],
      [floor + .023, bedFront - .053], [floor, bedFront]]);
  }
  for (const s of sides) {
    const edge = (z: number, f: number) => deck(s * (bedWidth + f * .089) / width(z), z);
    body.patch(carbon, 12, 1, (u, v) => {
      const p = edge(mix(bedBack, bedFront, u), 0);
      p[1] = mix(floor, p[1], v);
      return p;
    });
    body.patch(recess, 12, 1, (u, v) => {
      const p = edge(mix(bedBack, bedFront, u), v);
      p[1] += .005;
      return p;
    });
    const z = s > 0 ? bedFront : bedBack;
    body.patch(carbon, 16, 1, (u, v) => {
      const p = deck((2 * u - 1) * bedWidth / width(z), z);
      p[1] = mix(floor, p[1] + .003, v);
      return p;
    });
    // Bent steel roll bar, tied back to bolted feet on the side rails.
    const foot: Point = [s * .795, .755, -1.066], elbow: Point = [s * .692, 1.213, -1.185];
    tube(body, graphite, .045, foot, elbow);
    tube(body, satin, .041, [s * .797, .761, -1.802], [s * .703, 1.169, -1.17]);
    tube(body, satin, .046, elbow, [s * .61, 1.273, -1.193]);
    for (const z of [-1.801, -1.061]) {
      body.fin(smoke, s * .795, .118, [[.707, z - .113], [.788, z - .079], [.788, z + .077], [.707, z + .109]]);
      for (const d of [-.062, .062]) tube(body, alloy, .016, [s * .795, .778, z + d], [s * .795, .796, z + d], .01);
    }
    tube(body, graphite, .019, [s * .799, .77, -1.86], [s * .799, .77, -2.453]);
    for (const z of [-2.41, -2.166, -1.919]) {
      tube(body, graphite, .016, [s * .799, .772, z], [s * .799, .697, z]);
    }
    body.fin(liner, s * .645, .211, [[floor - .005, -2.036], [.448, -1.865],
      [.49, -1.753], [.49, -1.269], [.428, -1.184], [floor - .005, -1.049]]);
  }
  tube(body, satin, .046, [-.619, 1.273, -1.193], [.619, 1.273, -1.193]);
  for (const y of [.842, .927]) tube(body, graphite, .014, [-.767, y, -1.102], [.767, y, -1.102]);
  for (let i = -4; i <= 4; i++) {
    body.fin(liner, .136 * i, .076, [[.327, -1.015], [.689, -1.015], [.721, -.974], [.293, -.974]]);
  }
}

// A trim panel follows the same curvature as the underlying stamped face.
// The return value samples local coordinates within the curved inset.
function fascia(body: Coachwork, face: Face, end: number) {
  const point = (x: number, y: number, depth: number) => face(end, x, y, depth);
  function panel(mat: Finish, x0: number, x1: number, y: number, h: number, depth: number,
    rise = 0, rake = 0, flare = 0, bow = 0) {
    const sample = (u: number, v: number, lift: number) => {
      const x = mix(x0, x1, u) + v * (rake + u * flare);
      return point(x, y + u * rise + h * v + Math.sin(u * Math.PI) * bow, depth + lift);
    };
    const band = (finish: Finish, a: number, b: number, c: number, d: number, lift: number, dy = 0) => {
      body.patch(finish, Math.max(1, Math.ceil(24 * Math.abs((b - a) * (x1 - x0)))),
        Math.max(1, Math.ceil(26 * h * (d - c))), (u, v) => sample(mix(a, b, u), mix(c, d, v) + dy * u, lift));
    };
    band(mat, 0, 1, 0, 1, 0);
    return band;
  }
  function round(mat: Finish, x: number, y: number, rx: number, ry: number, depth: number, crown = 0) {
    body.patch(mat, 20, crown ? 4 : 1, (u, v) =>
      point(x + rx * Math.cos(2 * Math.PI * u) * v, y + ry * Math.sin(2 * Math.PI * u) * v,
        depth + crown * (1 - v * v)));
  }
  return { panel, round };
}
type Trim = ReturnType<typeof fascia>;

function addEnds(body: Coachwork, car: CarSpec, face: Face, deck: Deck) {
  const sedan = car.id === "sedan", suv = car.id === "suv";
  const l = car.chassisHalf.z;
  for (const end of sides) {
    const front = end > 0;
    const width = Math.abs(deck(1, end * l)[0]);
    const trim = fascia(body, face, end);
    const { panel: bar, round } = trim;
    if (front) {
      for (const s of sides) {
        body.patch(smoke, 1, 20, (u, v) => {
          const p = deck(s * (.431 + .231 * v + .009 * u), mix(l - .049, 1.157, v));
          p[1] += .005;
          return p;
        });
      }
      addFront(trim, car, width);
    } else {
      if (sedan) {
        for (const s of sides) {
          body.patch(smoke, 1, 16, (u, v) => {
            const p = deck(s * (.709 + .009 * u + .061 * v), mix(-l, -1.408, v));
            p[1] += .004;
            return p;
          });
        }
      }
      addTail(trim, car, width);
    }
    addApron(body, trim, car, face, end, width);

    // A mountain crest in a milled oval boss.
    if (front || sedan || suv) {
      const y = front ? (sedan ? .089 : suv ? .221 : .313) : (sedan ? .337 : .565);
      round(nickel, 0, y, .064, .04, .043, .005);
      round(smoke, 0, y, .056, .032, .049, .004);
      for (const s of sides) bar(nickel, s * .039, s * .049, y - .01, .008, .055, 0, 0, 0, -.002);
      bar(nickel, -.037, -.024, y - .013, .028, .057, 0, .023);
      bar(nickel, -.014, -.001, y + .006, .009, .057, 0, .006);
      bar(nickel, .018, .032, y - .013, .028, .057, 0, -.021);
    }

    // Mount the flat enamel plate on a bevelled frame. Project lettering
    // in the reading direction of each end of the car.
    const y = front ? (sedan ? -.103 : .023) : .004;
    if (!front) {
      bar(graphite, -.273, .273, .108, .037, .021, 0, .027, -.054, .009);
      for (const s of sides) bar([.839, .833, .68, 7], .113 * s, .171 * s, .109, .011, .027);
    }
    bar(recess, -.252, .252, y - .088, .177, .035);
    bar(satin, -.235, .235, y - .08, .16, .043);
    bar([.041, .193, .56, 7], -.225, .225, y - .069, .138, .049);
    const ink: Finish = [.927, .941, .91, 7];
    for (const [x, dy, dx, h] of [
      [-.156, -.043, .014, .086], [-.156, .03, .062, .013], [-.156, -.005, .048, .013],
      [-.054, -.043, .014, .086], [-.084, -.043, .03, .013], [-.084, -.043, .013, .03],
      [-.008, -.008, .016, .016], [.039, -.043, .014, .086], [.085, -.043, .014, .086],
      [.053, -.043, .032, .013], [.053, .03, .032, .013], [.118, .03, .062, .013],
    ]) bar(ink, end * x, end * (x + dx), y + dy, h, .054);
    bar(ink, .131 * end, .145 * end, y - .043, .073, .054, 0, .035 * end);
    for (const s of sides) {
      round(graphite, .199 * s, y + .033, .011, .011, .055);
      round(nickel, .199 * s, y + .033, .007, .007, .057);
    }
  }
}

function addFront({ panel, round }: Trim, car: CarSpec, width: number) {
  const sedan = car.id === "sedan", suv = car.id === "suv";
  if (sedan) {
    // Two low swept intakes separated by a painted bumper spar.
    const grilleTop = panel(grille, -.326, .326, .038, .081, .014, 0, -.11, .22, -.031);
    grilleTop(nickel, 0, 1, .859, 1, .012);
    grilleTop(graphite, .06, .94, .315, .405, .006);
    const intake = panel(grille, -.48, .48, -.219, .174, .013, 0, .076, -.152, .016);
    for (const v of [.23, .477, .725]) intake(smoke, .017, .983, v, v + .061, .009);
  } else if (suv) {
    // Broad shield grille and separate upper and lower lamp pods.
    const shield = panel(satin, -.394, .394, -.067, .387, .011, 0, -.072, .144, -.017);
    shield(grille, .018, .982, .06, .934, .007);
    for (let i = 0; i <= 12; ++i) {
      const u = .045 + .91 * i / 12;
      shield(graphite, u - .014, u + .014, .06, .945, .013);
      shield(nickel, u - .012, u - .006, .063, .942, .017);
    }
    shield(nickel, .011, .989, .961, 1, .016);
    panel(smoke, -.368, .368, .335, .015, .013, 0, 0, 0, -.014);
  } else {
    // Thick horizontal rails and three amber marker lamps.
    const grilleTop = panel(graphite, -.487, .487, .099, .402, .013, 0, -.024, .048);
    grilleTop(grille, .025, .975, .052, .929, .009);
    grilleTop(smoke, .024, .976, .389, .677, .018);
    for (const y of [.107, .716]) {
      grilleTop(satin, .024, .976, y, y + .094, .016);
      grilleTop(alloy, .024, .976, y + .075, y + .096, .022);
    }
    for (const i of [-1, 0, 1]) panel(amber, i * .104 - .029, i * .104 + .029, .449, .026, .032);
  }
  const lensCap = (x: number, y: number, r: number) => {
    round(alloy, x, y, r, r, .034);
    round(glass, x, y, r * .829, r * .829, .038, .017);
    round([.445, .506, .586, 7], x, y, r * .479, r * .479, .057, .006);
  };
  for (const s of sides) {
    if (sedan) {
      const lamp = panel(recess, .338 * s, width * s, .001, .088, .016, .074, .053 * s, -.053 * s, -.015);
      lamp(glass, .037, .973, .092, .899, .008);
      lamp(running, .062, .941, .802, .954, .014);
      lamp(running, .112, .428, .093, .209, .017, .041);
      lensCap(.557 * s, .062, .033);
      lensCap(.659 * s, .078, .026);
      const vent = panel(smoke, s * .486, s * .719, -.214, .142, .014, .043, .057 * s, -.042 * s);
      vent(grille, .069, .927, .096, .909, .006);
      vent(satin, .081, .95, .664, .79, .013);
      vent(running, .118, .894, .479, .59, .015);
    } else if (suv) {
      const brow = panel(smoke, s * .464, s * width, .285, .067, .017, .015, .018 * s, -.018 * s);
      brow(running, .051, .937, .267, .757, .009);
      const main = panel(carbon, s * .508, s * .773, .015, .221, .014, .031, .025 * s, -.018 * s);
      main(glass, .055, .94, .079, .934, .008);
      main(nickel, .044, .076, .055, .92, .012);
      main(running, .151, .916, .121, .183, .015);
      lensCap(.617 * s, .144, .058);
      lensCap(.714 * s, .162, .035);
    } else {
      const pod = panel(smoke, s * .511, s * width, .156, .323, .014);
      pod(glass, .035, .941, .039, .94, .005);
      pod(running, .066, .794, .86, .939, .013);
      pod(running, .096, .779, .095, .161, .013);
      pod(running, .01, .076, .138, .905, .013);
      pod(amber, .834, .954, .153, .887, .016);
      for (const v of [.392, .48, .568]) pod(satin, .098, .797, v, v + .021, .013);
      lensCap(s * .635, .382, .045);
      lensCap(s * .635, .251, .039);
    }
  }
}

function addTail({ panel, round }: Trim, car: CarSpec, width: number) {
  if (car.id === "sedan") {
    panel(satin, -.309, .309, .263, .016, .019, 0, 0, 0, -.017);
    panel(smoke, -.508, .508, .167, .008, .008, 0, 0, 0, -.026);
    for (const s of sides) {
      panel(smoke, s * .534, s * .543, .358, .142, .008, 0, .016 * s);
      panel(smoke, s * .496, s * .507, .164, .11, .007, 0, .041 * s);
      const light = panel(recess, s * .264, s * width, .175, .137, .014, .092, .028 * s, -.028 * s, -.013);
      light(lens, .017, .987, .045, .953, .007);
      light(tail, .056, .915, .701, .879, .015);
      light(tail, .877, .94, .226, .764, .016);
      light(reverse, .075, .334, .213, .412, .011);
      for (let i = 0; i < 5; ++i) {
        const u = .379 + .098 * i;
        light(tail, u, u + .062, .146, .433, .013, .118);
      }
      light(smoke, .534, .552, 0, 1, .021);
    }
  } else if (car.id === "suv") {
    const garnish = panel(smoke, -.624, .624, .282, .183, .013, 0, 0, 0, -.043);
    garnish(lens, .023, .977, .295, .868, .006);
    garnish([.47, .023, .027, 4], .033, .967, .656, .792, .012);
    garnish(satin, .032, .968, .108, .19, .013);
    panel(smoke, -.548, .548, -.088, .009, .008, 0, 0, 0, -.013);
    for (const s of sides) {
      panel(smoke, s * .544, s * .554, -.089, .381, .007, 0, s * .041);
      panel(smoke, s * .586, s * .595, .435, .204, .007, 0, s * -.021);
      const light = panel(recess, s * .584, s * width, .239, .24, .016, .037, .014 * s, -.014 * s);
      light(lens, .018, .98, .048, .946, .006);
      light(tail, .051, .907, .731, .848, .015);
      light(tail, .822, .908, .143, .757, .015);
      light(reverse, .058, .435, .134, .24, .015);
      for (let i = 0; i < 4; ++i) {
        const u = .133 + .16 * i;
        light(tail, u, u + .106, .347, .626, .012);
      }
      light(smoke, .144, .175, .003, .998, .024);
      panel(graphite, s * .325, s * .479, .174, .031, .013, .009);
    }
  } else {
    // Stepped tailgate with pressed ribs, a camera below the handle and
    // two vertically stacked light assemblies outside the hinges.
    panel(smoke, -.636, .636, .05, .013, .011);
    panel(graphite, -.7, .7, .664, .054, .015);
    panel(carbon, -.171, .171, .499, .114, .015);
    panel(recess, -.134, .134, .535, .062, .024);
    panel(alloy, -.124, .124, .568, .025, .032);
    round(satin, 0, .521, .011, .011, .03);
    round(recess, 0, .521, .006, .006, .032);
    const panelStrip = panel(graphite, -.589, .589, .236, .178, .018, 0, -.022, .044);
    panelStrip(smoke, .006, .994, .109, .893, .009);
    for (const i of [-2, -1, 0, 1, 2]) {
      const u = i * .069 + .472;
      panelStrip(satin, u, u + .052, .315, .656, .015);
    }
    for (const s of sides) {
      panel(recess, .639 * s, s * .651, .05, .681, .013, 0, s * .004);
      const light = panel(smoke, .662 * s, width * s, .082, .531, .018);
      light(lens, .05, .93, .034, .961, .007);
      light(tail, .132, .243, .08, .917, .017);
      light(tail, .243, .825, .863, .917, .017);
      light(tail, .243, .825, .08, .132, .017);
      light(reverse, .292, .823, .217, .353, .011);
      light(amber, .292, .823, .433, .514, .011);
      for (const v of [.59, .679, .766]) light(tail, .305, .816, v, v + .05, .015);
    }
  }
}

function addApron(body: Coachwork, { panel, round }: Trim, car: CarSpec, face: Face, end: number, width: number) {
  const sedan = car.id === "sedan", pickup = car.id === "pickup", front = end > 0;
  const sill = sedan ? -.302 : pickup ? -.196 : -.237;
  const h = sedan ? .072 : pickup ? .163 : .127;
  const trim = panel(carbon, -width, width, sill, h, .012, 0, 0, 0, sedan ? -.009 : .024);
  trim(smoke, .004, .996, .067, .295, .006);
  if (sedan) {
    trim(graphite, .251, .749, .207, .562, .014);
  } else {
    const plate = panel(satin, -.347, .347, sill - .014, .11, .03, 0, -.097, .194);
    for (const u of [.068, .191, .314, .437, .56, .683, .806]) plate(graphite, u, u + .046, .148, .796, .007);
  }
  for (const s of sides) {
    if (front && pickup) {
      const light = panel(smoke, s * .539, s * .78, -.041, .151, .018, .029, -.044 * s);
      light(grille, .062, .931, .128, .863, .009);
      light(running, .197, .823, .524, .699, .017);
      const x = s * .526, z = face(1, x, -.123, .071)[2];
      body.ring([.749, .158, .056, 3], x, -.137, z, .029, .049, -.009);
      body.ring(graphite, x, -.137, z - .009, .049, .048, -.067);
    }
    if (!front) {
      const y = sedan ? -.151 : pickup ? -.071 : -.052;
      const bezel = panel(smoke, .461 * s, .746 * s, y, .062, .024, .029, .033 * s);
      bezel(lens, .1, .936, .215, .777, .006);
      bezel([.55, .038, .028, 7], .156, .89, .441, .66, .011);
      for (const d of [.391, .683]) {
        round(graphite, d * s, .055, .014, .014, .014);
        round(carbon, d * s, .055, .011, .011, .018);
      }
      if (sedan || s === 1) {
        const x = s * .544, y = sill + .046, z = face(end, x, y, .079)[2];
        body.ring(graphite, x, y, z, .056, .064, .099);
        body.ring(nickel, x, y, z - .007, .044, .056, .007);
        body.ring(carbon, x, y, z - .007, .044, .041, .054);
        body.ring(recess, x, y, z + .047, 0, .041);
      }
    }
  }
}
