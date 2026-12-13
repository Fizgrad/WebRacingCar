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
const [{ Scene, Vector3 }, { createPhysicsWorld }, { createVehicle }, { CARS }, { Daylight }] = await Promise.all(
  ["babylon", "physics/world", "vehicle/vehicle", "vehicle/cars", "render/daylight"].map(load),
).finally(() => server.close());

const engine = new NullEngine();
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
const daylight = new Daylight();
const phys = await createPhysicsWorld();
const { world, rapier } = phys;
const floor = world.createRigidBody(rapier.RigidBodyDesc.fixed());
world.createCollider(rapier.ColliderDesc.cuboid(5000, 0.5, 5000).setTranslation(0, -0.5, 0), floor);
const spawn = { position: new Vector3(0, 0.52, 0), yaw: 0 };
const hz = 60;
const deg = 180 / Math.PI;
const results = [];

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

  start();
  let ticks = 0;
  while (vehicle.speedKmh() < 100 && ticks < 5 * hz) {
    run(1, gas);
    ticks++;
  }
  assert.ok(ticks > 2 * hz && ticks < 4 * hz);
  assert.equal(vehicle.gear, 2);
  run(24 * hz, gas);
  assert.equal(vehicle.gear, car.gears.length);
  assert.ok(vehicle.speedKmh() > 250 && vehicle.speedKmh() < 360);
  assert.ok(Math.abs(body.translation().x) < 0.2);

  start(100);
  for (let i = 0; i < 3 * hz && body.linvel().z > 0; i++) run(1, brake);
  const distance = body.translation().z;
  assert.ok(distance > 25 && distance < 37);
  assert.equal(vehicle.gear, -1);
  run(hz, brake);
  assert.ok(body.linvel().z < -3 && body.linvel().z > -13);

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
  run(ticks, gas);
  assert.equal(vehicle.meadowWheels, 15);
  assert.equal(vehicle.groundedWheels, 15);
  assert.ok(vehicle.speedKmh() > 40 && vehicle.speedKmh() < 90);
  floor.userData = undefined;

  results.push({
    car: car.label,
    "0–100 (s)": (ticks / hz).toFixed(2),
    "100–0 (m)": distance.toFixed(2),
    "1s turn (m)": offset.toFixed(2),
    "braking slip (°)": corner.toFixed(1),
    "drift (°)": drift.toFixed(1),
  });
  vehicle.dispose();
}

try {
  for (const car of CARS) check(car);
  console.table(results);
} finally {
  phys.dispose();
  scene.dispose();
  engine.dispose();
}
