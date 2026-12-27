import { Quaternion, TransformNode, type InstancedMesh, type ShaderMaterial } from "../../babylon";
import { propKey } from "../../physics/breakables";
import { SceneryBodies, part } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import type { Vec2 } from "../../track/spline";
import { amber, slate, tile, zinc } from "../county/palette";
import { indexSamples } from "../nearby";
import { SceneryMesh, Finish, type Tint } from "../sceneryMesh";
import type { Fengjie } from "./land";
import type { Road } from "./network";

interface Edge extends Vec2 { y: number; nx: number; nz: number }
interface Panel extends Vec2 { y: number; yaw: number; pitch: number; length: number }
interface Range extends Vec2 { road: Road; begin: number; end: number; count: number }
interface Run {
  root: TransformNode;
  panels: Panel[];
  nodes: InstancedMesh[];
  bodies?: SceneryBodies;
}

function edge(road: Road, s: number, side: number): Edge {
  const p = road.at(s), a = road.at(s - 2), b = road.at(s + 2);
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const nx = side * (b.z - a.z) / length, nz = side * (a.x - b.x) / length;
  const offset = road.half + .92;
  return { x: p.x + offset * nx, z: p.z + offset * nz, y: p.y, nx, nz };
}

// Check the drop beyond the shoulder at several distances. A road can
// have another road underneath it, or a short ledge above a long drop.
function exposed(map: Fengjie, p: Edge) {
  for (const d of [4, 6, 9, 13, 18, 22, 25, 28]) {
    const x = p.x + p.nx * d, z = p.z + p.nz * d;
    const ground = map.ground(x, z, map.nearest(x, z, 38));
    // A small margin catches the start of a drop between two samples.
    if (p.y - ground > d * (.165 + .003 * d)) return true;
  }
  return false;
}

// Only the road intervals are indexed at startup. Look one post beyond
// each end when building a strip, so two adjacent strips always agree.
function ranges(map: Fengjie) {
  const list: Range[] = [];
  for (const road of map.roads) {
    if (road === map.toll || road.zone === "bridge" || road.zone === "roundabout") continue;
    const count = Math.ceil(road.length / 4);
    for (let begin = 0; begin < count; begin += 20) {
      const end = Math.min(begin + 20, count);
      const { x, z } = road.at((begin + end) * .5 * road.length / count);
      list.push({ x, z, road, begin, end, count });
    }
  }
  return list;
}

export function cliffRails(map: Fengjie, range?: Range): Panel[] {
  const rails: Panel[] = [];
  function add(a: Edge, b: Edge) {
    const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y;
    const span = Math.hypot(dx, dz);
    if (span < .75) return;
    // Check the entire chord, including the inside of hairpins. Leave
    // side streets and entrances open even where the two roads are skew.
    // Trim the last panel at an oblique intersection instead of losing
    // an entire four-metre length beside the mouth of a side street.
    const n = Math.ceil(span * 2);
    let first = -1, last = -1;
    for (let k = 0; k <= n; ++k) {
      const x = a.x + dx * k / n, z = a.z + dz * k / n;
      if (!map.allows(x, z, .28, .1) || map.plaza(x, z) || map.courtyard(x, z)
          || Math.hypot(x - map.gate.access.x, z - map.gate.access.z) < 15) {
        if (first >= 0) break;
        continue;
      }
      if (first < 0) first = k;
      last = k;
    }
    const midpoint = (first + last) / (2 * n), length = Math.hypot(span, dy) * (last - first) / n;
    if (length < .85) return;
    rails.push({
      x: a.x + midpoint * dx, z: a.z + midpoint * dz, y: a.y + midpoint * dy,
      yaw: Math.atan2(dx, dz), pitch: -Math.atan2(dy, span), length,
    });
  }
  for (const { road, begin, end: finish, count: n } of range ? [range] : ranges(map)) {
    const stride = road.length / n;
    const first = Math.max(0, begin - 1), last = Math.min(n, finish + 1);
    for (const side of [-1, 1]) {
      const posts = Array.from({ length: last - first + 1 }, (_, i) => edge(road, (i + first) * stride, side));
      const hazard = posts.map((p, i) => exposed(map, p) ||
        (i + first < n && exposed(map, edge(road, (i + first + .5) * stride, side))));
      // Extend the run through small gaps and protect the entry to each bend.
      for (let i = begin - first; i < finish - first; i++) {
        if (hazard[i - 1] || hazard[i] || hazard[i + 1] || hazard[i + 2]) add(posts[i], posts[i + 1]);
      }
    }
    for (const end of [road.points[0], road.points.at(-1)!]) {
      if (!map.deadEnds.has(end) || (end.s === 0 ? begin !== 0 : finish !== n)) continue;
      const { yaw } = road.at(end.s);
      const sign = end.s === 0 ? -1 : 1, nx = sign * Math.sin(yaw), nz = sign * Math.cos(yaw);
      const center = { x: end.x + nx*(road.half+.92), z: end.z + nz*(road.half+.92), y: end.y, nx, nz };
      if (!exposed(map, center)) continue;
      const p = (t: number) => ({ ...center, x: center.x + t*nz, z: center.z - t*nx });
      const count = Math.ceil(road.half / 2);
      for (let i = 0; i < count; i++) add(p(road.half*(2*i/count-1)), p(road.half*(2*(i+1)/count-1)));
    }
  }
  return rails;
}

// Local Z is scaled to the actual span. The intact section and its two
// breakaway halves share the same frame and the same post positions.
function metalwork(half: -1 | 0 | 1) {
  const g = new SceneryMesh();
  const middle = half * .25, length = half === 0 ? 1 : .5;
  // A folded W-beam with a galvanized edge. Local Z scales with the
  // road chord, so the seam of a broken section still aligns exactly.
  const silver: Tint = [.577,.623,.636,Finish.metal];
  const edge: Tint = [.341,.386,.41,Finish.metal];
  const sheet = [.032,.039,.078,.078,.035,.035,.078,.078,.039,.032];
  const heights = [.438,.464,.503,.553,.592,.619,.659,.709,.748,.774];
  for (const side of [-1,1]) {
    const a = middle-length/2, b = middle+length/2;
    for (let i=1;i<sheet.length;i++) {
      const u = side*sheet[i-1], v = side*sheet[i];
      const h = heights[i-1], k = heights[i];
      g.quad(silver,[u,h,a],[u,h,b],[v,k,b],[v,k,a],i===5 ? .59 : i===3||i===7 ? .86 : 1.);
    }
  }
  for (const y of [.438,.774]) g.box(edge,0,y,middle,.075,.018,length);
  for (const z of [-.25,.25]) {
    if (half && half*z<0) continue;
    g.box(zinc,0,.158,z,.118,.622,.032);
    g.box(edge,0,.024,z,.174,.135,.047);
    g.box(edge,0,.763,z,.125,.187,.036);
    for (const d of [-.009,.009]) g.box(zinc,0,.606,z+d,.103,.036,.009);
    for (const side of [-1,1]) {
      g.box(slate,side*.070,.807,z,.035,.147,.045);
      g.box(tile,side*.09,.81,z,.009,.124,.04);
      g.box(amber,side*.099,.81,z,.012,.083,.025);
    }
  }
  return g;
}

export function buildGuardrails(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie,
  material: ShaderMaterial, jobs: import("../streamQueue").StreamJobs) {
  const root = new TransformNode("fengjie.cliffs", ctx.scene);
  const prototype = (half: -1 | 0 | 1) => {
    const mesh = metalwork(half).mesh(ctx.scene, "guard.prototype." + half, material);
    mesh.parent = root;
    mesh.isVisible = false;
    mesh.addLODLevel(164, null);
    return mesh;
  };
  const solid = prototype(0), halves = [prototype(-1), prototype(1)];
  const displaced = new Set<string>();
  const sections = ranges(map);
  const nearby = indexSamples(sections);
  const live = new Map<number, Run | null>();

  function load(k: number, cell: Panel[], distance2: number) {
    if (!cell.length) {
      live.set(k, null);
      return;
    }
    const group = new TransformNode("guard.run", ctx.scene);
    group.parent = root;
    const nodes = cell.map(p => {
      const node = solid.createInstance("guard.panel");
      node.parent = group;
      node.position.set(p.x, p.y, p.z);
      node.rotationQuaternion = Quaternion.RotationYawPitchRoll(p.yaw, p.pitch, 0);
      node.scaling.z = p.length;
      node.freezeWorldMatrix();
      return node;
    });
    const run = { root: group, panels: cell, nodes };
    live.set(k, run);
    contacts(run, distance2);
  }

  function contacts(run: Run, distance2: number) {
    // At most 40 m of centreline on each side, 10 m of lateral offset
    // and 8 m between checks. Keep the contact margin through a U-turn.
    if (run.bodies ? distance2 <= 158 ** 2 : distance2 > 122 ** 2 && !displaced.size) return;
    // A broken run keeps its fragments until the entire strip leaves
    // the view. Returning from afar must also preserve the gap.
    const marked = displaced.size && run.panels.some(p => displaced.has(propKey("guard.panel", p)));
    if (run.bodies) {
      if (!marked) {
        run.bodies.dispose();
        run.bodies = undefined;
      }
      return;
    }
    if (distance2 > 122 ** 2 && !marked) return;
    const bodies = run.bodies = new SceneryBodies(phys, displaced);
    for (let i = 0; i < run.nodes.length; i++) {
      const node = run.nodes[i], length = run.panels[i].length, mass = 112 * length;
      // Short clearance between adjacent colliders lets a broken section
      // turn away without prying up every other panel along the bend.
      bodies.prop(node, [part(mass, .23, .78, length - .1, .445)], {
        releaseSpeed: 2.8,
        fracture: () => halves.map((piece, i) => {
          const fragment = piece.createInstance("guard.broken");
          fragment.parent = run.root;
          fragment.scaling.z = length;
          return { node: fragment, collider: part(mass / 2, .23, .78, length / 2 - .07, .445, 0, (i - .5) * length * .5) };
        }),
      });
    }
  }

  let lastX = Infinity, lastZ = Infinity;
  return {
    update({ x, z }: Vec2) {
      if ((x - lastX) ** 2 + (z - lastZ) ** 2 < 8 ** 2) return;
      jobs.clear();
      lastX = x;
      lastZ = z;
      for (const [k, run] of live) {
        const p = sections[k];
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d2 <= 246 ** 2) {
          if (run) contacts(run, d2);
          continue;
        }
        run?.bodies?.dispose();
        run?.root.dispose();
        live.delete(k);
      }
      for (const k of nearby({ x, z }, 221)) {
        if (live.has(k)) continue;
        const section = sections[k];
        const d = Math.hypot(section.x - x, section.z - z);
        const build = () => load(k, cliffRails(map, section), d*d);
        if (d <= (jobs.arriving ? 76 : 129)) build();
        else jobs.add(section, d - 50, build);
      }
    },
    reset() { displaced.clear(); },
    dispose() {
      for (const run of live.values()) run?.bodies?.dispose();
      live.clear();
      root.dispose(false, false);
    },
  };
}
