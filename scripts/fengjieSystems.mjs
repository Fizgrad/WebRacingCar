import assert from "node:assert/strict";

export function verifyPackedGeometry(scene) {
  const targets = new Set(["landscape.asphalt", "fengjie.riverfront"]);
  let checked = 0;
  for (const mesh of scene.meshes) {
    if (!targets.has(mesh.material?.name) || mesh.isAnInstance) continue;
    const positions = mesh.getVerticesData("position");
    const indices = mesh.getIndices();
    assert.ok(positions instanceof Float32Array);
    const vertices = positions.length / 3;
    assert.ok(indices instanceof (vertices > 65535 ? Uint32Array : Uint16Array));
    for (let i = 0; i < indices.length; i++) {
      assert.ok(indices[i] < vertices, mesh.name + " vertex out of range");
    }
    checked++;
  }
  assert.ok(checked > 100);
  console.log(checked, "packed road and bridge meshes checked");
}

// A frozen mesh behind the camera may be the source of a visible instance.
// Check the original Babylon frustum test in both directions from each spot.
export function verifyVisibility({ scene, county, FreeCamera, Vector3, cullStaticScenery }) {
  const original = scene.getActiveMeshCandidates;
  const camera = new FreeCamera("visibility", new Vector3(), scene);
  const target = new Vector3();
  let samples = 0, skipped = 0;
  cullStaticScenery(scene);
  try {
    for (const id of [198, 115, 219]) {
      const road = county.map.roads[id], p = road.at(road.length * .5);
      county.reset(p);
      for (const height of [2, 36]) {
        camera.position.set(p.x, p.y + height, p.z);
        for (let i = 0; i < 8; i++) {
          const yaw = p.yaw + Math.PI * i / 4;
          target.set(p.x + Math.sin(yaw) * 41, p.y, p.z + Math.cos(yaw) * 41);
          camera.setTarget(target);
          scene.setTransformMatrix(camera.getViewMatrix(true), camera.getProjectionMatrix(true));
          const { data, length } = scene.getActiveMeshCandidates();
          const keep = new Set(data.slice(0, length));
          const all = original();
          assert.equal(all.length, scene.meshes.length);
          for (const mesh of scene.meshes) {
            samples++;
            if (keep.has(mesh)) continue;
            skipped++;
            assert.ok(mesh.isWorldMatrixFrozen && !mesh.alwaysSelectAsActiveMesh && !mesh.hasInstances);
            assert.ok(!mesh.isInFrustum(scene.frustumPlanes), "visible object culled: " + mesh.name);
          }
        }
      }
    }
    assert.ok(skipped > samples * .25, "off-screen meshes still doing distance LOD work");
    scene.skipFrustumClipping = true;
    assert.equal(scene.getActiveMeshCandidates().length, scene.meshes.length);
    console.log(skipped, "off-camera meshes skipped in", samples, "visibility checks");
  } finally {
    scene.skipFrustumClipping = false;
    scene.getActiveMeshCandidates = original;
    camera.dispose();
  }
}

export function verifyCompass(clipBanks, banks) {
  const water = (rings, x, z) => {
    let filled = false;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const a = ring[i+1], b = ring[j+1];
        if ((a > z) !== (b > z) && x < ring[i] + (z-a) * (ring[j]-ring[i]) / (b-a)) filled = !filled;
      }
    }
    return filled;
  };
  let samples = 0;
  for (const [x, z] of [[-1347, -573], [2058, 72], [5500, -4470], [-2980, 49], [3251, 2537]]) {
    for (const radius of [192, 550, 825]) {
      const clipped = clipBanks(banks, x, z, radius + 35);
      for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
        const u = x + i * radius / 12, v = z + j * radius / 12;
        assert.equal(water(clipped, u, v), water(banks, u, v), "compass shoreline at " + u + ", " + v);
        samples++;
      }
    }
  }
  console.log(samples, "compass water samples match the county map");
}

export function verifySystems({ FrameHistory, StreamQueue, DrivingResolution, RenderQuality }) {
  const frames = new FrameHistory();
  frames.add(0);
  frames.add(Infinity);
  frames.add(NaN);
  assert.equal(frames.count, 0);
  for (let i = 0; i < 99; i++) frames.add(10);
  frames.add(110);
  const stats = frames.stats();
  assert.equal(stats.ms, 11);
  assert.equal(stats.long, 1);
  assert.ok(Math.abs(stats.low - 1000 / 110) < 1e-6);
  for (let i = 0; i < 245; i++) frames.add(20);
  assert.equal(frames.count, 240);
  assert.deepEqual(frames.stats(), { fps: 50, low: 50, ms: 20, long: 0 });
  frames.reset();
  assert.equal(frames.stats().fps, 0);

  const queue = new StreamQueue(), a = queue.layer(), b = queue.layer();
  const built = [];
  const add = (group, x) => group.add({ x, z: 0 }, Math.abs(x), () => built.push(x));
  queue.arriving = true;
  assert.ok(a.arriving && b.arriving);
  add(a, -90);
  add(b, 109);
  add(b, 121);
  const origin = { x: 0, z: 0 };
  queue.run(origin, { x: 30, z: 0 }, 0);
  assert.deepEqual(built, [109]);
  queue.run(origin, { x: -30, z: 0 }, 20, 1);
  assert.deepEqual(built, [109, -90]);
  add(a, -140);
  b.clear();
  assert.equal(queue.pending, 1);
  queue.run(origin);
  assert.deepEqual(built, [109, -90, -140]);
  for (let i = 0; i < 11; i++) add(b, i);
  queue.run(origin, origin, 500);
  assert.equal(queue.pending, 7);
  queue.clear();
  assert.equal(queue.pending, 0);
  add(a, -110);
  add(a, 133);
  queue.run({ ...origin, yaw: Math.PI/2 }, origin, 20, 1);
  assert.equal(built.at(-1), 133, "empty view after a stationary map jump");
  add(a, 100);
  queue.run({ ...origin, yaw: Math.PI/2 }, { x: -12, z: 0 }, 20, 1);
  assert.equal(built.at(-1), -110, "ignoring motion in reverse");
  queue.clear();

  const quality = new RenderQuality();
  let level = 1;
  const engine = {
    getHardwareScalingLevel() { return level; },
    setHardwareScalingLevel(n) { level = n; },
  };
  const resolution = new DrivingResolution(engine, quality, () => 2.5);
  function run(fps, cpu, gpu, seconds = 1.6, physics = 2, speedKmh = 0) {
    for (let i = 0; i < seconds * fps; ++i) resolution.sample(1/fps, { cpu, gpu, physics, streaming: 1, speedKmh });
    assert.ok(Math.abs(resolution.density - 1 / level) < 1e-6);
  }
  const native = resolution.density;
  assert.equal(native, 1.5);
  run(30, 5, 8, 6);
  run(30, 17, 19, 6, 9);
  resolution.reset();
  resolution.sample(.15, { cpu: 22, gpu: 12, physics: 4, streaming: 5 });
  run(30, 12, 8, 1.45, 4);
  assert.equal(quality.tier, 1);
  assert.equal(resolution.density, native, "soft 30 Hz cap lost detail");
  const late = { cpu: 7, gpu: 13, gpuPending: 8, physics: 1, streaming: .4 };
  resolution.sample(1/30, late);
  resolution.sample(1/60, { ...late, gpu: 6 });
  resolution.sample(1/60, { ...late, gpuPending: 4 });
  assert.equal(resolution.density, native, "an isolated or cheap query cost sharpness");
  resolution.sample(1/60, late);
  const reduced = resolution.density;
  assert.ok(reduced < native, "missed a backlog of costly GPU work");
  run(60, 7, 9, 1.2);
  resolution.sample(1/60, late);
  assert.equal(resolution.density, reduced, "two rapid resizes while the queue was draining");
  // Even a cheap shader doesn't buy headroom if the previous frame's
  // result is still queued deep in the browser.
  for (let i = 0; i < 8 * 60; i++) {
    resolution.sample(1/60, { ...late, gpu: 7, gpuPending: i % 12 });
  }
  assert.equal(resolution.density, reduced, "increased detail with late GPU timings");
  run(60, 6, 7, 9);
  assert.equal(resolution.density, native, "did not recover from a temporary queue");
  resolution.reset();
  run(47, 9, 7, 8, 2, 68);
  assert.equal(resolution.density, native, "unnecessary resize on the west exit approach");
  assert.equal(quality.tier, 1);
  run(43, 9, 7, 1.55, 2, 68);
  run(48, 9, 7, 2, 2, 68);
  assert.equal(resolution.density, native, "a single slow window caused a resize");
  resolution.reset();
  run(40, 7, 7, 3.1);
  assert.ok(resolution.density < native, "sustained slowdown never tested a lower resolution");
  run(40, 7, 7, 3.1);
  assert.equal(resolution.density, native, "unhelpful resolution change was kept");
  resolution.reset();
  run(26, 7, 8, 1.6);
  assert.ok(resolution.density < native, "sustained slow frames mistaken for 30 Hz");
  resolution.reset();
  run(60, 7, 16.9, 1.6);
  assert.ok(resolution.density < native, "GPU saturation ignored until a stall");
  const cruise = resolution.density;
  run(60, 5, 8, 16, 2, 73);
  run(60, 5, 8, 2, 2, 0);
  assert.equal(resolution.density, cruise, "reallocated the buffer in a short quiet section");
  run(60, 5, 8, 22, 2, 73);
  assert.ok(resolution.density > cruise, "long-term headroom ignored");
  resolution.reset();
  run(40, 6, 21, 3.1);
  assert.ok(resolution.density < native, "sustained GPU load ignored");
  assert.equal(quality.tier, 1);
  run(60, 5, 7, 35);
  assert.equal(resolution.density, native);
  resolution.reset();
  run(39, 21, 7, 3.1, 8);
  assert.equal(quality.rangeTier, 0);
  assert.equal(quality.tier, 1, "load shedding changed the model tier");
  assert.equal(resolution.density, native, "CPU-limited frame lost sharpness");
  assert.equal(quality.preset, "balanced");
  run(60, 5, 6, 6);
  assert.equal(quality.tier, 1);
  run(33, 25, 24, 4, 9);
  assert.equal(quality.rangeTier, 0);
  assert.equal(quality.tier, 1, "load shedding changed the model tier");
  assert.ok(resolution.density < native, "GPU remained saturated after reducing scenery");
  resolution.select("quality");
  assert.equal(resolution.density, 2);
  run(40, 8, 22);
  run(21, 24, 38, 7);
  assert.equal(quality.tier, 2);
  assert.equal(quality.rangeTier, 2);
  assert.equal(resolution.density, 2);
  resolution.select("performance");
  assert.equal(resolution.density, 1);
  run(40, 4, 0);
  const trial = resolution.density;
  assert.ok(trial < 1);
  run(40, 4, 0, 14);
  assert.equal(resolution.density, 1, "unhelpful pixel reduction repeated");
  resolution.reset();
  for (let i = 0; i < 48; i++) resolution.sample(.4, { cpu: 40, gpu: 80, physics: 4, streaming: 9 });
  assert.equal(resolution.density, 1);
  console.log("Frame history, streaming order, resolution and CPU/GPU adaptation passed");
}

export function verifyCamera({ FollowCamera, scene, phys, Vector3, Quaternion }) {
  const follow = new FollowCamera(scene, phys);
  const eye = follow.camera;
  const p = new Vector3(0, 2000, 0), q = Quaternion.Identity();
  const update = (z, brake = 0, impact) => {
    follow.update(1/60, p, q, { x: 0, z }, { brake, heave: 0 }, impact);
    assert.ok(Number.isFinite(eye.fov + eye.position.y + eye.rotation.x));
  };
  update(0);
  const tight = eye.fov, near = eye.position.z;
  for (let i = 0; i < 120; i++) update(46);
  const wide = eye.fov, far = eye.position.z;
  assert.ok(wide > tight + .11 && far < near - .8);
  for (let i = 0; i < 30; i++) update(46, 1);
  assert.ok(eye.fov < wide && eye.position.z > far + .3);
  update(40, 1, { x: .96, y: 0, z: 2, strength: 1, loose: false });
  assert.ok(eye.rotation.y > .01);
  follow.reset();
  update(0);
  assert.equal(eye.fov, tight);
  assert.equal(eye.rotation.y, 0);
  for (const view of ["far", "hood", "bumper", "chase"]) {
    assert.equal(follow.cycle(), view);
    update(0);
    if (view === "far") assert.ok(eye.position.z < far);
    if (view === "hood" || view === "bumper") assert.ok(eye.position.z > 0);
  }
  follow.reducedMotion = true;
  follow.reset();
  update(0);
  const calm = eye.fov;
  update(44, 1, { x: .95, strength: 1, loose: false });
  assert.equal(eye.fov, calm);
  assert.equal(eye.rotation.y, 0);
  eye.dispose();
  console.log("Camera views, speed, brake, impact, reset and reduced motion passed");
}
