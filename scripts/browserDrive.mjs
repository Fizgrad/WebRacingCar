import { westCircuit } from "./fengjieDrive.mjs";

const two = n => Math.round(n * 100) / 100;
const average = values => values.reduce((sum, n) => sum + n, 0) / values.length;

function stats(intervals) {
  const ms = intervals.slice().sort((a, b) => b - a);
  const percentile = p => two(ms[ms.length - Math.ceil(p * ms.length)]);
  return {
    frames: ms.length,
    fps: two(1000 / average(ms)),
    low: two(1000 / average(ms.slice(0, Math.ceil(ms.length * .01)))),
    over33: ms.filter(t => t > 1000 / 30).length,
    over50: ms.filter(t => t > 50).length,
    p95Ms: percentile(.95),
    p99Ms: percentile(.99),
    worstMs: two(ms[0]),
  };
}

/** Test-only production build. Keep the browser's native frame scheduler,
 * renderer, Rapier world, streaming and adaptive resolution intact. */
export function runCircuit({
  ctx, world, phys, monitor, input, car, onRoad, relocate,
  followCam, drivingResolution, memoryAtmosphere, time, paused,
}) {
  const config = new URLSearchParams(location.search);
  const duration = Math.min(3600, Math.max(0, Number(config.get("seconds")) || 0));
  const approach = !duration && config.get("route") === "approach";
  const preset = ["quality", "performance"].includes(config.get("detail")) ? config.get("detail") : "balanced";
  const fixed = config.get("pixels") === "1";
  const { engine, scene, daylight } = ctx;
  const route = westCircuit(world.map, approach);
  const title = approach ? "夔州西路" : "西出口";
  drivingResolution.select(preset);
  // A control run uses one render pixel per CSS pixel and keeps the
  // selected scenery detail fixed. This switch exists in this build only.
  if (fixed) {
    drivingResolution.sample = () => {};
    engine.setHardwareScalingLevel(1);
  }
  followCam.select("chase");
  followCam.reducedMotion = false;
  memoryAtmosphere.hour = null;
  daylight.weather = "clear";
  relocate(onRoad(route.start, 9, route.start.at(9).yaw));

  const text = document.createElement("pre");
  text.style.cssText = "position:fixed;z-index:100;bottom:4%;left:50%;transform:translateX(-50%);margin:0;padding:8px 12px;border-radius:6px;color:#fff4dd;background:#1a182ce6;font:13px/1.6 monospace";
  text.textContent = title + "测试 · 准备中";
  document.body.append(text);
  const readings = [], intervals = [];
  let start, last, speed = 0, gap = 0, windowStart = 0, next = 0;
  let physics = 0, streaming = 0, streamingMax = 0;
  let cpu = 0, gpu = 0, gpuFrames = 0;
  const original = input.update.bind(input);
  const resume = () => { last = undefined; };
  document.addEventListener("visibilitychange", resume);
  // A menu reset would dispose the car whose transforms are measured.
  window.addEventListener("keydown", e => {
    if (e.code !== "F3") e.stopImmediatePropagation();
  }, true);
  for (const id of ["btnReset", "btnMenu", "openMap", "driveTools"]) {
    document.getElementById(id)?.style.setProperty("pointer-events", "none");
  }

  input.update = () => {
    original();
    Object.assign(input.state, { throttle: 0, brake: 0, steer: 0, handbrake: false, reset: false });
    if (document.hidden || paused()) return resume();
    if (start === undefined) {
      if (time() < 3 || world.stream.pending) return;
      start = time();
    }
    const now = performance.now(), elapsed = time() - start;
    const { progress, id, gap: distance } = route.update(car, input.state);
    speed = Math.max(speed, car.speedKmh());
    gap = Math.max(gap, distance);
    if (duration) daylight.weather = ["clear", "mist", "rain", "clear"][Math.floor(elapsed / 91) % 4];
    if (last !== undefined) {
      intervals.push(now - last);
      cpu += monitor.cpu;
      // The timer is asynchronous. Average the latest valid value seen by
      // each frame, just like the adaptive resolution controller.
      if (monitor.gpu > 0) {
        gpu += monitor.gpu;
        gpuFrames++;
      }
      physics += monitor.physics;
      streaming += monitor.streaming;
      streamingMax = Math.max(streamingMax, monitor.streaming);
    }
    last = now;
    const failed = car.damage > 0 || gap > 5 || (!duration && elapsed > 300);
    const done = failed || (duration ? elapsed >= duration : progress >= route.finish);
    if (elapsed >= next || done) {
      next = elapsed + .5;
      text.textContent = title + "  " + Math.floor(elapsed) + " s  ·  "
        + Math.floor(100 * (duration ? elapsed / duration : progress / route.finish)) + "%";
    }
    if ((done || elapsed >= 15 * (readings.length + 1)) && intervals.length > windowStart) {
      const n = intervals.length - windowStart;
      readings.push({
        seconds: two(elapsed), road: id, speedKmh: two(car.speedKmh()), weather: daylight.weather,
        ...stats(intervals.slice(windowStart)),
        cpuMs: two(cpu / n), gpuMs: gpuFrames ? two(gpu / gpuFrames) : null,
        physicsMs: two(physics / n), streamingMs: two(streaming / n), streamingMax: two(streamingMax),
        width: engine.getRenderWidth(), height: engine.getRenderHeight(), tier: daylight.quality.tier,
        meshes: scene.meshes.length, tiles: world.stream.loaded, colliders: phys.world.colliders.len(),
        heapMiB: performance.memory && two(performance.memory.usedJSHeapSize / 1048576),
      });
      windowStart = intervals.length;
      cpu = gpu = gpuFrames = 0;
      physics = streaming = streamingMax = 0;
    }
    if (!done) return;
    engine.stopRenderLoop();
    const result = {
      passed: !failed, preset, route: approach ? "approach" : "circuit", adaptive: !fixed,
      antialias: engine.getCreationOptions().antialias,
      viewport: [innerWidth, innerHeight], dpr: devicePixelRatio,
      seconds: two(elapsed), wallSeconds: two(intervals.reduce((a, b) => a + b, 0) / 1000),
      peakKmh: two(speed), gap: two(gap), damage: car.damage,
      ...stats(intervals), readings,
    };
    console.table(readings);
    text.style.bottom = "50%";
    text.style.transform = "translate(-50%,50%)";
    text.textContent = [
      title + (failed ? "测试 · 偏离路线、车损或超时" : "测试 · 完成"),
      result.seconds + " s   " + result.peakKmh + " km/h",
      result.fps + " FPS   1% low  " + result.low,
      ">33.3 ms  " + result.over33 + " / " + result.frames,
      "最长一帧  " + result.worstMs + " ms",
    ].join("\n");
    const download = document.createElement("a");
    download.style.cssText = "display:block;margin-top:8px;color:#ffbfd0";
    download.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }));
    download.download = "fengjie-drive.json";
    download.textContent = "保存测试数据 ↓";
    text.append(download);
  };
}
