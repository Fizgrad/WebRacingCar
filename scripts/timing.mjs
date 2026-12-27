import assert from "node:assert/strict";
import { westCircuit } from "./fengjieDrive.mjs";

// Fast deterministic checks run even when the longer driving test is skipped.
export function verifyTiming({ map, buildCourses, TrialRun, crossingFraction, bestSplits, formatTime }) {
  const courses = buildCourses(map);
  const data = new Map();
  const records = { getItem: key => data.get(key), setItem: (key, value) => data.set(key,value) };
  assert.equal(courses.length, 14);
  assert.equal(new Set(courses.map(c => c.info.id)).size, courses.length);
  const across = courses.find(c => c.info.id === "cross-town");
  const tour = courses.find(c => c.info.id === "grand-tour");
  assert.equal(across.spawn.road, map.toll);
  assert.ok(across.length > 20000 && tour.length > 53000);
  const finish = across.gates.at(-1), depart = tour.points[0];
  assert.ok(Math.hypot(finish.x-depart.x,finish.z-depart.z) < .01 && Math.cos(finish.yaw-depart.yaw) < -.999,
    "long courses must meet at Baotaping facing opposite directions");
  const node = map.roads[172].points[0];
  const radius = p => Math.hypot(p.x-node.x,p.z-node.z);
  const apex = Math.min(...tour.points.map(radius));
  assert.ok(apex > 15 && apex < 19 && tour.gates.every(p => radius(p) > 23),
    "round the mountain hairpin on the asphalt and keep its turning area clear");
  assert.equal(formatTime(64123), "1:04.123");
  const covered = new Set();
  for (const course of courses) {
    const { points, gates, length, info } = course;
    if (info.id === "qingshui") {
      assert.deepEqual(westCircuit(map).edges, info.edges, "benchmark diverged from the Qingshui course");
      assert.equal(gates.length, 19);
      const gate = gates.at(-2);
      const deck = map.overpasses.find(r => r.name === "清水桥");
      const crossing = deck.at(deck.crossing);
      assert.equal(map.nearest(gate.x, gate.z, 2, "land")?.road.id, 199);
      assert.ok(Math.hypot(crossing.x - gate.x, crossing.z - gate.z) < 1 && crossing.y - gate.y > 6,
        "Qingshui return gate must be on Shicheng First Road under the deck");
    }
    // Reversing a previous route alone should not count as new road coverage.
    assert.ok(info.edges.some(edge => !covered.has(Math.abs(edge))), info.name + " repeats earlier roads");
    for (const edge of info.edges) {
      const road = map.roads[Math.abs(edge)];
      assert.ok(!road.oneWay || road.oneWay === (edge < 0 ? -1 : 1), info.name + " wrong way on " + edge);
      covered.add(road.id);
    }
    const { road, s, yaw } = course.spawn;
    const start = road.at(s);
    assert.ok(s >= 8 && s <= road.length - 8, info.name + " start would be clamped by onRoad()");
    assert.ok(Math.hypot(start.x-points[0].x, start.z-points[0].z) < .001);
    assert.ok(Math.cos(yaw - start.yaw) * (info.edges[0] < 0 ? -1 : 1) > .999);
    assert.equal(points[0].s, 0);
    assert.equal(gates.at(-1).s, length);
    if (course.info.circuit) {
      assert.equal(points[0].x, gates.at(-1).x);
      assert.equal(points[0].z, gates.at(-1).z);
    }
    for (let i = 1; i < points.length; ++i) {
      const a = points[i-1], b = points[i];
      assert.ok(b.s > a.s && Math.hypot(b.x-a.x,b.z-a.z) <= 5.01 && Math.abs(a.y-b.y) < 1);
    }
    for (const [i,g] of gates.entries()) {
      assert.ok(g.s - (gates[i-1]?.s ?? 0) > 80);
      const point = (v,u=0,h=0) => ({
        x: g.x + v*Math.sin(g.yaw) + u*Math.cos(g.yaw),
        z: g.z + v*Math.cos(g.yaw) - u*Math.sin(g.yaw), y: g.y+.6+h,
      });
      assert.ok(Math.abs(crossingFraction(point(-1),point(1),g) - .5) < .00001);
      assert.equal(crossingFraction(point(1),point(-1),g), undefined);
      for (const [u,h] of [[g.half+2,0],[0,-9],[0,9]]) {
        assert.equal(crossingFraction(point(-1,u,h),point(1,u,h),g),undefined);
      }
    }
    const play = (car, speed, store = records) => {
      const run = new TrialRun(course,car,points[0],store);
      run.advance(points[1],1);
      assert.equal(run.elapsed,0);
      run.countdown = 0;
      for (let s = 1; s < length; ++s) run.advance(course.at(s), 1/speed);
      // Run a full final step beyond the finish instead of clamping to
      // the last vertex. The clock must interpolate that partial second.
      const last = gates.at(-1), extra = Math.ceil(length)-length;
      run.advance({x:last.x+extra*Math.sin(last.yaw),z:last.z+extra*Math.cos(last.yaw),y:last.y},1/speed);
      assert.ok(run.complete,course.info.name);
      assert.ok(Math.abs(run.elapsed - 1000*length/speed) < 2, course.info.name + ' ' + run.elapsed);
      return run;
    };
    const missed = new TrialRun(course,"test",points[0],records);
    missed.countdown = 0;
    missed.advance(course.at(gates[0].s+5),1/60);
    assert.equal(missed.splits.length,0);
    assert.ok(missed.guide(course.at(gates[0].s+5),gates[0].yaw).warning);
    assert.ok(missed.guide(points[0],points[0].yaw+Math.PI).warning);
    assert.equal(bestSplits(course,"test",records),undefined);
    // Even a valid split list with a matching gate count must be isolated
    // when the route changes. Other courses keep using their original keys.
    const currentVersion = info.id === "qingshui" ? 3 : 1;
    const key = version => "fengjie.trial.v" + version + "." + info.id + ".test";
    const oldSplits = gates.map((_, i) => 1000 * (i + 1));
    for (let v = 1; v < currentVersion; ++v) {
      data.set(key(v), JSON.stringify(oldSplits));
      assert.equal(bestSplits(course, "test", records), undefined);
    }
    const first = play("test",20);
    assert.ok(first.record && first.saved);
    for (let v = 1; v < currentVersion; ++v) assert.deepEqual(JSON.parse(data.get(key(v))), oldSplits);
    assert.deepEqual(JSON.parse(data.get(key(currentVersion))), first.splits);
    assert.ok(!play("test",18).record);
    assert.deepEqual(bestSplits(course,"test",records), first.splits);
    assert.equal(bestSplits(course,"other",records),undefined);
    const faster = play("test",24);
    assert.deepEqual(faster.best, first.splits);
    assert.deepEqual(bestSplits(course,"test",records),faster.splits);
    const blocked = play("test",27,{ getItem: () => "{", setItem: () => { throw Error("blocked"); } });
    assert.ok(blocked.record && !blocked.saved);
  }
  console.log(courses.length, "courses across", covered.size, "roads passed timing, direction, height, missed gates and per-car bests");
}
