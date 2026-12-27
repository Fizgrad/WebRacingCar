import assert from "node:assert/strict";

// Independent of road generation. Work on the Float32 geometry actually sent to
// WebGL, including triangles within the same strip and across tile boundaries.
const cross = (a, b, c) => (b.x-a.x)*(c.z-a.z) - (b.z-a.z)*(c.x-a.x);
const area = poly => {
  let sum = 0;
  for (let i = 2; i < poly.length; i++) sum += cross(poly[0], poly[i-1], poly[i]);
  return .5*sum;
};
function sample({ a, b, c, determinant }, p, key) {
  return (a[key]*cross(b,c,p) + b[key]*cross(c,a,p) + c[key]*cross(a,b,p)) / determinant;
}

function clip(poly, distance) {
  if (!poly.length) return poly;
  const out = [];
  let a = poly.at(-1), da = distance(a);
  for (const b of poly) {
    const db = distance(b);
    if ((da > 0) !== (db > 0)) {
      const t = da/(da-db);
      out.push({ x: a.x+t*(b.x-a.x), z: a.z+t*(b.z-a.z) });
    }
    if (db > 0) out.push(b);
    a = b;
    da = db;
  }
  return out;
}

// UV3 controls the paint and shoulder blend. Fork guides and bridge finishes
// bypass the mask. A partially exposed line still counts, even at a polygon tip.
function marked(t, poly) {
  if (t.a.guide || t.a.deck) return area(poly);
  for (const key of ["start", "end"]) poly = clip(poly, p => sample(t,p,key) + .86);
  return area(poly);
}

function outside(p, q, t) {
  return cross(p,q,t.a) <= 0 && cross(p,q,t.b) <= 0 && cross(p,q,t.c) <= 0;
}
function separate({ a,b,c }, t) {
  return outside(a,b,t) || outside(b,c,t) || outside(c,a,t);
}

export function verifyJunctions({ map, scene }) {
  const buckets = new Map();
  const cell = v => Math.floor(v/12);
  const key = (x,z) => x*65536+z;
  let triangles = 0, overlaps = 0, visible = 0, probes = 0;
  const rampLines = [];
  const examples = [];
  function check(a, b) {
    if (separate(a,b) || separate(b,a)) return;
    let poly = [a.a, a.b, a.c];
    poly = clip(poly, p => cross(b.a,b.b,p));
    poly = clip(poly, p => cross(b.b,b.c,p));
    poly = clip(poly, p => cross(b.c,b.a,p));
    // Clip the *intersection* to a 1 cm height band. This catches two sloped
    // faces crossing mid-triangle without counting different bridge levels.
    const dy = p => sample(a,p,"y") - sample(b,p,"y");
    poly = clip(poly, p => .01-dy(p));
    poly = clip(poly, p => .01+dy(p));
    const epsilon = .0005; // m², exclude Float32 rounding at shared tile edges
    if (area(poly) < epsilon) return;
    const exposed = Math.max(marked(a,poly), marked(b,poly)) >= epsilon;
    overlaps++;
    if (exposed) visible++;
    if (examples.length < 6) {
      const { x, z } = poly[0];
      const road = map.nearest(x, z, 16, sample(a,poly[0],"y"))?.road;
      const kind = exposed ? "paint/verge" : "unmarked";
      examples.push(`${kind} near road ${road?.id} at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  }

  for (const mesh of scene.meshes) {
    if (mesh.name !== "fengjie.street") continue;
    const [pos, section, control, detail] = ["position", "uv2", "uv3", "uv4"].map(k => mesh.getVerticesData(k));
    const ids = mesh.getIndices(), origin = mesh.position;
    const points = Array.from({length: pos.length/3}, (_, i) => ({
      x: origin.x+pos[i*3], y: origin.y+pos[i*3+1], z: origin.z+pos[i*3+2],
      guide: section[i*2+1] < -.5, ink: Math.round(-section[i*2+1]),
      deck: detail[i*2] > 4.5, start: control[i*2], end: control[i*2+1],
    }));
    for (let i = 0; i < ids.length; i += 3) {
      let a = points[ids[i]], b = points[ids[i+1]], c = points[ids[i+2]];
      const det = cross(a,b,c);
      if (!det) continue;
      if (det < 0) [b,c] = [c,b];
      const x0 = Math.min(a.x,b.x,c.x), x1 = Math.max(a.x,b.x,c.x);
      const z0 = Math.min(a.z,b.z,c.z), z1 = Math.max(a.z,b.z,c.z);
      const t = { a, b, c, determinant: Math.abs(det), x0, x1, z0, z1, seen: 0 };
      if (a.ink >= 2) rampLines.push(t);
      triangles++;
      for (let x = cell(x0); x <= cell(x1); x++) for (let z = cell(z0); z <= cell(z1); z++) {
        const id = key(x,z);
        if (!buckets.has(id)) buckets.set(id, []);
        const bin = buckets.get(id);
        for (const u of bin) {
          if (u.seen === triangles || u.x1 <= x0 || u.x0 >= x1 || u.z1 <= z0 || u.z0 >= z1) continue;
          u.seen = triangles;
          check(t,u);
        }
        bin.push(t);
      }
    }
  }

  // A marking can be clear of every triangle but still be buried or
  // suspended over the wrong arm. Check the visible asphalt at corners
  // and inside every splitter and turn guide after clipping.
  const styles = new Set(), fork = new Set(), toll = new Set();
  const node = map.roads[171].points.at(-1), gate = map.toll.points.at(-1);
  for (const { a,b,c } of rampLines) {
    styles.add(a.ink);
    if (Math.hypot(a.x-node.x,a.z-node.z)<22) fork.add(a.ink);
    if (Math.hypot(a.x-gate.x,a.z-gate.z)<27) toll.add(a.ink);
    for (const p of [a,b,c,{ x:(a.x+b.x+c.x)/3, y:(a.y+b.y+c.y)/3, z:(a.z+b.z+c.z)/3 }]) {
      const onSurface = buckets.get(key(cell(p.x),cell(p.z)))?.some(t => {
        if (t.a.guide || cross(t.a,t.b,p) < -.0001 || cross(t.b,t.c,p) < -.0001 ||
            cross(t.c,t.a,p) < -.0001) return false;
        const lift = p.y - sample(t,p,"y");
        return lift > .01 && lift < .06;
      });
      assert.ok(onSurface, "misplaced ramp paint at " + p.x + ", " + p.z);
    }
  }
  assert.deepEqual(styles,new Set([2,3,4,5,6]),"missing road paint style");
  assert.deepEqual(fork,new Set([2,4,5]),"missing outside edges, broken edge or centre guide");
  assert.deepEqual(toll,new Set([2,3,6]),"missing stop bars, turnaround or blue ETC lanes");
  // The centre guide stays on the through road. Leave the spur mouth
  // free of forked yellow lines and the old striped triangular median.
  const main = map.roads[120], spur = map.roads[172];
  const inkNear = (p, ink) => rampLines.some(({a}) =>
    a.ink === ink && Math.hypot(a.x-p.x,a.z-p.z)<.85);
  for (const d of [3,6,9,12,14.6,16,18,20]) {
    const a = main.at(main.length-d), b = spur.at(d);
    assert.ok(inkNear(a,5), "gap in main road centre guide at " + d);
    assert.ok(!inkNear(b,5), "yellow line entering uphill spur at " + d);
    assert.ok(!inkNear({x:(a.x+b.x)/2,z:(a.z+b.z)/2},2), "white hook across fork at " + d);
  }

  // A missing arm also has zero overlap. Check the asphalt beneath both
  // lanes and the centre, independently on the upper and lower roads.
  for (const road of map.roads) {
    const steps = Math.ceil(road.length/2);
    for (let i = 0; i <= steps; i++) {
      const p = road.at(road.length*i/steps);
      for (const side of [-.7, 0, .7]) {
        const x = p.x + side*road.half*Math.cos(p.yaw), z = p.z - side*road.half*Math.sin(p.yaw);
        const q = { x,z };
        const found = buckets.get(key(cell(x),cell(z)))?.some(t => !t.a.guide &&
          cross(t.a,t.b,q) >= -.0001 && cross(t.b,t.c,q) >= -.0001 && cross(t.c,t.a,q) >= -.0001 &&
          Math.abs(sample(t,q,"y") - p.y - .06) < .5);
        assert.ok(found, "missing asphalt on road " + road.id + " at " + x.toFixed(2) + "," + z.toFixed(2));
        probes++;
      }
    }
  }
  console.log(triangles, "street triangles,", probes, "coverage probes,", overlaps, "overlaps,", visible, "with paint or verge");
  assert.equal(overlaps, 0, "conflicting road surfaces: " + examples.join(" / "));
}
