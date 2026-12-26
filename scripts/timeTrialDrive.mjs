import assert from "node:assert/strict";
import { heading, pathDriver } from "./fengjieDrive.mjs";

const dt = 1 / 60;

function driver(course) {
  const { circuit, id } = course.info;
  const count = Math.ceil(course.length);
  const path = Array.from({ length: circuit ? count : count + 1 }, (_, i) => {
    const { x, z, half } = course.at(course.length * i / count);
    return { x, z, id, speed: half > 7 ? 42 : half > 4 ? 20 : 12 };
  });
  return pathDriver(path, { circuit, fast: !circuit });
}

// The driver knows the centreline but never reads the gates or changes
// the car's velocity or position. Only the production timer awards splits.
export async function verifyTimeTrials({ county, createVehicle, ctx, phys, car, onRoad, buildCourses, TrialRun }) {
  const courses = buildCourses(county.map);
  // Target a subset during tuning, e.g. --trials --course=ridge,fengli.
  const ids = process.argv.find(arg => arg.startsWith("--course="))?.slice("--course=".length).split(",");
  for (const id of ids ?? []) {
    assert.ok(courses.some(course => course.info.id === id), "Unknown course: " + id);
  }
  for (const course of courses) {
    if (ids && !ids.includes(course.info.id)) continue;
    const update = driver(course);
    const { road, s, yaw } = course.spawn;
    const initial = onRoad(road, s, yaw);
    county.reset(initial.position);
    const vehicle = createVehicle(ctx, phys, initial, car);
    const run = new TrialRun(course, car.id, initial.position);
    run.countdown = 0;
    const input = { throttle: 0, brake: 0, steer: 0, handbrake: false, reset: false };
    const { name } = course.info;
    let peak = 0, ticks = 0;
    try {
      while (!run.complete && ticks * dt < course.length / 5 + 10) {
        const { progress, speed, gap } = update(vehicle, input);
        const before = run.splits.length;
        phys.step(dt, fixed => vehicle.update(fixed, input));
        const p = vehicle.body.translation();
        run.advance(p, dt);
        vehicle.syncRender();
        ticks++;
        county.follow(p, ticks * dt, vehicle.body.linvel());
        peak = Math.max(peak, speed);
        assert.equal(vehicle.damage, 0, name + " impact at " + progress + " m");
        assert.ok(gap < 5, name + " left the road at " + progress + " m");
        if (!run.complete && ticks % 6 === 0) {
          const guide = run.guide(p, heading(vehicle.body));
          assert.equal(guide.warning, "", name + " false warning at " + progress + " m");
          assert.ok(Math.abs(guide.s - progress) < 5, name + " wrong route projection at " + progress + " m");
        }
        if (run.splits.length !== before) {
          const gate = course.gates[before];
          assert.equal(run.splits.length, before + 1, name + " skipped a gate");
          assert.ok(Math.abs(progress - gate.s) < 5, name + " counted the wrong gate at " + progress + " m");
          const split = run.splits[before];
          assert.ok(split > (run.splits[before - 1] ?? 0));
          const age = ticks * dt * 1000 - split;
          assert.ok(age >= -.5 && age <= 1000 * dt + .5, name + " invalid split");
        }
        if (ticks % 180 === 0) await new Promise(resolve => setImmediate(resolve));
      }
      assert.ok(run.complete, name + " missed gate " + (run.splits.length + 1));
      assert.equal(run.splits.length, course.gates.length);
      assert.equal(run.elapsed, run.splits.at(-1));
      console.log(name, car.label, Math.round(course.length), "m,", run.splits.length, "gates,",
        (run.elapsed / 1000).toFixed(3), "s, peak", (peak * 3.6).toFixed(1), "km/h");
    } finally {
      vehicle.dispose();
    }
  }
}
