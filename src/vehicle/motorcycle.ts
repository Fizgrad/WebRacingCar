import type { CarSpec } from "./cars";
import { alloy, carbon, Coachwork, glass, grille, lens, mix, recess, running, tail, type Finish, type Point } from "./coachwork";

const tau = 2 * Math.PI;
const steel: Finish = [.22, .236, .251, 3];
const titanium: Finish = [.52, .406, .298, 3];
const brass: Finish = [.91, .59, .205, 3];
const red: Finish = [.85, .082, .043, 0];
const ivory: Finish = [.91, .903, .843, 0];
const blue: Finish = [.069, .151, .286, 0];
const ink: Finish = [.022, .043, .092, 0];
const navy: Finish = [.037, .082, .163, 0];
const piping: Finish = [.426, .516, .56, 0];
const denim: Finish = [.067, .081, .124, 0];
const amber: Finish = [1, .394, .065, 5];

// Sections are [station, height, half width, half height, sideways offset].
// Stand the sections upright for the head, jacket and other vertical shapes.
type Section = [number, number, number, number, number?];
function loft(g: Coachwork, mat: Finish, rows: Section[], upright = false, power = .78, segments = 16) {
  const shape = (v: number) => Math.sign(v) * Math.abs(v) ** power;
  const section = (a: number, row: number, lift = 0): Point => {
    const [pos, mid, w, h, dx = 0] = rows[row];
    const x = dx + (w + lift) * shape(Math.sin(a));
    const high = mid + (h + lift) * shape(Math.cos(a));
    return upright ? [x, pos, high] : [x, high, pos];
  };
  g.patch(mat, segments, rows.length - 1, (u, v) => section(tau * u, Math.round(v * (rows.length - 1))));
  for (const row of [0, rows.length - 1]) {
    g.patch(mat, segments, 1, (u, v) => {
      if (v) return section(tau * u, row);
      const [pos, mid,,, x = 0] = rows[row];
      return upright ? [x, pos, mid] : [x, mid, pos];
    });
  }
  // Fractional stations let the contrasting leather and helmet trims
  // follow each panel's contours at a fixed clearance.
  return (angle: number, row: number, lift = 0): Point => {
    const i = Math.floor(row), t = row - i;
    const a = section(angle, i, lift);
    if (!t) return a;
    const b = section(angle, i + 1, lift);
    return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  };
}

/** Capped round tubes and tapered sleeves along any axle. */
function rod(g: Coachwork, mat: Finish, a: Point, b: Point, r: number, end = r, sides = 10) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz);
  const c = flat ? dz / flat : 1, s = flat ? dx / flat : 0;
  g.patch(mat, sides, 3, (u, v) => {
    const [x, y, z] = v < .5 ? a : b;
    const radius = v === 0 || v === 1 ? 0 : v < .5 ? r : end;
    const h = radius * Math.cos(tau * u), k = radius * Math.sin(tau * u) / len;
    return [x + h*c - k*s*dy, y + k*flat, z - h*s - k*c*dy];
  });
}

function oval(g: Coachwork, mat: Finish, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  g.patch(mat, 12, 7, (u, v) => {
    const t = Math.PI * v;
    return [x + rx * Math.sin(t) * Math.cos(tau*u), y + ry * Math.cos(t), z + rz * Math.sin(t) * Math.sin(tau*u)];
  });
}

/** Local X is the axle. Both sidewalls remain visible when banked. */
export function buildMotorcycleWheel(radius: number, rear: boolean): Coachwork {
  const g = new Coachwork(radius);
  const w = rear ? .096 : .06;
  const rubber: Finish = [.092, .089, .096, 12];
  const rim: Finish = [.127, .146, .17, 3];
  const radial = (x: number, r: number, a: number): Point => [x, r * Math.cos(a), r * Math.sin(a)];
  const band = (mat: Finish, x: number, r: number, x1: number, r1: number) =>
    g.patch(mat, 56, 1, (u, v) => radial(mix(x, x1, v), mix(r, r1, v), tau*u));
  // Rounded contact profile, open inner barrel, red rim tape.
  const tread = (a: number, b: number, lift = 0) =>
    radial((w+lift)*Math.sin(b), .235+(radius-.235+lift)*Math.cos(b), a);
  g.patch(rubber, 56, 16, (u, v) => tread(tau*u, (v-.5)*Math.PI));
  band(carbon, -.84*w, .195, .84*w, .195);
  band(steel, -.068, .042, .068, .042);
  for (const s of [-1, 1]) {
    const lip = s*w*.84;
    // Directional sipes curve with the tyre, staggered across the crown.
    for (let i = 0; i < 20; i++) {
      const a = tau*(i+.18*s)/20;
      g.patch(recess, 1, 6, (u, v) => tread(a+.12*v+.16*v*v+.031*u*(1-.76*v),
        s*(.21+.95*v), .0014));
      g.patch(recess, 1, 4, (u, v) => tread(a+.17+.202*v+.018*u, s*(.43+.74*v), .0017));
    }
    g.patch(carbon, 56, 2, (u, v) => tread(tau*u, s*(1.24+.32*v), .001));
    band(rubber, s*w, .235, lip, .214);
    band(rim, lip, .214, lip, .195);
    band(red, lip+s*.0015, .212, lip+s*.0015, .206);
    band(alloy, lip+s*.0015, .198, lip+s*.0015, .195);
    band(alloy, .068*s, .042, .068*s, 0);
    if (rear && s === 1) continue;
    const disc = (rear ? .056 : .048) * s;
    const outer = rear ? .115 : .157;
    band(steel, disc, outer-.044, disc, outer-.053);
    band(steel, disc, .059, disc, .035);
    band([.31, .306, .29, 11], disc, outer, disc, outer-.044);
    band(steel, disc, outer, disc-.007*s, outer);
    band(steel, disc-.007*s, outer, disc-.007*s, outer-.044);
    if (!rear) {
      for (let i=0; i<6; i++) {
        const a = tau*i/6;
        g.patch(steel, 2, 2, (u, v) => radial(disc, mix(.058, outer-.052, v), a+.36*(u+v)));
        g.patch(titanium, 1, 1, (u, v) => radial(disc+.0015*s, outer-.051+.01*v, a+.42+.19*u));
      }
    }
    for (let i = 0; i < 24; i++) {
      const a = tau*i/24;
      g.patch(recess, 1, 1, (u, v) => radial(disc + s*.0015, outer-.033+.026*v, a + u*.039 + .067*v));
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = tau*i/5;
    for (const fork of [-1, 1]) {
      const start = radial(0, .034, a), end = radial(0, .201, a + .18*fork + .09);
      rod(g, rim, start, end, .016, .009, 6);
    }
  }
  return g;
}

function drivetrain(g: Coachwork, paint: Finish) {
  // Slanted cylinder bank, radiator and wet sump.
  g.fin(carbon, 0, .31, [[-.21, -.156], [-.235, .154], [.132, .267], [.221, .07], [.126, -.123]]);
  g.fin(grille, 0, .337, [[.239, .298], [.222, .343], [.027, .29], [.044, .253]]);
  g.fin(steel, 0, .19, [[-.271, .092], [-.265, -.183], [-.132, -.201], [-.136, .126]]);
  for (const s of [-1, 1]) {
    // Tubular trellis continues up to the passenger saddle.
    const root: Point = [s*.147, -.052, -.158];
    const pivot: Point = [s*.128, .295, -.156];
    const neck: Point = [s*.084, .355, .428];
    rod(g, paint, root, pivot, .023);
    rod(g, paint, pivot, neck, .023);
    rod(g, paint, root, [s*.177, .251, .118], .024);
    rod(g, paint, [s*.177, .251, .118], neck, .022);
    rod(g, steel, root, [s*.093, .389, -.661], .019);
    rod(g, steel, pivot, [s*.093, .389, -.661], .019);
    rod(g, paint, [s*.148, .202, -.156], [s*.1, .316, -.572], .017);
    // Swingarm, axle nuts, rearset and engine covers.
    g.fin(steel, s*.118, .036, [[-.178, -.724], [-.115, -.745], [.024, -.278], [.005, -.115], [-.087, -.13]]);
    rod(g, alloy, [0, -.145, -.71], [s*.146, -.145, -.71], .024);
    rod(g, carbon, [.145*s, -.145, -.71], [.153*s, -.145, -.71], .015, .015, 6);
    rod(g, alloy, root, [s*.207, -.179, -.164], .02);
    rod(g, steel, [.164*s, -.179, -.164], [.27*s, -.179, -.164], .015);
    for (let i = 0; i < 5; i++) {
      const y = .057 + .027*i;
      g.fin(steel, s*.157, .019, [[y, .059], [y+.008, .059], [y+.008, .209], [y, .209]]);
    }
    const cover = (r: number, x: number, z: number, mat: Finish) =>
      rod(g, mat, [.144*s, -.061, z], [x*s, -.061, z], r, r*.91, 18);
    cover(.093, .183, -.083, steel);
    cover(.109, .193, .074, titanium);
    cover(.077, .197, .074, carbon);
    cover(.057, .2, .074, titanium);
    // Brake calipers remain fixed to their fork legs.
    g.fin([.65, .24, .07, 0], s*.065, .044, [[-.173, .57], [-.166, .625], [-.069, .647], [-.039, .602]]);
  }
  rearSuspension(g);
  for (const x of [-.063, .063]) {
    const elbow: Point = [x, -.143, .29];
    rod(g, titanium, [x, .119, .19], elbow, .032);
    rod(g, titanium, elbow, [x, -.202, .206], .032);
    rod(g, titanium, [x, -.202, .206], [-.085, -.251, -.211], .032);
  }
  g.fin(paint, 0, .309, [[-.26, .258], [-.137, .337], [-.207, -.142], [-.284, -.242], [-.294, .063]]);
  exhaust(g);
}

function rearSuspension(g: Coachwork) {
  const hub: Point = [0, -.145, -.71];
  // Webbed sprocket, lower return and guarded drive run.
  rod(g, steel, [.068, hub[1], hub[2]], [.093, hub[1], hub[2]], .101, .101, 28);
  const sprocket = (x: number, a: number, r: number): Point =>
    [x, hub[1]+r*Math.cos(a), hub[2]+r*Math.sin(a)];
  g.patch(titanium, 30, 1, (u, v) => sprocket(.095, tau*u, .079+.023*v));
  for (let i=0; i<7; i++) {
    const a = tau*i/7;
    g.patch(recess, 5, 1, (u, v) => sprocket(.095, a+.52*u+.17*v, .042+.033*v));
  }
  for (const s of [-1, 1]) {
    const link = (x: number, u: number, height: number): Point =>
      [x, mix(-.145+.101*s, -.046+.052*s, u)+height, mix(-.71, -.152, u)];
    g.patch(carbon, 1, 1, (u, v) => link(.102, u, (v-.5)*.024));
    for (let i=0; i<26; i++) {
      g.patch(titanium, 1, 1, (u, v) => link(.104, (i+u*.78)/26, (v-.5)*.015));
    }
    for (const h of [-.011, .011]) g.patch(steel, 1, 1, (u, v) => link(.092+.013*v, u, h));
  }
  g.patch(carbon, 16, 1, (u, v) => sprocket(.102, -Math.PI*u, .089+.022*v));
  g.patch(steel, 16, 1, (u, v) => sprocket(.092+.01*v, -Math.PI*u, .111));
  for (let i=0; i<15; i++) {
    g.patch(titanium, 1, 1, (u, v) => sprocket(.104, -Math.PI*(i+.75*u)/15, .092+.015*v));
  }
  g.fin(ink, .112, .034, [[-.027, -.713], [.03, -.406], [.054, -.204], [.015, -.196], [-.052, -.711]]);
  // The helical spring wraps around the central damper with a collar at each end.
  const shock = (y: number): Point => [0, y, -.365+.45*y];
  rod(g, steel, shock(-.035), shock(.29), .031);
  rod(g, alloy, shock(-.033), shock(.018), .056);
  rod(g, brass, shock(.253), shock(.277), .06);
  g.patch(red, 8, 112, (u, v) => {
    const a = tau*8*v, radius = .051+.008*Math.cos(tau*u), axial = .008*Math.sin(tau*u);
    const [, y, z] = shock(.014+.243*v);
    return [radius*Math.sin(a), y+.912*axial-.41*radius*Math.cos(a), z+.41*axial+.912*radius*Math.cos(a)];
  });
  // The rear hugger attaches to both swingarm spars.
  const hugger = (t: number, a: number, offset: number): Point => {
    const r = .357-.035*t*t+offset;
    return [.109*t, hub[1]+r*Math.cos(a), hub[2]+r*Math.sin(a)];
  };
  g.patch(carbon, 12, 18, (u, v) => hugger(2*u-1, -.3+1.82*v, 0));
  g.patch(steel, 12, 1, (u, v) => hugger(2*u-1, -.3, -.011*v));
  for (const s of [-1, 1]) {
    g.patch(recess, 18, 1, (u, v) => hugger(s, -.3+1.82*u, -(.016+.022*u)*v));
    g.fin(steel, .109*s, .018, [[.151, -.536], [.04, -.401], [-.083, -.391], [-.085, -.424]]);
  }
}

function exhaust(g: Coachwork) {
  // A brushed can, heat shield, seam bands and the rolled outlet lip.
  rod(g, titanium, [-.082, -.249, -.188], [-.182, -.196, -.419], .044, .063);
  const axis = (t: number): Point => [-.18-.021*t, -.201+.175*t, -.383-.352*t];
  const section = (a: number, t: number, r: number): Point => {
    const [x, y, z] = axis(t);
    return [x+r*Math.cos(a), y+r*.895*Math.sin(a), z+r*.445*Math.sin(a)];
  };
  const band = (mat: Finish, t: number, end: number, r: number, r1: number) =>
    g.patch(mat, 20, 1, (u, v) => section(tau*u, mix(t, end, v), mix(r, r1, v)));
  band(steel, 0, .17, .056, .084);
  band(carbon, .17, .79, .084, .074);
  band(alloy, .167, .218, .086, .085);
  band(alloy, .73, .786, .077, .076);
  band(titanium, .786, .93, .076, .061);
  band(steel, .93, .943, .061, .052);
  band(alloy, .943, .987, .052, .051);
  band(titanium, .987, 1, .051, .044);
  band(carbon, 1, .79, .044, .033);
  band(recess, .79, .79, .033, 0);
  g.patch(steel, 9, 5, (u, v) => section(1.98+1.63*u, .82-.58*v-.08*u, .079+.01*v));
  for (const t of [.274, .716]) {
    const [x, y, z] = section(2.94, t, .09);
    rod(g, alloy, [x+.015, y, z], [x-.002, y, z], .008, .008, 6);
  }
  rod(g, steel, [-.118, .113, -.435], [-.18, -.126, -.543], .011);
}

function tailUnit(g: Coachwork, paint: Finish) {
  // Stitch line on the pillion pad, undertray and tapered cowl.
  const seat = loft(g, carbon, [
    [-.678, .466, .093, .031], [-.598, .473, .119, .039], [-.491, .439, .129, .045],
    [-.397, .383, .135, .034], [-.284, .332, .133, .039], [-.146, .328, .121, .035], [-.062, .339, .113, .035],
  ]);
  const cowling = loft(g, paint, [
    [-.818, .454, .099, .038], [-.75, .448, .133, .053], [-.668, .432, .151, .063],
    [-.55, .39, .151, .071], [-.418, .34, .147, .055], [-.289, .28, .12, .041], [-.094, .252, .109, .049],
  ], false, .61, 22);
  g.patch(carbon, 12, 6, (u, v) => cowling(Math.PI+2.28*(u-.5), 6*v, .005));
  for (const s of [-1, 1]) {
    g.patch(piping, 1, 6, (u, v) => seat(s*(.86+.064*u), 6*v, .003));
    g.patch(ink, 3, 5, (u, v) => cowling(s*(1.46+.44*u+.18*v), .16+4*v, .004));
    g.patch(ivory, 1, 12, (u, v) => cowling(s*(1.53+.091*u+.13*v), .73+2.84*v, .007));
  }
  loft(g, recess, [[-.84, .446, .1, .035], [-.807, .454, .11, .041]], false, .58);
  loft(g, lens, [[-.849, .448, .096, .028], [-.834, .448, .101, .032]], false, .64);
  g.fin(carbon, 0, .066, [[.427, -.73], [.426, -.794], [.317, -.939], [.301, -.909]]);
  for (const s of [-1, 1]) {
    // Paired light guides and a separate row of diodes react to the brake.
    g.patch(tail, 6, 1, (u, v) => [s*(.012+.074*u), .427+.021*u+.012*v, -.851]);
    g.patch(tail, 6, 1, (u, v) => [s*(.009+.076*u), .455+.006*u+.007*v, -.851]);
    for (let i=0; i<4; i++) {
      g.patch([.63, .018, .022, 4], 1, 1, (u, v) =>
        [s*(.014+.014*i+.009*u), .442+.002*i+.005*v, -.852]);
    }
    rod(g, steel, [s*.039, .409, -.775], [s*.083, .313, -.923], .007);
    rod(g, carbon, [s*.024, .346, -.881], [s*.148, .354, -.891], .009);
    oval(g, carbon, .143*s, .354, -.893, .039, .018, .023);
    oval(g, amber, .143*s, .355, -.903, .034, .011, .017);
  }

  // Chamfered, double-rimmed plate and a separate lamp hood.
  const plate = (x: number, y: number, depth: number): Point => [-x, .254+y, -.956+.34*y-depth];
  const panel = (mat: Finish, w: number, h: number, d: number) => {
    g.patch(mat, 1, 3, (u, v) => {
      const corner = !v || v===1;
      const y = v<.5 ? -1 : 1;
      return plate((2*u-1)*(corner ? w-.008 : w), y*(corner ? h : h-.008), d);
    });
  };
  g.fin(carbon, 0, .202, [[.308, -.918], [.313, -.935], [.198, -.974], [.193, -.956]]);
  panel(recess, .112, .062, .002);
  panel([1, .768, .225, 7], .105, .056, .004);
  for (const s of [-1, 1]) {
    const [x, y, z] = plate(.083*s, .034, .007);
    g.ring(steel, x, y, z, .009, 0, -.001);
    g.ring(alloy, x, y, z-.002, .004, 0);
  }
  // Cut-corner digit and a raked seven echo the angular lamps.
  g.patch(recess, 12, 1, (u, v) => {
    const a = Math.PI*(2*u+1/12);
    const box = (n: number) => Math.sign(n)*Math.abs(n)**.35;
    return plate(-.032+(.014+.011*v)*box(Math.cos(a)), (.026+.012*v)*box(Math.sin(a)), .006);
  });
  g.patch(recess, 1, 1, (u, v) => plate(.008+.051*u, .025+.013*v, .006));
  g.patch(recess, 1, 1, (u, v) => plate(.013+.032*v+.014*u, -.038+.063*v, .006));
  g.fin(ink, 0, .09, [[.334, -.905], [.337, -.956], [.321, -.961], [.311, -.919]]);
  g.quad(running, plate(-.029, .061, .01), plate(.029, .061, .01), plate(.029, .065, .012), plate(-.029, .065, .012));
}

function cockpit(g: Coachwork, paint: Finish) {
  const tank = loft(g, paint, [
    [-.131, .309, .093, .041], [-.051, .35, .121, .061], [.068, .377, .151, .104],
    [.166, .411, .183, .118], [.222, .407, .199, .135], [.28, .406, .194, .133],
    [.321, .397, .186, .129], [.386, .391, .133, .081], [.421, .414, .088, .039],
  ], false, .78, 28);
  g.patch(ink, 6, 8, (u, v) => tank((u-.5)*.36, 8*v, .003));
  rod(g, alloy, [0, .529, .249], [0, .543, .249], .057, .053, 20);
  rod(g, carbon, [0, .54, .249], [0, .551, .249], .036, .036, 16);
  tailUnit(g, paint);
  for (const s of [-1, 1]) {
    // Raked inverted forks link the stationary front axle to the top clamp.
    const fork = (y: number): Point => [.107*s, y, .73 - .411*(y+.155)];
    rod(g, alloy, fork(-.155), fork(.487), .024);
    rod(g, carbon, fork(-.173), fork(-.056), .036);
    rod(g, brass, fork(.063), fork(.53), .032);
    rod(g, carbon, fork(.048), fork(.085), .035);
    rod(g, steel, fork(.088), fork(.102), .034);
    rod(g, carbon, fork(.221), fork(.259), .038);
    rod(g, steel, fork(.441), fork(.486), .038);
    rod(g, alloy, [0, -.155, .73], [s*.142, -.155, .73], .021);
    rod(g, carbon, [0, .49, .46], [.208*s, .571, .48], .022);
    rod(g, steel, [.208*s, .571, .48], [.379*s, .547, .406], .016);
    rod(g, recess, [.253*s, .566, .461], [.382*s, .548, .407], .021);
    rod(g, carbon, [.225*s, .572, .479], [.37*s, .569, .469], .008);
    rod(g, steel, [.21*s, .573, .487], [.304*s, .706, .522], .009);
    loft(g, carbon, [[.491, .711, .062, .031, .325*s], [.509, .712, .069, .038, .322*s],
      [.535, .713, .052, .03, .322*s], [.543, .709, .031, .016, .316*s]], false, .77);
    oval(g, glass, .324*s, .711, .496, .061, .032, .016);
    oval(g, carbon, s*.176, .43, .566, .039, .018, .017);
    oval(g, amber, s*.176, .43, .574, .033, .012, .017);
    rod(g, carbon, [.069*s, .432, .548], [.157*s, .43, .561], .012);
    // Front fender wraps over the crown and widens towards each fork.
    const fender = (u: number, v: number, h = 0): Point => {
      const a = mix(-1.13, .803-.17*u*u, v), r = .337-.025*u*u+h;
      return [.091*s*u, -.155+r*Math.cos(a), .73+r*Math.sin(a)];
    };
    g.patch(paint, 6, 20, fender);
    g.patch(carbon, 6, 1, (u, v) => fender(u, 1, -.008*v));
    g.patch(ink, 1, 9, (u, v) => fender(.49+.16*u, .52+.41*v, .002));
    g.patch(ivory, 1, 9, (u, v) => fender(.45+.048*u, .52+.41*v, .003));
    g.fin(paint, s*.089, .013, [[.103, .539], [.167, .709], [.146, .827], [-.063, .703], [.042, .639]]);
    g.fin(paint, s*.181, .045, [[.447, .219], [.35, .434], [.146, .338], [.253, .227], [.364, .148]]);
    g.fin(ink, s*.205, .003, [[.386, .249], [.344, .392], [.243, .329], [.298, .313]]);
    for (let i=0; i<3; i++) {
      const y = .27+.033*i, z = .323+.013*i;
      g.fin(steel, s*.208, .006, [[y, z], [y+.015, z+.012], [y+.032, z-.018-.019*i]]);
    }
    g.fin(ivory, s*.205, .003, [[.396, .239], [.357, .387], [.414, .243]]);
    g.patch(ink, 5, 7, (u, v) => tank(s*(1.17+.64*u-.49*v), 1.6+2.19*v, .004));
    g.patch(ivory, 2, 9, (u, v) => tank(s*(1.02+.096*u-.39*v), 1.68+3.2*v, .005));
  }
  rod(g, steel, [-.12, .492, .464], [.12, .492, .464], .033);
  // Angular headlight cowl, smoked flyscreen and twin light guides.
  loft(g, carbon, [[.453, .421, .122, .096], [.568, .415, .151, .145], [.632, .394, .129, .098], [.662, .377, .092, .069]]);
  const cowl = loft(g, glass, [[.537, .568, .089, .064], [.593, .531, .127, .081], [.637, .479, .141, .043],
    [.654, .455, .11, .016]], false, .73);
  const lamp = (x: number, y: number, lift = 0): Point => [x, y, .672-1.39*x*x-.15*(y-.381)+lift];
  for (const s of [-1, 1]) {
    g.patch(paint, 5, 4, (u, v) => cowl(s*(1.19+.81*u), .52+2.16*v, .005));
    g.patch(ink, 10, 5, (u, v) => lamp(s*u*(.058+.065*v), .316+.081*v+.057*u*v));
    g.patch(ink, 5, 1, (u, v) => lamp(s*(.058+.065*u), .316+.138*u, -.037*v));
    g.patch(ink, 5, 1, (u, v) => lamp(s*.058*u, .316, -.041*v));
    g.patch(running, 10, 2, (u, v) => lamp(s*(.024+.086*u), .399+.026*u+v*.012, .004));
    g.patch(running, 4, 2, (u, v) => lamp(s*(.102-.052*u+.01*v), .427-.097*u, .004));
    g.patch(steel, 4, 1, (u, v) => lamp(s*(.087-.043*u+.005*v), .393-.06*u, .004));
  }
  g.ring(recess, 0, .371, .669, .046, .041, .012);
  g.ring(alloy, 0, .371, .681, .041, .032, .004);
  g.ring(running, 0, .371, .685, .033, .026);
  g.ring(glass, 0, .371, .685, .026, .017, .003);
  g.ring(running, 0, .371, .688, .017, 0);
  g.fin(carbon, 0, .169, [[.512, .537], [.544, .487], [.614, .536], [.591, .565]]);
  g.quad([.122, .526, .624, 5], [-.07, .55, .488], [.07, .55, .488], [.07, .603, .525], [-.07, .603, .525]);
}

function helmet(g: Coachwork) {
  // At the jaw the shell sweeps forward, leaving room for the collar.
  const shell = loft(g, [.94, .935, .875, 1], [
    [.867, .292, .074, .091], [.884, .254, .107, .144], [.905, .224, .124, .178],
    [.934, .207, .137, .191], [.968, .195, .144, .188], [1.014, .193, .146, .182],
    [1.056, .19, .145, .175], [1.085, .184, .139, .163], [1.12, .183, .126, .145],
    [1.15, .18, .1, .116], [1.17, .175, .062, .076], [1.18, .174, .019, .027],
  ], true, .93, 36);
  const rim = (a: number, y: number, lift: number): Point =>
    shell(a, y + .68 * (1 - Math.cos(a)), lift);
  g.patch(ink, 36, 4, (u, v) => rim(u*tau, 2.28*v, .003));
  g.patch(red, 36, 1, (u, v) => rim(u*tau, 1.21 + .35*v, .0045));
  g.patch(recess, 36, 1, (u, v) => rim(u*tau, .63*v, .006));
  g.patch(steel, 12, 1, (u, v) => shell(.83*(u-.5), .92+.52*v, .007));
  g.patch(recess, 10, 1, (u, v) => shell(.66*(u-.5), 1+.33*v, .009));

  // Smoked curved shield, rubber gasket, brow and pivot screws.
  const shield = (u: number, v: number, inset: number, lift: number) => {
    const edge = Math.abs(u);
    const jaw = 3.83 + 1.06*edge**3;
    const brow = 6.92 - 1.4*edge**4;
    return shell(u*(1.509-inset), mix(jaw+inset, brow-inset, v), lift);
  };
  g.patch(recess, 32, 7, (u, v) => shield(2*u-1, v, 0, .0045));
  g.patch(glass, 32, 6, (u, v) => shield(2*u-1, v, .151, .009));
  g.patch(steel, 26, 1, (u, v) => shield(1.94*u-.97, .901+.033*v, .156, .011));
  for (const s of [-1, 1]) {
    rod(g, ink, [s*.135, 1.019, .219], [s*.154, 1.019, .219], .031, .029, 18);
    rod(g, steel, [s*.153, 1.019, .219], [s*.157, 1.019, .219], .021, .018, 16);
    rod(g, recess, [s*.156, 1.019, .219], [s*.159, 1.019, .219], .011, .011, 6);
    g.patch(ink, 10, 2, (u, v) => shell(s*(.092+.37*u), 7.24+.62*v+.23*u, .004+.004*v));
    g.patch(recess, 8, 1, (u, v) => shell(s*(.132+.28*u), 7.31+.25*v+.23*u, .009));
    // Split race stripe and swept side flash flow into the extractor.
    for (const [mat, a, w] of [[blue, .025, .247], [red, .32, .139]] as const) {
      g.patch(mat, 6, 7, (u, v) => shell(Math.PI+s*(a+w*u), 3.8+6.2*v, .003));
    }
    g.patch(navy, 14, 2, (u, v) => shell(s*(1.61+u), 4.11+1.34*u+.76*v, .004));
    g.patch(red, 14, 1, (u, v) => shell(s*(1.67+.96*u), 4.19+1.31*u+.175*v, .006));
    g.patch(ink, 8, 1, (u, v) => shell(s*(.73+.54*u), 2.4+.31*u+.19*v, .005));
  }
  // Rear spoiler and paired extractor vents sit above the narrow base.
  const spoiler = (u: number, v: number, lift: number): Point => {
    const t = Math.abs(u);
    const [x, y, z] = shell(Math.PI+u*1.21, 5.86+.51*t+v*(1.76-.9*t), .005);
    return [x, y, z-(.026*v+.004)*(1-t*t)+lift];
  };
  g.patch(navy, 32, 5, (u, v) => spoiler(2*u-1, v, 0));
  g.patch(ink, 32, 1, (u, v) => {
    const [x, y, z] = spoiler(2*u-1, 1, 0);
    return [x, y+.007*v, z+.048*v];
  });
  g.patch(ivory, 32, 1, (u, v) => spoiler(2*u-1, .89+.1*v, -.002));
  for (const s of [-1, 1]) {
    g.patch(recess, 10, 2, (u, v) => spoiler(s*(.09+.599*u), .2+.53*v, -.003));
    g.patch(steel, 9, 1, (u, v) => spoiler(s*(.14+.468*u), .29+.11*v, -.005));
  }
}

function jacket(g: Coachwork) {
  const shell = loft(g, blue, [
    [.439, -.199, .152, .139], [.471, -.198, .17, .147], [.51, -.18, .159, .15],
    [.546, -.161, .157, .146], [.598, -.139, .162, .149], [.651, -.106, .169, .161],
    [.708, -.068, .182, .17], [.754, -.021, .2, .181], [.813, .033, .213, .169],
    [.848, .054, .19, .153], [.874, .085, .156, .122], [.896, .108, .093, .087],
  ], true, .89, 32);
  const back = (a: number, y: number, lift = .005) => shell(Math.PI+a, y, lift);

  // Reinforced hem, waist tabs and a ribbed stretch insert at the lumbar.
  g.patch(ink, 32, 3, (u, v) => shell(tau*u, 1.04+1.24*v, .006));
  g.patch(navy, 32, 1, (u, v) => shell(tau*u, 1.4+.64*v, .008));
  for (let i=0; i<4; i++) {
    g.patch(navy, 12, 2, (u, v) => back(.97*(u-.5), 2.41+.284*i+.2*v+.2*Math.abs(u-.5),
      .005+.005*Math.sin(v*Math.PI)));
  }
  for (const s of [-1, 1]) {
    const edge = (v: number) => .72-.24*Math.sin(Math.PI*v)+.36*v;
    g.patch(navy, 10, 12, (u, v) => back(s*(edge(v)+.7*u), 2.4+5.8*v));
    g.patch(piping, 1, 12, (u, v) => back(s*(edge(v)+.039*u), 2.46+5.58*v, .007));
    g.patch(ink, 8, 2, (u, v) => back(s*(.72+.77*u), 1.37+.54*v, .011));
    g.patch(red, 6, 1, (u, v) => back(s*(.79+.23*u), 1.44+.41*v, .013));
    // Leather yoke, contrast insert and reflective piping trace a single V.
    for (const [mat, row, height] of [[ink, 5.87, 1.54], [red, 6.04, .303], [ivory, 6.48, .76]] as const) {
      g.patch(mat, 14, 3, (u, v) => back(s*1.17*u, row+1.54*u**1.33+height*v, mat === ink ? .007 : .01));
    }
    g.patch(navy, 8, 3, (u, v) => shell(s*(.075+u*.86), 5.46+1.63*u+1.74*v, .004));
    g.patch(ivory, 8, 2, (u, v) => shell(s*(.101+u*.772), 6.56+1.5*u+.33*v, .006));
    g.patch(ink, 3, 17, (u, v) => shell(s*.054*u, 1.13+9.16*v, .008));
  }
  // Tapered spine protection and rear collar guard.
  g.patch(navy, 10, 8, (u, v) => back((u-.5)*(.64-.24*v), 3.56+2.22*v, .005+.01*Math.sin(u*Math.PI)));
  g.patch(piping, 1, 4, (u, v) => back((u-.5)*.029, 3.84+1.37*v, .018));
  g.patch(navy, 18, 4, (u, v) => back((u-.5)*1.22, 8.11+1.25*v+.85*Math.abs(u-.5)));
  g.patch(red, 4, 2, (u, v) => back((u-.5)*.16, 8.28+.57*v, .008));
  rod(g, recess, [0, .835, .092], [0, .976, .179], .101, .087, 18);
  rod(g, ink, [0, .854, .096], [0, .911, .129], .119, .107, 18);
}

function sleeve(g: Coachwork, s: number) {
  // One tapered sleeve from the rounded shoulder down to the elbow.
  const arm = loft(g, blue, [
    [.501, .184, .044, .061, s*.301], [.525, .166, .063, .073, s*.299],
    [.56, .158, .068, .073, s*.295], [.625, .141, .069, .078, s*.28],
    [.67, .126, .071, .081, s*.263], [.724, .106, .081, .088, s*.241],
    [.785, .079, .088, .098, s*.213], [.832, .065, .079, .091, s*.19],
    [.858, .059, .059, .069, s*.173], [.865, .056, .024, .037, s*.153],
  ], true, .92, 20);
  g.patch(ink, 16, 4, (u, v) => arm(s*(.56+2.68*u), 5.91+2.03*v, .004));
  g.patch(navy, 14, 3, (u, v) => arm(s*(.79+2.21*u), 6.14+1.45*v, .007+.005*Math.sin(Math.PI*u)));
  for (const [mat, start, width] of [[ivory, 5.12, .596], [red, 4.67, .255]] as const) {
    g.patch(mat, 22, 2, (u, v) => arm(tau*u, start+width*v, .005));
  }
  g.patch(ink, 12, 4, (u, v) => arm(s*(.89+2.3*u), .21+3.19*v, .005));
  g.patch(carbon, 10, 4, (u, v) => arm(s*(1.05+1.88*u), .55+2.38*v, .007+.009*Math.sin(Math.PI*u)));
  g.patch(piping, 6, 1, (u, v) => arm(s*(1.39+1.15*u), 2.37+.47*u+.12*v, .019));
  const cuff = loft(g, navy, [
    [.145, .555, .062, .052, s*.296], [.217, .56, .069, .069, s*.303],
    [.285, .566, .064, .065, s*.313], [.345, .569, .058, .052, s*.317],
    [.41, .563, .049, .044, s*.317],
  ], false, .87, 16);
  g.patch(blue, 10, 4, (u, v) => cuff(s*(.2+1.51*u), .73+1.86*v, .004));
  g.patch(piping, 1, 5, (u, v) => cuff(s*(1.69+.071*u), .74+1.77*v, .006));
  g.patch(ink, 16, 4, (u, v) => cuff(tau*u, 2.49+1.45*v, .005));
  g.patch(red, 16, 1, (u, v) => cuff(tau*u, 2.77+.235*v, .0065));
  oval(g, recess, s*.316, .56, .43, .056, .048, .064);
  oval(g, carbon, s*.316, .591, .439, .048, .025, .037);
  for (let i=0; i<4; i++) {
    const x = s*(.281+i*.023);
    rod(g, carbon, [x, .576, .472], [x, .543, .465], .012, .01, 7);
  }
}

function leathers(g: Coachwork, s: number) {
  const hip: Point = [s*.124, .442, -.206], knee: Point = [s*.215, .233, .122];
  rod(g, denim, hip, knee, .106, .079, 16);
  oval(g, denim, ...hip, .103, .099, .112);
  oval(g, denim, ...knee, .079, .087, .089);
  oval(g, ink, s*.24, .215, .164, .061, .073, .055);
  oval(g, carbon, s*.258, .216, .176, .047, .051, .043);
  const boot = loft(g, denim, [
    [-.116, -.14, .061, .066, s*.203], [-.072, -.119, .061, .074, s*.204],
    [-.028, -.087, .058, .071, s*.204], [.028, -.044, .066, .08, s*.206],
    [.066, -.009, .069, .081, s*.207], [.099, .023, .07, .088, s*.208],
    [.153, .071, .072, .089, s*.21], [.205, .11, .076, .091, s*.214],
  ], true, .81, 16);
  g.patch(ink, 16, 6, (u, v) => boot(tau*u, .09+4.93*v, .004));
  g.patch(piping, 16, 1, (u, v) => boot(tau*u, 4.36+.29*v, .006));
  g.patch(carbon, 10, 4, (u, v) => boot(Math.PI+2.18*(u-.5), .71+3.45*v, .007));
  g.patch(red, 6, 1, (u, v) => boot(Math.PI+1.23*(u-.5), 1.4+.35*v, .01));
  const sole = loft(g, recess, [
    [-.213, -.117, .047, .045, s*.201], [-.185, -.101, .062, .065, s*.204],
    [-.115, -.112, .063, .056, s*.206], [-.026, -.121, .059, .038, s*.216],
    [.043, -.129, .065, .033, s*.223], [.079, -.137, .047, .026, s*.219],
  ], false, .59, 14);
  g.patch(carbon, 12, 5, (u, v) => sole(2.31+1.66*u, 5*v, .007));
  for (let i=0; i<3; i++) g.patch(steel, 7, 1, (u, v) => sole(1.43*(u-.5), 2.12+.275*i+.108*v, .004));
}

/** The entire rider stays separate from the crumple vertices. */
export function addRider(g: Coachwork) {
  oval(g, denim, 0, .436, -.22, .19, .101, .147);
  jacket(g);
  helmet(g);
  for (const s of [-1, 1]) {
    sleeve(g, s);
    leathers(g, s);
  }
}

/** The rider is appended after the last deformable panel. */
export function buildMotorcycle(car: CarSpec): Coachwork {
  const g = new Coachwork();
  const paint: Finish = [car.bodyColor.r, car.bodyColor.g, car.bodyColor.b, 1];
  cockpit(g, paint);
  g.closeShell();
  drivetrain(g, paint);
  return g;
}
