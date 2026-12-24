// Exercise the actual Babylon meshes and Rapier queries without a browser.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "vite";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";

const server = await createServer({
  configFile: false,
  appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
const load = (name) => server.ssrLoadModule("/src/" + name + ".ts");
const [
  { Scene, TransformNode, Quaternion, Vector3 },
  { createPhysicsWorld },
  { CAMERA_QUERY, WHEEL_QUERY, LOOSE, SceneryBodies },
  { Daylight },
  { createLandscape },
  { grassPatch },
  { grassSurface },
  { elevation },
  { buildGround },
  { buildPlayerTrack, buildPresetTrack },
  { planCourse },
  { buildEndlessTrack },
  { buildRoadside },
  { buildCounty, previewTown },
  { frontage, variants },
  { shed },
  { civic, places },
  { MemoryRoad },
  { RoadClearance },
  { makeRelic, shuffled },
  { relics },
  { solidMesh },
  { createVehicle },
  { CARS },
  { FollowCamera },
] = await Promise.all(
  [
    "babylon",
    "physics/world",
    "physics/scenery",
    "render/daylight",
    "render/landscape",
    "world/foliage",
    "world/terrain",
    "world/elevation",
    "track/ground",
    "track/builder",
    "track/course",
    "track/streamer",
    "world/endlessProps",
    "world/county/town",
    "world/county/facades",
    "world/county/districts",
    "world/county/places",
    "world/memoryRoad",
    "track/clearance",
    "world/relics/deck",
    "world/relics/catalog",
    "world/site",
    "vehicle/vehicle",
    "vehicle/cars",
    "game/camera",
  ].map(load),
).finally(() => server.close());

const engine = new NullEngine();
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.fogEnd = 520;
const daylight = new Daylight();
const phys = await createPhysicsWorld(),
  { world, rapier } = phys;
const ctx = {
  setting: "valley",
  scene,
  engine,
  daylight,
  grass: grassPatch(scene, grassSurface(scene, daylight)),
  landscape: createLandscape(scene, daylight),
};
const ground = buildGround(ctx, phys);
const counts = () => [scene.meshes.length, scene.materials.length, world.bodies.len(), world.colliders.len()];
const baseline = counts();
const identity = Quaternion.Identity();

function catalogue() {
  assert.ok(relics.filter((r) => !r.intangible).length >= 100);
  assert.equal(new Set(relics.map((r) => r.id)).size, relics.length);
  assert.equal(new Set(relics.map((r) => r.title)).size, relics.length);
  const pick = shuffled(relics, () => 0.427);
  const cycle = Array.from({ length: relics.length }, pick);
  assert.equal(new Set(cycle).size, relics.length);
  assert.notEqual(pick(), cycle.at(-1));
  const root = new TransformNode("test", scene);
  const geometry = new Set();
  for (const item of relics) {
    const model = makeRelic(item, root, ctx.landscape.road);
    const pos = Float32Array.from(model.getVerticesData("position"));
    assert.ok(pos.length && pos.every(Number.isFinite), item.id);
    assert.ok(model.getVerticesData("normal").every(Number.isFinite), item.id);
    geometry.add(createHash("sha256").update(pos).digest("hex"));
    if (!item.intangible) {
      const bodies = new SceneryBodies(phys);
      model.scaling.setAll(2);
      assert.ok(solidMesh(model, bodies));
      assert.ok(world.colliders.len() > 0, item.id);
      bodies.dispose();
    }
  }
  assert.equal(geometry.size, relics.length);
  root.dispose();
  console.log(geometry.size, "distinct meshes; all solid objects have physical geometry");
}

function impacts() {
  ground.follow({ x: 0, z: 0 });
  const obstacle = new SceneryBodies(phys);
  obstacle.trunk(0, 0, 12, 0.115, 4.5);
  obstacle.box(0, 1.71, -4, 3.22, 3.42, 0.1);
  const spawn = { position: new Vector3(0, 0.52, 0), yaw: 0 };
  const vehicle = createVehicle(ctx, phys, spawn, CARS[0]);
  const follow = new FollowCamera(scene, phys);
  const idle = { steer: 0, throttle: 0, brake: 0, handbrake: false, reset: false };
  const run = (n) => {
    for (let i = 0; i < n; i++) phys.step(1 / 60, (dt) => vehicle.update(dt, idle));
  };
  run(20);
  follow.update(0.016, spawn.position, identity, { x: 0, z: 0 });
  assert.ok(follow.camera.position.z > -4 && follow.camera.position.z < -3, "boom must retract");
  const ray = new rapier.Ray({ x: 0, y: 6, z: 12 }, { x: 0, y: -1, z: 0 });
  assert.ok(world.castRay(ray, 8, true, undefined, WHEEL_QUERY).timeOfImpact > 5.98);
  vehicle.body.setLinvel({ x: 0, y: 0, z: 75 }, true);
  run(30);
  assert.ok(vehicle.body.translation().z < 10.3, "car tunneled through tree");
  assert.ok(vehicle.wrecked, "270 km/h tree strike did not disable the car");
  obstacle.dispose();
  world.step();
  for (let i = 0; i < 90; i++) follow.update(1 / 60, spawn.position, identity, { x: 0, z: 0 });
  const recovered = follow.camera.position.clone();
  follow.reset();
  follow.update(0, spawn.position, identity, { x: 0, z: 0 });
  assert.ok(recovered.z < -6 && follow.camera.rotation.z === 0);
  assert.ok(Vector3.Distance(recovered, follow.camera.position) < .01, "boom did not recover its stationary reach");
  const doorway = makeRelic(
    relics.find((r) => r.id === "arch"),
    new TransformNode("passage", scene),
    ctx.landscape.road,
  );
  doorway.position.z = 9;
  doorway.scaling.setAll(1.72);
  solidMesh(doorway, obstacle);
  const pass = (x) => {
    vehicle.reset(new Vector3(x, 0.52, 0), 0);
    run(20);
    vehicle.body.setLinvel({ x: 0, y: 0, z: 34 }, true);
    run(22);
    return vehicle.body.translation().z;
  };
  assert.ok(pass(0) > 11, "open arch was sealed");
  assert.equal(vehicle.damage, 0);
  assert.ok(pass(2.52) < 8, "stone pier did not stop the car");
  obstacle.dispose();
  doorway.parent.dispose();
  obstacle.box(0, 1.079, 9, 5, 0.2, 0.2);
  assert.ok(pass(0) < 9, "low beam passed through roof");
  assert.ok(vehicle.damage > 0 && vehicle.takeImpact()?.y > 0.4, "missing roof impact");
  assert.ok(Math.abs(vehicle.body.mass() - CARS[0].mass) < 0.01);
  obstacle.dispose();
  // Cross a 4 cm obstacle in a single step in either direction. Check
  // CCD before integration, including when backing into the obstacle.
  for (const sign of [-1, 1]) {
    vehicle.reset(spawn.position, 0);
    obstacle.box(0, .49, sign*9, 3, .98, .04);
    run(24);
    vehicle.body.setLinvel({ x: 0, y: 0, z: sign*42 }, true);
    let clear = false, armed = false;
    for (let i = 0; i < 20; i++) {
      phys.step(1/60, dt => {
        vehicle.update(dt, idle);
        const z = sign*vehicle.body.translation().z;
        if (z < 3 && !vehicle.body.isCcdEnabled()) clear = true;
        if (z > 5 && z < 6.8 && vehicle.body.isCcdEnabled()) armed = true;
      });
    }
    assert.ok(clear && armed, "chassis sweep did not anticipate a thin wall");
    assert.ok(sign*vehicle.body.translation().z < 7.2 && vehicle.damage > 0);
    obstacle.dispose();
  }
  vehicle.dispose();
  follow.camera.dispose();
  ground.hide();
  console.log("270 km/h trunk impact, open arch, solid piers, low beam, wheel filters and camera recovery passed");
}

function destruction() {
  ctx.setting = "county";
  const track = buildPlayerTrack(ctx, phys, [{ x: 0, z: 0 }, { x: 0, z: 1000 }]);
  const town = buildCounty(ctx, phys, track.clearance, 27182, false);
  town.setCenterline(track.centerline);
  town.update(track.spawn.position);
  const panel = scene.meshes.find((mesh) => mesh.name.startsWith("county.hoarding."));
  assert.ok(panel, "missing sheet-metal fence");
  const origin = panel.position.clone(), yaw = panel.rotation.y;
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  const x = origin.x - dx * 4, z = origin.z - dz * 4;
  const start = new Vector3(x, elevation(x, z) + 0.55, z);
  ground.follow(start);
  const car = createVehicle(ctx, phys, { position: start, yaw }, CARS[0]);
  const idle = { steer: 0, throttle: 0, brake: 0, handbrake: false, reset: false };
  const run = (steps) => {
    for (let i = 0; i < steps; i++) phys.step(1 / 60, dt => car.update(dt, idle));
  };
  // Same approach speed at a bicycle, delivery van and minibus. The
  // momentum transferred to the driver must increase with parked mass.
  let previousDamage = -1, previousSpeed = Infinity;
  for (const kind of ["cycle", "van", "bus"]) {
    const prop = scene.meshes.find(mesh => mesh.name.startsWith("county." + kind + "."));
    const p = prop.position.clone(), heading = prop.rotation.y;
    const u = Math.sin(heading), v = Math.cos(heading);
    const a = p.x - 4.6 * u, b = p.z - 4.6 * v;
    const from = new Vector3(a, elevation(a, b) + 0.55, b);
    ground.follow(from);
    car.reset(from, heading);
    run(15);
    car.body.setLinvel({ x: 21 * u, y: 0, z: 21 * v }, true);
    run(10);
    assert.ok(Vector3.Distance(prop.position, p) > 0.1, kind + " did not move");
    assert.ok(car.damage > previousDamage && car.speedKmh() < previousSpeed, kind + " impact");
    assert.ok(!car.wrecked);
    previousDamage = car.damage;
    previousSpeed = car.speedKmh();
    town.reset();
    phys.breakables.reset();
    assert.ok(prop.position.equals(p));
  }
  ground.follow(start);
  car.reset(start, yaw);
  run(15);
  const intact = counts();
  const initialBodies = new Set();
  world.forEachRigidBody(body => initialBodies.add(body.handle));
  for (let attempt = 0; attempt < 3; attempt++) {
    car.body.setLinvel({ x: dx * 28, y: 0, z: dz * 28 }, true);
    run(8);
    assert.ok(!panel.isEnabled(), "struck fence still visible");
    assert.ok(!car.wrecked && car.speedKmh() > 60, "light panel behaved like a wall");
    const pieces = scene.meshes.filter(m => m.name === "county.torn-sheet");
    assert.equal(pieces.length, 3);
    const shards = [];
    world.forEachRigidBody(body => {
      // Another street prop may also be knocked over on the way to the fence.
      if (!initialBodies.has(body.handle)) shards.push(body);
    });
    assert.equal(shards.length, 3);
    assert.ok(shards.every(body => body.collider(0).collisionGroups() === LOOSE && body.isEnabled()));
    assert.ok(shards.every(body => Math.abs(body.mass() - 24) < 0.01));
    assert.ok(shards.every(body => Math.hypot(body.linvel().x, body.linvel().z) > 1));
    if (attempt === 2) break; // also test unloading a block with debris still in flight
    car.reset(start, yaw);
    town.reset();
    phys.breakables.reset();
    run(15);
    assert.ok(panel.isEnabled() && panel.position.equals(origin));
    assert.deepEqual(counts(), intact, "restart leaked debris");
  }
  car.reset(track.spawn.position, track.spawn.yaw);
  ground.follow(track.spawn.position);
  town.update({ x: 0, z: 890 });
  assert.ok(panel.isDisposed());
  town.update(track.spawn.position);
  run(3);
  const returned = scene.meshes.find(m => m.name === panel.name && m.position.equals(origin));
  const fenceCollider = () => world.intersectionWithShape(
    { x: origin.x, y: origin.y + 1.6, z: origin.z }, identity, new rapier.Ball(0.03), undefined, CAMERA_QUERY,
  );
  assert.ok(returned && !returned.isEnabled(), "broken fence reappeared after streaming");
  assert.ok(!fenceCollider(), "invisible fence collider after streaming");
  town.reset();
  phys.breakables.reset();
  run(3);
  assert.ok(returned.isEnabled() && fenceCollider(), "restart failed to restore the fence");
  town.dispose();
  track.dispose();
  car.dispose();
  ground.showroom();
  ctx.setting = "valley";
  assert.deepEqual(counts(), baseline, "unloading the town leaked debris");
  console.log("Moving car broke a county fence into three physical sheets; restart and unloading passed");
}

function rollingRoad() {
  const track = buildPlayerTrack(ctx, phys, [
    { x: 0, z: -50 },
    { x: 0, z: 1500 },
  ]);
  let low = Infinity,
    high = -Infinity;
  // Sample either side of the moving meadow's 60 m snap boundaries, both
  // on the asphalt and off the shoulders. The tyre query must see the
  // correct surface, including over a crest and at the bottom of a valley.
  for (let seam = 30; seam < 1500; seam += 60) {
    for (const z of [seam - 0.12, seam + 0.12]) {
      ground.follow({ x: 0, z });
      // Match the game: before the next physics step, the new patch must
      // already be visible to all suspension rays.
      low = Math.min(low, elevation(0, z));
      high = Math.max(high, elevation(0, z));
      for (const x of [-18, -3.6, 0, 3.6, 18]) {
        const ray = new rapier.Ray({ x, y: 20, z }, { x: 0, y: -1, z: 0 });
        const hit = world.castRay(ray, 40, true, undefined, WHEEL_QUERY);
        const road = Math.abs(x) < 4;
        assert.ok(hit, "missing ground at " + x + " / " + z);
        assert.equal(hit.collider.handle === track.colliderHandle, road);
        const expected = elevation(x, z) + (road ? 0.06 : 0);
        assert.ok(Math.abs(20 - hit.timeOfImpact - expected) < 0.012, "collision surface differs from grade");
      }
    }
  }
  assert.ok(high - low > 8, "straight no longer rolls");
  track.dispose();
  ground.showroom();
  console.log(
    "250 tyre rays matched road and meadow across tile boundaries; elevation range:",
    (high - low).toFixed(2),
    "m",
  );
}

function billboardImpact() {
  const track = buildPlayerTrack(ctx, phys, [{ x: 0, z: 0 }, { x: 0, z: 1000 }]);
  const verge = buildRoadside(ctx, phys, { seed: 42779, clearance: track.clearance });
  verge.setCenterline(track.centerline);
  verge.update(track.spawn.position);
  const sign = scene.meshes.find(m => m.name.startsWith("roadside.billboard."));
  const origin = sign.position.clone(), yaw = sign.rotation.y;
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  const car = createVehicle(ctx, phys, track.spawn, CARS[0]);
  const idle = { steer: 0, throttle: 0, brake: 0, handbrake: false, reset: false };
  const run = n => {
    for (let i = 0; i < n; i++) phys.step(1 / 60, dt => car.update(dt, idle));
  };
  for (const offset of [0, 1.68, -1.68]) {
    const x = origin.x - 5 * dx + offset * dz, z = origin.z - 5 * dz - offset * dx;
    ground.follow({ x, z });
    car.reset(new Vector3(x, elevation(x, z) + 0.52, z), yaw);
    run(15);
    car.body.setLinvel({ x: dx * 30, y: 0, z: dz * 30 }, true);
    run(14);
    assert.equal(sign.isEnabled(), offset === 0, "billboard must be open between its supports");
    assert.equal(scene.meshes.filter(m => m.name === "roadside.broken-sign").length, offset ? 3 : 0);
    assert.ok(car.speedKmh() > 90 && car.damage === 0);
    verge.reset();
    phys.breakables.reset();
  }
  car.dispose();
  verge.dispose();
  track.dispose();
  ground.showroom();
  assert.deepEqual(counts(), baseline);
  console.log("Billboard centre passage, both breakaway uprights and reset passed");
}

function checkLane(track, start = 0, end = track.centerline.length) {
  const line = track.centerline;
  for (let i = start; i < end; i++) {
    const p = line[i];
    const next = line[i + 1] ?? (track.closed ? line[0] : null);
    if (!next) break;
    const yaw = Math.atan2(next.x - p.x, next.z - p.z);
    const length = Math.hypot(next.x - p.x, next.z - p.z);
    const shape = new rapier.Cuboid(track.clearance.halfWidth - 0.01, 0.8, length / 2 + 0.02);
    const x = (next.x + p.x) / 2,
      z = (next.z + p.z) / 2;
    const hit = world.intersectionWithShape(
      { x, y: elevation(x, z) + 0.82, z },
      Quaternion.RotationYawPitchRoll(yaw, 0, 0),
      shape,
      undefined,
      CAMERA_QUERY,
    );
    assert.equal(hit?.handle, undefined, "lane blocked at " + x + " / " + z);
  }
}

function furnish(track, streaming, seed = 39213) {
  if (ctx.setting === "county") {
    const town = buildCounty(ctx, phys, track.clearance, seed, streaming);
    return {
      update(p) {
        if (streaming) track.update(p);
        town.setCenterline(track.centerline);
        town.update(p);
        world.step();
      },
      dispose() {
        town.dispose();
        track.dispose();
      },
    };
  }
  const options = { seed, streaming, clearance: track.clearance };
  const memories = new MemoryRoad(ctx, phys, options);
  const props = buildRoadside(ctx, phys, {
    ...options,
    exclusions: track.sceneryExclusions ?? [{ ...track.spawn.position, radius: 14 }],
    occupied: (x, z, r) => memories.blocksScenery(x, z, r),
  });
  return {
    update(p, time = 0) {
      if (streaming) track.update(p);
      memories.setCenterline(track.centerline);
      props.setCenterline(track.centerline);
      props.update(p, time);
      memories.update(p, time, true);
      world.step();
    },
    dispose() {
      memories.dispose();
      props.dispose();
      track.dispose();
    },
  };
}
function customRoads() {
  // Sparse straight-line input used to collapse U-turns and make a tiny
  // backwards hook where a long straight met a densely sampled fillet.
  const hairpin = planCourse(
    [
      { x: 0, z: 0 },
      { x: 0, z: 110 },
      { x: 19, z: 110 },
      { x: 19, z: 0 },
    ],
    false,
  );
  assert.ok(Math.max(...hairpin.map((p) => p.z)) > 108, "lost the far straight");
  const loop = planCourse(
    [
      { x: 0, z: 0 },
      { x: 0, z: 120 },
      { x: 100, z: 120 },
      { x: 100, z: 0 },
    ],
    true,
  );
  for (const p of loop) {
    assert.ok(p.x >= -0.01 && p.z >= -0.01 && p.x <= 100.01 && p.z <= 120.01, "corner overshoot");
  }
  assert.ok(loop.length * 0.5 > 412 && loop.length * 0.5 < 430);
  const clearance = new RoadClearance(4, false, true);
  clearance.setCenterline([
    { x: 0, z: 0 },
    { x: 0, z: 90 },
    { x: 15, z: 90 },
    { x: 15, z: 0 },
  ]);
  assert.ok(!clearance.allows(1, -15, 1), "spawn apron");
  assert.ok(!clearance.allows(2, 45, 1), "middle of long segment");
  assert.ok(!clearance.allows(8, 42, 3), "opposite leg of hairpin");
  assert.ok(clearance.allows(-10, 45, 2));
  const cases = [
    [
      [-90, -92],
      [91, 97],
      [99, -99],
      [-122, 104],
    ],
    [
      [-89, -64],
      [67, -68],
      [111, -48],
      [73, -19],
      [-58, -22],
      [-99, 4],
      [-11, 21],
      [96, 34],
    ],
    [
      [2, 8],
      [-15, 31],
      [8, 45],
      [31, 36],
      [40, 7],
    ],
  ];
  for (const nodes of cases)
    for (const closed of [true, false]) {
      const track = buildPlayerTrack(
        ctx,
        phys,
        nodes.map(([x, z]) => ({ x, z })),
        { closed },
      );
      assert.ok(track);
      const built = furnish(track, false);
      built.update(track.spawn.position);
      checkLane(track);
      built.dispose();
      assert.deepEqual(counts(), baseline);
    }
  console.log("6 drawn routes: closed/open crossings, hairpins, short roads and spawn aprons clear");
}
// Printed signs and patterned door/window faces must survive a change of
// detail at the same position, UV scale and colour, including lit windows.
function countyPanels() {
  const panels = (model) => {
    const mesh = model.mesh(scene, "test.facade", ctx.landscape.road);
    const uv = mesh.getVerticesData("uv");
    const xyz = mesh.getVerticesData("position");
    const rgba = mesh.getVerticesData("color");
    const result = [];
    assert.equal(uv.length, mesh.getTotalVertices() * 2);
    for (let i = 0; i < uv.length / 2; i++) {
      const u = uv[i * 2],
        v = uv[i * 2 + 1];
      if (u === 0 && v === 0) continue;
      assert.ok(Number.isFinite(u) && Number.isFinite(v));
      result.push([u, v, ...xyz.slice(i * 3, i * 3 + 3), ...rgba.slice(i * 4, i * 4 + 4)]);
    }
    mesh.dispose();
    assert.ok(result.length > 0 && result.length % 4 === 0);
    return result;
  };
  const check = (build) => assert.deepEqual(panels(build(true)), panels(build(false)));
  for (let i = 0; i < variants; i++) check((near) => frontage(i, near));
  for (let i = 0; i < places.length; i++) check((near) => civic(i, near));
  check(shed);
  console.log("County signs and window panels match across detail levels");
}

function countyStreets() {
  ctx.setting = "county";
  const fingerprint = () =>
    scene.meshes
      .filter((m) => m.name.startsWith("county.") && m.name.endsWith(".0"))
      .map((m) => [m.name, ...m.position.asArray()])
      .sort();
  const nodes = scene.transformNodes.length;
  const textures = scene.textures.length;
  const preview = new TransformNode("preview", scene);
  const previewScene = previewTown(ctx, preview);
  assert.ok(fingerprint().length > 0);
  assert.equal(world.colliders.len(), 0);
  previewScene.dispose();
  preview.dispose();
  assert.equal(scene.textures.length, textures);
  assert.deepEqual(counts(), baseline);
  const seed = 27182;
  const track = buildEndlessTrack(ctx, phys, seed);
  const town = buildCounty(ctx, phys, track.clearance, seed, true);
  let peak = 0,
    first;
  const seen = new Set();
  for (let i = 0; i < 70; i++) {
    const n = i * 45;
    const p = track.centerline[n];
    track.update(p);
    town.setCenterline(track.centerline);
    town.update(p);
    world.step();
    checkLane(track, n, n + 45);
    peak = Math.max(peak, world.colliders.len());
    if (!i) {
      first = fingerprint();
      const cinema = scene.getMeshByName("county.cinema.0");
      assert.ok(cinema);
      const echo = town.nearbySite(cinema.position);
      assert.equal(echo.voice, "lamp");
      assert.match(echo.caption, /银幕/);
      const ray = new rapier.Ray({ x: 0, y: 1, z: cinema.position.z }, { x: 1, y: 0, z: 0 });
      const wall = world.castRay(ray, 24, true, undefined, CAMERA_QUERY);
      assert.ok(wall && wall.timeOfImpact > track.clearance.halfWidth, "missing facade collision");
    }
    for (const mesh of scene.meshes) if (mesh.name.startsWith("county.")) seen.add(mesh.name.split(".")[1]);
  }
  assert.ok(peak > 100 && peak < 900, "district collider window " + peak);
  assert.ok(!fingerprint().length, "old plots not retired");
  // Advance the actual streamer past 100 km without simulating hours of
  // engine time. Local float32 render vertices must still meet at the
  // same world-space seams, and tyres must find the asphalt below them.
  for (let n = 3150; n <= 68500; n += 96) track.update(track.centerline[n]);
  const far = track.centerline[68500];
  assert.ok(far.z > 80000);
  town.setCenterline(track.centerline);
  town.update(far);
  ground.follow(far);
  world.step();
  const wires = scene.meshes.filter(m => m.name.startsWith("county.wires."));
  assert.ok(wires.length > 0);
  for (const wire of wires) {
    assert.ok(Math.abs(wire.position.z - far.z) < 450);
    assert.ok(wire.getVerticesData("position").every(v => Math.abs(v) < 100), "world-space wires");
  }
  const roads = scene.meshes.filter(m => m.name.startsWith("endless.road."))
    .sort((a, b) => Number(a.name.split(".").at(-1)) - Number(b.name.split(".").at(-1)));
  assert.ok(roads.length >= 5);
  let last;
  for (const road of roads) {
    const coords = Float32Array.from(road.getVerticesData("position"));
    assert.ok(coords.every(v => Math.abs(v) < 800), "world-space road vertices");
    const row = offset => Array.from(coords.slice(offset, offset + 15),
      (v, i) => v + [road.position.x, road.position.y, road.position.z][i % 3]);
    if (last) assert.ok(row(0).every((v, i) => Math.abs(v - last[i]) < 0.0001), "open road seam");
    last = row(coords.length - 15);
  }
  for (let n = 68500; n < 68590; n += 3) {
    const { x, z } = track.centerline[n];
    const ray = new rapier.Ray({ x, y: 20, z }, { x: 0, y: -1, z: 0 });
    const hit = world.castRay(ray, 40, true, undefined, WHEEL_QUERY);
    assert.ok(Math.abs(20 - hit.timeOfImpact - elevation(x, z) - 0.06) < 0.01, "road and tyres diverged");
  }
  ground.showroom();
  console.log("County at 102 km: local wires, sub-millimetre road joins and tyre contact passed");
  for (const type of [
    "cinema",
    "station",
    "mill",
    "hall",
    "school",
    "department",
    "hotel",
    "market",
    "gantry0",
    "gantry1",
    "gantry2",
    "lost-floor",
    "bus",
    "van",
    "ruin0",
    "shed",
    "hoarding",
    "stall0",
  ])
    assert.ok(seen.has(type), type);
  town.dispose();
  track.dispose();
  assert.deepEqual(counts(), baseline);

  const reset = buildEndlessTrack(ctx, phys, seed);
  const again = buildCounty(ctx, phys, reset.clearance, seed, true);
  reset.update(reset.spawn.position);
  again.setCenterline(reset.centerline);
  again.update(reset.centerline[0]);
  assert.deepEqual(fingerprint(), first, "reset changed the first block");
  again.dispose();
  reset.dispose();
  const oval = buildPresetTrack(ctx, phys, "nascar-oval");
  const trackside = furnish(oval, false, seed);
  const start = oval.centerline[0];
  trackside.update(start);
  const initial = fingerprint();
  assert.ok(initial.length);
  for (let i = 0; i < oval.centerline.length; i += 100) trackside.update(oval.centerline[i]);
  trackside.update(start);
  assert.deepEqual(fingerprint(), initial, "changed buildings on lap two");
  trackside.dispose();
  customRoads();
  assert.equal(scene.textures.length, textures);
  assert.equal(scene.transformNodes.length, nodes);
  assert.deepEqual(counts(), baseline);
  for (const [setting, tag] of [
    ["county", "paving"],
    ["valley", "meadow"],
  ]) {
    ctx.setting = setting;
    ground.follow({ x: 0, z: 0 });
    const ray = new rapier.Ray({ x: 15, y: 6, z: 0 }, { x: 0, y: -1, z: 0 });
    assert.equal(world.castRay(ray, 10, true, undefined, WHEEL_QUERY).collider.parent().userData, tag);
    ground.showroom();
  }
  console.log("County preview, restart, streaming, teardown and surface switch passed; peak colliders:", peak);
}

function stream() {
  const seed = 42779;
  const track = buildEndlessTrack(ctx, phys, seed);
  const built = furnish(track, true, seed);
  const seen = new Map();
  let peak = 0;
  for (let i = 0; i < 164; i++) {
    const index = i * 50,
      p = track.centerline[index];
    built.update(p, i);
    checkLane(track, index, index + 50);
    peak = Math.max(peak, world.colliders.len());
    for (const mesh of scene.meshes) {
      if (!mesh.name.startsWith("roadside.relic.")) continue;
      const [, , id, stamp] = mesh.name.split(".");
      seen.set(+stamp, id);
    }
  }
  const ids = Array.from(seen)
    .sort((a, b) => a[0] - b[0])
    .map(([, id]) => id);
  assert.equal(new Set(ids.slice(0, relics.length)).size, relics.length);
  assert.ok(peak < 1100, "unbounded live colliders: " + peak);
  console.log("Streamed", seen.size, "sites;", new Set(ids).size, "unique; peak colliders:", peak);
  built.dispose();
}

try {
  catalogue();
  assert.deepEqual(counts(), baseline);
  impacts();
  rollingRoad();
  assert.deepEqual(counts(), baseline);
  destruction();
  billboardImpact();
  customRoads();
  stream();
  countyPanels();
  countyStreets();
  assert.deepEqual(counts(), baseline);
} finally {
  ground.dispose();
  phys.dispose();
  scene.dispose();
  engine.dispose();
}
