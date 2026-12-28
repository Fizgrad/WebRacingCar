// Feed repeatable frame intervals into the production controller. No vsync,
// real timer support or graphics device is required for these checks.
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({
  configFile: false, appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
const [{ DrivingResolution }, { RenderQuality }] = await Promise.all([
  server.ssrLoadModule("/src/render/resolution.ts"),
  server.ssrLoadModule("/src/render/quality.ts"),
]).finally(() => server.close());

let level = 1, dpr = 2, changes = 0;
const quality = new RenderQuality();
const resolution = new DrivingResolution({
  getHardwareScalingLevel: () => level,
  setHardwareScalingLevel(value) { level = value; changes++; },
}, quality, () => dpr);

let stamp = 0;
function run(fps, seconds, gpu, extra, timed = true) {
  for (let i = 0; i < Math.round(fps * seconds); ++i) {
    // The F3 panel is closed. A new GPU timer completes about every 180 ms.
    if (timed && !(i % Math.ceil(.18 * fps))) stamp++;
    resolution.sample(1 / fps, { cpu: 6, physics: 2, streaming: 1, gpu, gpuStamp: stamp, ...extra });
  }
  assert.ok(Math.abs(1 / level - resolution.density) < 1e-6);
  assert.ok(resolution.ratio <= 1 && resolution.ratio > 0);
}

// A late timer is a single observation, even if it remains visible for
// dozens of frames. Ignore isolated map uploads and delayed shaders too.
changes = 0;
run(60, 3.2, 80, { gpuPending: 8 }, false);
run(60, 1.2, 9);
run(10, .1, 83, { cpu: 77, streaming: 61 });
run(60, 4.1, 9);
assert.equal(changes, 0, "reallocated the canvas after a stale reading or a single stall");
assert.equal(quality.pressure, 0);

resolution.reset();
run(25, .84, 39);
assert.ok(resolution.ratio < .8, "persistent GPU overload reacted too late");
assert.equal(resolution.reason, "GPU");
run(25, .86, 39);
assert.equal(changes, 1, "reallocated the canvas before the previous change settled");
run(60, 22, 6);
assert.equal(resolution.ratio, 1, "did not restore detail at rest");

// A completed observation window must not straddle a map jump.
resolution.reset();
changes = 0;
run(45, 1.45, 20, { revision: 1 });
run(45, .32, 20, { revision: 2 });
run(60, 2, 8, { revision: 2 });
assert.equal(changes, 0, "pre-teleport samples contaminated the new scene");
run(39, 4, 9, { cpu: 21, physics: 8, revision: 2 });
assert.equal(quality.pressure, 1);
assert.equal(changes, 0, "reduced resolution under CPU load");

quality.viewDistance = "far";
run(39, 4, 9, { cpu: 21, physics: 8 });
assert.equal(quality.pressure, 0, "manual view distance accumulated automatic pressure");
assert.equal(changes, 0);
run(36, 10, 13);
assert.equal(changes, 2, "a compositor cap should cost just one probe and one rollback");
assert.equal(resolution.ratio, 1);
run(22, 7, 43);
assert.equal(resolution.density, .76);
assert.equal(quality.pressure, 0);
assert.equal(quality.range.skyline, 648);

resolution.setMode("fixed");
assert.equal(resolution.density, 1.5);
changes = 0;
run(23, 7, 49);
run(60, .5, 32, { gpuPending: 8 });
assert.equal(changes, 0, "fixed resolution was overridden by timer backlog");
resolution.setMode("auto");
resolution.select("quality");
run(24, 4, 38);
assert.equal(resolution.density, 2, "default high-quality photography should stay sharp");
resolution.setMode("adaptive");
run(24, 8, 37);
assert.equal(resolution.density, 1);
assert.equal(quality.preset, "quality");
assert.equal(quality.pressure, 0);
dpr = 1;
resolution.viewportChanged();
assert.equal(resolution.density, 1.4);
assert.equal(resolution.ratio, 1);
resolution.select("performance");
run(30, 8, 17);
run(120, 4, 7);
assert.equal(resolution.ratio, 1, "locked 30 Hz or high refresh lost detail");
run(28, 9, 32);
assert.equal(resolution.density, .68);
resolution.reset();
run(4, 6, 211, {}, false);
assert.equal(resolution.ratio, 1, "stalled timer looked like sustained overload");
run(4, 3, 211, { cpu: 24, physics: 9 });
assert.ok(resolution.ratio < 1, "ignored a confirmed sub-6 FPS GPU bottleneck");
console.log("Adaptive resolution passed overload, cap, CPU, jump, timer, viewport and policy checks");
