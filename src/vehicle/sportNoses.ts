import type { CarSpec } from "./cars";
import { alloy, carbon, Coachwork, glass, grille, mix, recess, running, type Finish, type Point } from "./coachwork";

// Local coordinates follow either the nose or the bonnet. Depth is measured
// outwards from the paint so the bezels and their inserts share a contour.
type Surface = (u: number, v: number, depth: number) => Point;
const gunmetal: Finish = [.226, .242, .268, 3];
const crystal: Finish = [.442, .596, .745, 3];
const amber: Finish = [.97, .366, .048, 5];

// Continue modelling in the opening with a unit square. This keeps the
// adjoining edges coincident even when a duct tapers across a curved panel.
function frame(body: Coachwork, surface: Surface, finish: Finish, depth: number, inset: number, height: number): Surface {
  for (const edge of [0, 1]) {
    body.patch(finish, 12, 1, (u, v) => surface(mix(u, .5, 2 * inset * v), mix(edge, .5, 2 * inset * v), depth + height * v));
    body.patch(finish, 6, 1, (u, v) => surface(mix(edge, .5, 2 * inset * v), mix(u, .5, 2 * inset * v), depth + height * v));
  }
  return (u,v,h) => surface(mix(u,.5,2*inset), mix(v,.5,2*inset), h);
}

// The projector sits at the back of a bevelled cup, with a convex blue lens.
function projector(body: Coachwork, surface: Surface, u: number, v: number, rx: number, ry: number, depth: number) {
  function band(mat: Finish, inner: number, outer: number, from: number, to: number) {
    body.patch(mat, 16, 1, (a, b) => {
      const angle = 2 * Math.PI * a;
      const r = mix(inner, outer, b);
      return surface(u + rx*r*Math.cos(angle), v + ry*r*Math.sin(angle), depth + .48*mix(from, to, b));
    });
  }
  band(gunmetal, 1, .88, -.006, .013);
  band(alloy, .88, .71, .013, .011);
  band(carbon, .71, .55, .011, .005);
  band(glass, .55, .36, .005, .016);
  band(crystal, .36, 0, .016, .019);
}

function apexLight(body: Coachwork, hood: Surface, paint: Finish) {
  // A double rolled rim around the oval lens, with four short light guides.
  const oval: Surface = (u, v, h) => {
    const p = hood(.732 + .157*u + .021*v, .26 + .183*v, h);
    // The four-point lamp faces forwards more steeply than the fender.
    const t = Math.max(0, Math.min(1, (1.46 - u*u - v*v) / .46));
    p[1] = mix(p[1], .282 + .092*v - .007*u + h, t*t*(3-2*t));
    return p;
  };
  function ring(mat: Finish, r0: number, r1: number, h0: number, h1: number, rows = 1) {
    body.patch(mat, 36, rows, (u, v) => {
      const a = u * Math.PI * 2;
      const radius = mix(r0, r1, v);
      return oval(radius*Math.cos(a), radius*Math.sin(a), mix(h0, h1, v));
    });
  }
  ring(paint, 1.21, 1, -.006, .003, 4);
  ring(carbon, 1, .935, .003, .006);
  ring(alloy, .935, .89, .006, .009);
  ring(glass, .89, .814, .009, .012);
  ring(recess, .814, .61, .012, .014);
  ring(gunmetal, .61, .54, .014, .016);
  ring(glass, .54, .36, .016, .017);
  ring(recess, .36, 0, .017, .018);
  projector(body, oval, 0, 0, .415, .372, .018);
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    body.patch(running, 6, 1, (u,v) => {
      const a = .457+.611*u;
      return oval(x*Math.cos(a)*(.616+.142*v), y*Math.sin(a)*(.616+.142*v), .017);
    });
  }
}

function retroLight(body: Coachwork, hood: Surface, paint: Finish) {
  const lid: Surface = (u, v, h) => hood(.564 + .347*u + .014*v, .302 + .211*v + .009*u, h);
  const seal = frame(body, lid, recess, -.004, .036, .016);
  const panel = frame(body, seal, carbon, .012, .027, -.003);
  body.patch(paint, 12, 6, (u,v) => panel(u,v,.009));
  const lamp: Surface = (u, v, h) => hood(.548 + .367*u, .071 + .192*v + .026*u, h + .027*v);
  const lens = frame(body, lamp, carbon, -.039, .058, .05);
  body.patch(glass, 12, 6, (u,v) => lens(u,v,.011));
  for (const x of [.26, .609]) projector(body, lamp, x, .5, .164, .307, .016);
  body.patch(amber, 3, 2, (u,v) => lamp(.81+.105*u, .124+.74*v, .017));
  body.patch([1, .91, .683, 5], 7, 1, (u,v) => lamp(.099+.653*u, .101+.066*v, .016));
}

function stradaLight(body: Coachwork, hood: Surface) {
  const lamp: Surface = (u,v,h) => hood(.495 + .414*u + .022*v, .069+.217*u+(.108+.17*u)*v, h + .024*v);
  const lens = frame(body, lamp, carbon, -.037, .073, .053);
  body.patch(glass, 12, 6, (u,v) => lens(u,v,.016));
  // Staggered light blades sweep around the pair of recessed lenses.
  for (const x of [.494,.727]) projector(body, lamp, x, .55, .106, .191, .019);
  body.patch(running, 9, 1, (u,v) => lamp(.104+.783*u, .144+.095*v, .025));
  body.patch(running, 2, 5, (u,v) => lamp(.838+.049*u, .239+.573*v, .025));
  body.patch(running, 5, 1, (u,v) => lamp(.104+.252*u, .239+.468*u+.102*v, .025));
}

export function addNose(
  body: Coachwork, car: CarSpec, bend: number, width: number, top: (x: number, z: number) => Point,
): void {
  const apex = car.id === "apex-rs";
  const retro = car.id === "retro-wedge";
  const length = car.chassisHalf.z;
  const paint: Finish = [car.bodyColor.r, car.bodyColor.g, car.bodyColor.b, 1];
  const front: Surface = (x,y,h) => [x, y, length - bend*(x/width)**4 + h];

  // A continuous undertray turns up at both corners. Its front edge is a
  // shallow bow on the coupe and a pronounced double point on the V10.
  const lip: Surface = (u, v, h) => {
    const f = Math.abs(2*u-1);
    const x = (2*u-1)*(width + (retro ? .042 : .089));
    const point = retro || apex ? 0 : .078 * Math.abs(1.54*f-1);
    const y = -.287 + .035*f**8 + h;
    return front(x, y, mix(-.296, .091 - point, v));
  };
  for (const h of [0, -.043]) body.patch(carbon, 36, 1, (u,v) => lip(u,v,h));
  body.patch(recess, 36, 1, (u,v) => lip(u,0,-.043*v));
  for (const side of [0, 1]) {
    body.patch(recess, 1, 1, (u,v) => lip(side,u,-.043*v));
    if (!retro) {
      const [x, y, z] = lip(side,1,0);
      const height = apex ? .102 : .071;
      body.fin(carbon, x, .012, [[y-.034,z-.318],[y+height,z-.269],[y+.033,z-.029],[y-.034,z]]);
      body.fin(gunmetal, x, .014, [[y+height-.015,z-.25],[y+height-.01,z-.25],[y+.028,z-.061]]);
    }
  }
  body.patch(recess, 36, 1, (u,v) => lip(u,1,-.043*v));
  body.patch(gunmetal, 36, 1, (u,v) => lip(u, .954+.046*v, .002));

  function intake(surface: Surface, rails: number) {
    const surround: Surface = (u,v,h) => surface((u-.5)/.89+.5, (v-.5)/.89+.5, h);
    frame(body, surround, paint, -.046, .055, .074);
    const inner = frame(body, surface, carbon, .028, .057, .009);
    const mesh = frame(body, inner, recess, .037, .063, -.02);
    body.patch(grille, 12, 6, (u,v) => mesh(u,v,.017));
    for (let i = 1; i <= rails; i++) {
      const y = i/(rails+1);
      body.patch(gunmetal, 10, 1, (u,v) => inner(.063+.874*u, y+.056*v, .032 - .013*v));
      body.patch(carbon, 10, 1, (u,v) => inner(.063+.874*u, y-.047*v, .032 - .015*v));
    }
  }

  const centralWidth = apex ? .371 : retro ? .465 : .326;
  intake((u,v,h) => front((2*u-1)*(centralWidth + (retro ? .039 : -.08)*v),
    -.272 + (retro ? .221 : .253)*v, h), retro ? 2 : 1);
  if (retro) {
    // Return the black rubbing strip around the corners to meet the doors.
    const trim = width+.03;
    body.patch(recess, 32, 1, (u,v) => front((2*u-1)*trim, .029+.032*v, .019));
    for (const side of [-1,1]) {
      body.patch(recess, 1, 1, (u,v) => front(side*trim, .029+.032*v, .019-.025*u));
    }
  }
  for (const s of [-1, 1]) {
    const hood: Surface = (x, d, lift) => {
      const p = top(s*x, length-d);
      p[1] += lift;
      return p;
    };
    // Two enamel ridges on a small metal lozenge form a mountain crest.
    const crest: Surface = (u,v,h) => hood((.009 + .053*v)*u, .09+.108*v, h);
    body.patch(alloy, 2, 4, (u,v) => crest(u,v,.009));
    body.patch(recess, 2, 4, (u,v) => crest(.85*u,.114+.79*v,.013));
    body.patch([.927,.639,.246,3], 2, 1, (u,v) => crest(.617*u,.677+.144*v-.274*u,.016));
    if (apex) apexLight(body, hood, paint);
    else if (retro) retroLight(body, hood, paint);
    else stradaLight(body, hood);

    const outlet: Surface = (u,v,h) => {
      if (apex) return hood(.046 + u*(.29+.097*v), .296+.431*v+.085*u, h);
      if (retro) return hood(.176+.161*u+.052*v, .561+.208*v, h);
      return hood(.11 + (.201+.111*v)*u, .228+.161*v+.218*u, h);
    };
    const vent = frame(body, outlet, carbon, -.008, .075, .021);
    body.patch(recess, 12, 6, (u,v) => vent(u,v,.013));
    const slots = apex ? 4 : 2;
    for (let i = 0; i < slots; i++) {
      const t = .096 + i*.82/slots;
      body.patch(carbon, 10, 1, (u,v) => outlet(.075+.85*u, t+.525*v/slots, .028-.017*v));
      body.patch(gunmetal, 10, 1, (u,v) => outlet(.075+.85*u, t, .012+.016*v));
    }

    if (retro) {
      intake((u,v,h) => front(s*(.56+.207*u), -.248+.166*v, h), 0);
      body.patch(carbon, 8, 1, (u,v) => front(s*(.549+.235*u), -.063+.072*v, .024));
      body.patch(amber, 6, 1, (u,v) => front(s*(.612+.156*u), -.052+.048*v, .027));
      body.patch(crystal, 3, 1, (u,v) => front(s*(.562+.045*u), -.052+.048*v, .027));
    } else {
      const duct: Surface = (u,v,h) => {
        const x = apex ? .403 - .037*v + (.361+.076*v)*u : .358 + .191*v + (.431-.147*v)*u;
        return front(s*x, -.266+.042*u + (.26-.033*u)*v, h);
      };
      intake(duct, apex ? 3 : 0);
      if (apex) {
        body.patch(recess, 10, 2, (u,v) => front(s*(.418+.36*u), .005+.018*u+.046*v, .021));
        body.patch(running, 10, 1, (u,v) => front(s*(.445+.308*u), .019+.015*u+.016*v, .026));
      } else {
        const blade: Surface = (u,v,h) => duct(.061+.112*u+.716*v, .045+.909*v, h);
        body.patch(paint, 2, 6, (u,v) => blade(u,v,.044));
        for (const edge of [0,1]) {
          body.patch(carbon, 1, 6, (u,v) => blade(edge,v,.044-.03*u));
        }
        body.patch(gunmetal, 1, 6, (u,v) => blade(.058+.157*u,v,.046));
      }
    }
  }
}
