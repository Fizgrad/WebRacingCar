// Use the real vehicle, rigid body and fixed step without opening a browser.
import assert from "node:assert/strict";
import { createServer } from "vite";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";

const server = await createServer({
  configFile: false,
  appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
const load = (name) => server.ssrLoadModule("/src/" + name + ".ts");
const [{ Scene, Vector3 }, { createPhysicsWorld }, { createVehicle }, { CARS }, { Daylight }, { SceneryBodies }] = await Promise.all(
  ["babylon", "physics/world", "vehicle/vehicle", "vehicle/cars", "render/daylight", "physics/scenery"].map(load),
).finally(() => server.close());

const engine = new NullEngine();
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
const daylight = new Daylight();
const phys = await createPhysicsWorld();
const { world, rapier } = phys;
const floor = world.createRigidBody(rapier.RigidBodyDesc.fixed());
world.createCollider(rapier.ColliderDesc.cuboid(5000, 0.5, 16000).setTranslation(0, -0.5, 0), floor);
const spawn = { position: new Vector3(0, 0.52, 0), yaw: 0 };
const hz = 60;
const deg = 180 / Math.PI;
const results = [];
// Road vehicles have different ratios and several cannot reach 200 km/h.
// Keep the existing launch, drift and stopping criteria for the sports cars.
const streetTimes = {
  sedan: [9,12], suv: [6,8], pickup: [10,14],
  minibus: [28,33], truck: [29,38], motorcycle: [5,7],
};

// Public stock-car simulation values, see docs/vehicle-data.md. The sedan is
// interpolated by power-to-weight ratio. Heavy vehicles use class estimates.
// Order: 0–60 and 0–100 mph (s), 60–0 and 100–0 mph (m), top speed (km/h).
const references = {
  "apex-rs": [3.136, 7.061, 24.54, 54.44, 309.48],
  "retro-wedge": [3.683, null, 35.66, 87.20, 319.94],
  "v10-strada": [2.568, 5.587, 26.18, 59.80, 317.68],
  sedan: [10.089, 34.716, 47.76, 118.57, 185.16],
  suv: [6.519, 16.5, 36.61, 98.42, 244.30],
  pickup: [11, 37.017, 46.73, 117.47, 186.36],
  minibus: [26, null, 46, null, 118.13],
  truck: [27.216, null, 44.9, null, 125.05],
};
const measurements = [];
function verifyReference(car, vehicle, start, run) {
  const target = references[car.id];
  if (!target) return;
  const mph = 1.609344;
  const gas = { throttle: 1 };
  start();
  let ticks = 0;
  // Interpolate within the crossing step, using a single standing start.
  function split(speed) {
    const threshold = speed * mph;
    let last, current = vehicle.speedKmh();
    while (current < threshold && ticks < 60 * hz) {
      last = current;
      run(1, gas);
      current = vehicle.speedKmh();
      ticks++;
    }
    assert.ok(current >= threshold, car.label + " missed " + speed + " mph");
    return (ticks - (current - threshold)/(current - last)) / hz;
  }
  const sixty = split(60);
  const hundred = target[4] > 100*mph ? split(100) : null;
  run(140 * hz - ticks, gas);
  const before = vehicle.speedKmh();
  run(10 * hz, gas);
  const top = vehicle.speedKmh();
  assert.ok(Math.abs(before - top) < .6, car.label + " still accelerating");
  const stop = speed => {
    start(speed * mph);
    for (let tick = 0; tick < 8*hz && vehicle.body.linvel().z > .01; tick++) run(1, { brake: 1 });
    assert.ok(vehicle.speedKmh() < .4);
    return vehicle.body.translation().z;
  };
  const stops = [stop(60), hundred === null ? null : stop(100)];
  const actual = [sixty, hundred, ...stops, top];
  const labels = ["0–60 mph (s)", "0–100 mph (s)", "60–0 mph (m)", "100–0 mph (m)", "top (km/h)"];
  const tolerance = car.id === "sedan" ? [.5, 1, .6, 1, 2] : [.05, .1, .25, .5, 1.5];
  const row = { car: car.label };
  for (const [i, value] of actual.entries()) {
    if (target[i] !== null) {
      assert.ok(value !== null && Math.abs(value-target[i]) <= tolerance[i],
        car.label + " " + labels[i] + " " + value + " vs " + target[i]);
    }
    row[labels[i]] = value?.toFixed(i < 2 ? 3 : 2) ?? "—";
  }
  measurements.push(row);
}

function check(car) {
  const vehicle = createVehicle({ scene, daylight }, phys, spawn, car);
  const { body } = vehicle;
  function run(ticks, input = {}) {
    const state = { throttle: 0, steer: 0, brake: 0, handbrake: false, reset: false, ...input };
    let peak = 0;
    for (let i = 0; i < ticks; i++) {
      phys.step(1 / hz, (dt) => vehicle.update(dt, state));
      const vel = body.linvel();
      const q = body.rotation();
      const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
      const drift = Math.atan2(vel.x, vel.z) - yaw;
      if (vehicle.speedKmh() > 20) peak = Math.max(peak, Math.abs(Math.sin(drift)));
      assert.ok(vehicle.tireSlip >= 0 && vehicle.tireSlip <= 1);
    }
    return Math.asin(peak) * deg;
  }
  function start(kmh = 0) {
    vehicle.reset(spawn.position, 0);
    run(hz);
    body.setLinvel({ x: 0, y: 0, z: kmh / 3.6 }, true);
  }
  const gas = { throttle: 1 };
  const brake = { brake: 1 };
  verifyReference(car, vehicle, start, run);

  if (car.profile) {
    const bike = car.id === "motorcycle";
    const wheels = scene.meshes.filter(m => m.name.startsWith(car.id + ".wheel."));
    assert.equal(wheels.length, bike ? 2 : 4);
    assert.ok(Math.abs(body.mass() - car.mass) < .01);
    const shell = scene.getMeshByName(car.id + ".body");
    const [lo, hi] = streetTimes[car.id];
    start();
    assert.ok(Math.abs(body.translation().y - .46) < .01);
    let tick = 0;
    function accelerate(kmh) {
      while (vehicle.speedKmh() < kmh && tick < hi * hz) {
        run(1, gas);
        tick++;
        assert.equal(vehicle.groundedWheels, 15);
      }
      assert.ok(vehicle.speedKmh() >= kmh, car.label + " failed to reach " + kmh);
      return tick / hz;
    }
    const fifty = accelerate(50), hundred = accelerate(100);
    assert.ok(hundred >= lo && hundred <= hi, car.label + " launch");
    assert.ok(vehicle.gear >= 3 && Math.abs(body.translation().x) < .2);
    start(100);
    for (let i = 0; i < 5 * hz && body.linvel().z > 0; i++) run(1, brake);
    const distance = body.translation().z;
    assert.ok(body.linvel().z <= 0 && distance > 30 && distance < 53, car.label + " braking");
    run(hz, brake);
    assert.equal(vehicle.gear, -1);
    assert.ok(body.linvel().z < -.5 && body.linvel().z > (bike ? -1.65 : -10));
    let offset = 0;
    for (const steer of [1,-1]) {
      start(55);
      run(hz, { steer, throttle: .6 });
      vehicle.syncRender();
      offset = -body.translation().x * steer;
      assert.ok(offset > 3 && offset < 6 && vehicle.damage === 0, car.label + " turn");
      if (bike) {
        assert.ok(shell.rotation.z * steer > .25, "rider must bank into the turn");
        assert.ok(Math.abs(body.rotation().z) < .05, "bike balance");
        run(hz, gas);
        vehicle.syncRender();
        assert.ok(Math.abs(shell.rotation.z) < .03, "rider did not straighten");
      }
    }
    start();
    vehicle.syncRender();
    assert.equal(shell.rotation.z, 0);
    for (const wheel of wheels) assert.ok(Math.abs(wheel.position.x) < (bike ? .01 : 1));
    // A direct front hit should damage the body and leave the rider intact.
    const shape = () => Float32Array.from(shell.getVerticesData("position"));
    const before = shape();
    const wall = new SceneryBodies(phys);
    wall.box(0, 1.5, 7, 12, 4, .12);
    start(36);
    run(hz);
    vehicle.syncRender();
    assert.ok(vehicle.damage > .05, car.label + " wall contact");
    const after = shape();
    assert.notDeepEqual(after, before);
    if (bike) {
      for (let i = 0; i < before.length; i += 3) {
        if (before[i+1] > .9) assert.ok(before[i] === after[i] && before[i+1] === after[i+1] && before[i+2] === after[i+2]);
      }
    }
    wall.dispose();
    start();
    assert.deepEqual(shape(), before);
    assert.equal(vehicle.damage, 0);
    results.push({ car: car.label, "0–50 (s)": fifty.toFixed(2), "0–100 (s)": hundred.toFixed(2),
      "100–0 (m)": distance.toFixed(2), "1s at 55 (m)": offset.toFixed(2) });
    vehicle.dispose();
    return;
  }

  // Measure the same launch through all three splits. Low gears should
  // leave room for small pedal inputs on the county streets.
  start();
  run(hz / 2, { throttle: .5 });
  const halfDemand = vehicle.speedKmh();
  start();
  run(hz / 2, gas);
  const launch = vehicle.speedKmh();
  assert.ok(launch > 9 && launch < 18, car.label + " initial acceleration");
  assert.ok(halfDemand > .44 * launch && halfDemand < .54 * launch, car.label + " pedal response");
  let elapsed = hz / 2;
  function split(kmh) {
    while (vehicle.speedKmh() < kmh && elapsed < 13 * hz) {
      run(1, gas);
      elapsed++;
    }
    assert.ok(vehicle.speedKmh() >= kmh, car.label + " failed to reach " + kmh);
    return elapsed;
  }
  const fifty = split(50);
  const hundred = split(100);
  assert.equal(vehicle.gear, 2);
  const twoHundred = split(200);
  assert.ok(fifty > 1.2 * hz && fifty < 2 * hz);
  assert.ok(hundred > 2.6 * hz && hundred < 4 * hz);
  assert.ok(twoHundred > 8 * hz && twoHundred < 12 * hz);
  run(28 * hz - twoHundred, gas);
  assert.equal(vehicle.gear, car.gears.length);
  assert.ok(vehicle.speedKmh() > 250 && vehicle.speedKmh() < 360);
  assert.ok(Math.abs(body.translation().x) < 0.2);

  start(100);
  for (let i = 0; i < 4 * hz && body.linvel().z > 0; i++) run(1, brake);
  const distance = body.translation().z;
  assert.ok(distance > 25 && distance < 39);
  assert.equal(vehicle.gear, -1);
  run(hz, brake);
  assert.ok(body.linvel().z < -3 && body.linvel().z > -13);

  // Lift directly off the throttle and use the service brake, as on the
  // bridge approach. Include pedal response and weight transfer.
  start(200);
  run(6, gas);
  const brakingPoint = body.translation().z;
  for (let i = 0; i < 6 * hz && body.linvel().z > 0; i++) {
    run(1, brake);
    assert.equal(vehicle.groundedWheels, 15);
  }
  const highSpeedStop = body.translation().z - brakingPoint;
  assert.ok(body.linvel().z <= 0 && highSpeedStop > 72 && highSpeedStop < (car.id === "retro-wedge" ? 130 : 90), car.label + " high speed braking");

  start(10);
  run(hz * 6);
  assert.ok(vehicle.speedKmh() < 0.1 && body.linvel().z >= 0);
  assert.ok(body.translation().z > 1 && body.translation().z < 6);

  // A sustained corner should bite under power, without making a brief
  // high-speed correction (checked below) as strong as a lane change.
  start(100);
  const turnSlip = run(hz, { ...gas, steer: 1 });
  const offset = -body.translation().x;
  assert.ok(offset > 4.25 && offset < 6.5 && turnSlip < 9, car.label + " powered turn");
  start(100);
  run(hz, { ...gas, steer: -1 });
  assert.ok(Math.abs(body.translation().x - offset) < 0.05);

  start(200);
  run(7, { ...gas, steer: 1 });
  run(hz, gas);
  assert.ok(body.translation().x < -0.25 && body.translation().x > -1.8);
  assert.ok(Math.abs(body.angvel().y) < 0.015);
  start(120);
  const corner = run(hz, { ...brake, steer: -1 });
  assert.ok(corner < 10 && body.translation().x > 1);

  start(100);
  const entry = run(30, { ...gas, steer: -1, handbrake: true });
  const drift = Math.max(entry, run(18, { ...gas, steer: -1 }));
  assert.ok(drift > 14 && drift < 34);
  run(10, { ...gas, steer: 1 });
  run(hz, gas);
  assert.ok(Math.abs(body.angvel().y) < 0.03 && vehicle.tireSlip < 0.03);

  // A suspension ray still reaches the floor at this height, but no
  // spring is compressed. There should be neither traction nor yaw assist.
  vehicle.reset(new Vector3(0, 0.66, 0), 0);
  run(1, { ...gas, steer: 1 });
  assert.ok(vehicle.debug.wheels.every((w) => !w.grounded && w.suspensionForce === 0));
  assert.equal(vehicle.groundedWheels, 0);
  assert.equal(vehicle.speedKmh(), 0);
  assert.equal(vehicle.gear, 1);
  body.setLinvel({ x: 0, y: 0, z: 22 }, true);
  run(1, { ...gas, steer: 1 });
  assert.equal(body.angvel().y, 0);
  floor.userData = "meadow";
  start();
  run(hundred, gas);
  assert.equal(vehicle.meadowWheels, 15);
  assert.equal(vehicle.groundedWheels, 15);
  assert.ok(vehicle.speedKmh() > 40 && vehicle.speedKmh() < 90);
  floor.userData = undefined;
  assert.equal(vehicle.damage, 0, "ordinary driving caused damage");

  // Damage must track the impulse across the wall, not speed along it.
  const wall = new SceneryBodies(phys);
  wall.box(1.18, 1, 20, 0.1, 3, 110);
  start();
  body.setLinvel({ x: 3, y: 0, z: 36 }, true);
  run(8);
  assert.ok(vehicle.takeImpact()?.x > 0.8, "missing side contact");
  assert.ok(vehicle.damage < 0.02, "glancing scrape treated like a head-on crash");
  wall.dispose();

  const shell = scene.getMeshByName(car.id + ".body");
  const vertices = () => Float32Array.from(shell.getVerticesData("position"));
  start(18);
  const original = vertices();
  const paint = () => Float32Array.from(shell.getVerticesData("color"));
  const finish = paint();
  wall.box(0, 1.5, 5, 160, 4, 0.12);
  run(70);
  assert.ok(vehicle.damage > 0 && vehicle.damage < 0.08, "minor impact");
  assert.ok(vehicle.takeImpact()?.z > 2, "front contact expected");
  assert.equal(vehicle.takeImpact(), undefined);
  assert.notDeepEqual(vertices(), original, "impact left the bodywork untouched");
  const scraped = paint();
  assert.notDeepEqual(scraped, finish, "missing paint damage");
  for (let i = 0; i < scraped.length; i++) {
    if (scraped[i] !== finish[i]) assert.ok(i % 4 === 3 && finish[i] === 1 && scraped[i] < 1.5);
  }
  const first = vehicle.damage;
  run(90, gas);
  assert.equal(vehicle.damage, first, "resting contact kept charging damage");

  start(36);
  run(40);
  assert.ok(vehicle.damage > 0.15 && vehicle.damage < 0.35);
  for (let i = 0; i < 3; i++) {
    const previous = vehicle.damage;
    body.setTranslation(spawn.position, true);
    body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 11.75 }, true);
    run(45);
    assert.ok(vehicle.damage > previous, "successive impacts must accumulate");
  }
  assert.ok(vehicle.wrecked);

  start(160);
  run(20);
  wall.dispose();
  assert.ok(vehicle.wrecked, "hard impact should disable car");
  assert.equal(vehicle.rpm, 0);
  assert.equal(vehicle.gear, 0);
  assert.equal(vehicle.driveLoad(), 0);
  for (const input of [gas, brake]) {
    run(120, { ...input, steer: 1 });
    assert.ok(vehicle.speedKmh() < 0.2, "wreck could still drive");
  }
  start();
  assert.equal(vehicle.damage, 0);
  assert.equal(vehicle.takeImpact(), undefined);
  assert.deepEqual(vertices(), original, "restart left dents");
  assert.deepEqual(paint(), finish, "restart left paint scuffs");
  run(60, gas);
  assert.ok(vehicle.speedKmh() > 20, "restart did not restore power");

  results.push({
    car: car.label,
    "0–50 (s)": (fifty / hz).toFixed(2),
    "0–100 (s)": (hundred / hz).toFixed(2),
    "0–200 (s)": (twoHundred / hz).toFixed(2),
    "100–0 (m)": distance.toFixed(2),
    "200–0 (m)": highSpeedStop.toFixed(2),
    "1s turn (m)": offset.toFixed(2),
    "braking slip (°)": corner.toFixed(1),
    "drift (°)": drift.toFixed(1),
  });
  vehicle.dispose();
}

function verifyStopOnGrade(grade) {
  const angle = Math.atan(grade);
  const slope = world.createRigidBody(rapier.RigidBodyDesc.fixed());
  world.createCollider(rapier.ColliderDesc.cuboid(40, .5, 250)
    .setTranslation(0, -.5 / Math.cos(angle), 0)
    .setRotation({ x: Math.sin(angle / 2), y: 0, z: 0, w: Math.cos(angle / 2) })
    .setCollisionGroups(0x00010014), slope);
  for (const car of CARS) {
    const vehicle = createVehicle({ scene, daylight, elevation: (_, z) => -grade * z }, phys, spawn, car);
    const { body } = vehicle;
    const tick = brake => phys.step(1 / hz, dt =>
      vehicle.update(dt, { throttle: 0, steer: 0, brake, handbrake: false, reset: false }));
    for (let i = 0; i < hz; ++i) tick(0);
    const speed = 100 / 3.6;
    body.setLinvel({ x: 0, y: -grade * speed, z: speed }, true);
    const from = body.translation();
    const deadline = (car.profile ? 5 : 4) * hz;
    for (let i = 0; i < deadline && vehicle.speedKmh() > .38; i++) tick(1);
    const stop = body.translation();
    assert.ok(stop.z - from.z < (car.profile ? 64 : car.id === "retro-wedge" ? 46 : 33) && vehicle.speedKmh() < .4, car.label + " on grade " + grade);
    for (let i = 0; i < 14; i++) tick(1);
    assert.ok(vehicle.gear >= 0 && vehicle.speedKmh() < .1, "premature reverse");
    for (let i = 0; i < 10 * hz; i++) tick(0);
    assert.ok(Math.abs(body.translation().z - stop.z) < .02, car.label + " rolled away after braking");
    for (let i = 0; i < hz / 2; i++) tick(1);
    assert.ok(vehicle.gear < 0 && body.linvel().z < (car.profile ? -.22 : -2),
      car.label + " reverse did not engage on grade " + grade);
    if (car.id === "motorcycle") {
      for (let i = 0; i < hz * 6; ++i) tick(1);
      assert.ok(body.linvel().z < -.22 && body.linvel().z > -1.75, "bike walk-back on grade " + grade);
    }
    vehicle.dispose();
  }
  world.removeRigidBody(slope);
}

try {
  assert.equal(new Set(CARS.map(c => c.id)).size, CARS.length);
  for (const id of Object.keys(streetTimes)) assert.ok(CARS.some(c => c.id === id));
  for (const car of CARS) check(car);
  world.removeRigidBody(floor);
  for (const grade of [0, -.08, .08, -.133, .133]) verifyStopOnGrade(grade);
  console.table(measurements);
  console.table(results);
  console.log("All cars held for 10 s on level ground, 8% and 13.3% grades, then reversed");
} finally {
  phys.dispose();
  scene.dispose();
  engine.dispose();
}
