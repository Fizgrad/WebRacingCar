import { createTrials } from "./game/trials";
import { createPhotography } from "./game/photo";
import { createSettings, readAntialias } from "./game/settings";
import { Quaternion } from "./babylon";
import { createRenderContext } from "./render/scene";
import { DrivingResolution } from "./render/resolution";
import { createWeather } from "./render/weather";
import { buildHorizon } from "./render/horizon";
import { MemoryAtmosphere } from "./render/memoryAtmosphere";
import { createPhysicsWorld } from "./physics/world";
import { buildFengjie, inCounty, namedStart, onRoad, scenicStart, type Arrival } from "./world/fengjie/world";
import type { MapData } from "./world/fengjie/network";
import { createVehicle, type Vehicle } from "./vehicle/vehicle";
import { APEX_RS, findCar, type CarSpec } from "./vehicle/cars";
import { Input } from "./game/input";
import { DriveMonitor } from "./game/performance";
import { FollowCamera } from "./game/camera";
import { Cartography, Minimap, type MapPose } from "./game/minimap";
import { createAtlas } from "./game/atlas";
import { DriveAudio } from "./game/audio";
import { mixer } from "./game/mixer";
import { DREAM_TRACKS } from "./game/score";
import { createMenu } from "./game/menu";
import { createHud } from "./game/hud";
import { TireEffects } from "./game/tireEffects";

const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement | null;
const menuEl = document.getElementById("menu");
const appRoot = document.getElementById("app");
const musicTrack = document.getElementById("musicTrack") as HTMLSelectElement | null;
const musicToggle = document.getElementById("musicToggle") as HTMLButtonElement | null;
const musicStatus = document.getElementById("musicStatus");
const dreamCaption = document.getElementById("dreamCaption");
const wreck = document.getElementById("wreck")!;
const restartRun = document.getElementById("restartRun")!;
const leaveRun = document.getElementById("leaveRun")!;
if (!canvas) throw new Error("renderCanvas not found");
if (!appRoot) throw new Error("#app not found");
if (!menuEl) throw new Error("#menu not found");

async function loadMap(): Promise<MapData> {
  // New routes refer to specific road indices. Use the same map revision
  // as the preload, including when returning from a cached Pages build.
  const response = await fetch(document.querySelector<HTMLLinkElement>("#mapData")!.href);
  if (!response.ok) throw new Error("地图加载失败 " + response.status);
  return response.json();
}

const loading = document.getElementById("loading")!;
const [data, phys] = await Promise.all([loadMap(), createPhysicsWorld()]).catch((error: unknown) => {
  loading.textContent = "地图加载失败，请刷新重试";
  throw error;
});
const ctx = createRenderContext(canvas, readAntialias());
const drivingResolution = new DrivingResolution(ctx.engine, ctx.daylight.quality);
const horizon = buildHorizon(ctx);
const memoryAtmosphere = new MemoryAtmosphere();
const world = buildFengjie(ctx, phys, data);
const request = new URLSearchParams(location.search);
const requestedStart = namedStart(world.map, request.get("start"));
const departure = requestedStart ?? scenicStart(world.map);
menuEl.querySelector("#roamStart")!.textContent = departure.name;
const weather = createWeather(ctx);
const monitor = new DriveMonitor(ctx.engine, ctx.scene, phys, world.stream, ctx.daylight.quality);
const input = new Input();
const followCam = new FollowCamera(ctx.scene, phys);
const chart = new Cartography(world.map, data.relief);
const minimap = new Minimap(chart);
const updateHud = createHud(appRoot);
const sound = new DriveAudio();
const disposeMixer = mixer(sound);
const dreamRadio = sound.radio;
const tireEffects = new TireEffects(ctx);

musicTrack?.replaceChildren();
for (const trackOption of DREAM_TRACKS) {
  const option = document.createElement("option");
  option.value = trackOption.id;
  option.textContent = trackOption.label;
  musicTrack?.appendChild(option);
}

function syncRadioUi(): void {
  const playing = dreamRadio.isPlaying;
  if (musicTrack) musicTrack.value = dreamRadio.currentTrack;
  if (musicToggle) {
    const label = playing ? "暂停电台" : "播放电台";
    musicToggle.setAttribute("aria-label", label);
    musicToggle.title = label + " (G)";
    musicToggle.setAttribute("aria-pressed", playing ? "true" : "false");
  }
  if (musicStatus) {
    musicStatus.textContent = playing ? "ON AIR · TAPE" : "DREAM RADIO";
  }
  document.getElementById("dreamRadio")?.classList.toggle("playing", playing);
}

const onMusicTrackChange = (): void => {
  const value = musicTrack?.value;
  if (value) dreamRadio.setTrack(value);
  if (mode === "drive") musicTrack?.blur();
  syncRadioUi();
};
let radioAutoStart = true;
const onMusicToggle = (event: MouseEvent): void => {
  if (event.detail > 0) musicToggle?.blur();
  dreamRadio.toggle();
  radioAutoStart = dreamRadio.isPlaying;
  syncRadioUi();
};
musicTrack?.addEventListener("change", onMusicTrackChange);
musicToggle?.addEventListener("click", onMusicToggle);
syncRadioUi();

// ── mobile touch controls ──────────────────────────────────────────────────

const isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;
const hasMotion = typeof DeviceOrientationEvent !== "undefined";

const btnThrottle = document.getElementById("btnThrottle");
const btnBrake = document.getElementById("btnBrake");
const btnSteerLeft = document.getElementById("btnSteerLeft");
const btnSteerRight = document.getElementById("btnSteerRight");
const btnHandbrake = document.getElementById("btnHandbrake");
const btnReset = document.getElementById("btnReset");
const btnTilt = document.getElementById("btnTilt");
const btnMenu = document.getElementById("btnMenu");
const mobileControls = document.getElementById("mobileControls");

const onMobileMenuClick = (): void => {
  if (mode === "drive") showMenu();
};
const onMobileResetClick = (): void => {
  if (mode === "drive") input.triggerReset();
};
restartRun.addEventListener("click", onMobileResetClick);
leaveRun.addEventListener("click", onMobileMenuClick);
const onMobileTiltClick = async (): Promise<void> => {
  if (!btnTilt) return;
  (btnTilt as HTMLButtonElement).disabled = true;
  const enabled = await input.requestMotion();
  (btnTilt as HTMLButtonElement).disabled = false;
  btnTilt.classList.toggle("active", enabled);
  btnTilt.setAttribute("aria-pressed", enabled ? "true" : "false");
  btnTilt.textContent = enabled ? "已开启" : "不可用";
};

appRoot.classList.toggle("touch", isTouchDevice);
if (isTouchDevice && mobileControls) {
  mobileControls.classList.add("visible");

  if (btnThrottle) input.bindThrottle(btnThrottle);
  if (btnBrake) input.bindBrake(btnBrake);
  if (btnSteerLeft) input.bindSteerLeft(btnSteerLeft);
  if (btnSteerRight) input.bindSteerRight(btnSteerRight);
  if (btnHandbrake) input.bindHandbrake(btnHandbrake);

  if (btnMenu) btnMenu.addEventListener("click", onMobileMenuClick);
  if (btnReset) btnReset.addEventListener("click", onMobileResetClick);
  if (btnTilt) {
    (btnTilt as HTMLElement).hidden = !hasMotion;
    if (hasMotion) btnTilt.addEventListener("click", onMobileTiltClick);
  }
}

let mode: "menu" | "drive" = "menu";
let selectedCar = findCar(request.get("car") ?? "") ?? APEX_RS;
let vehicle: Vehicle | null = null;
let pose: MapPose | undefined;
let driveElapsed = 0;
let journeyDistance = 0;
let captionUntil = 0;
let memoryMood = 2;
let nextSky = 0, nextChapter = 0;
let chapter = "FAMILIAR AFTERNOON";
const menu = createMenu(ctx, menuEl, world.spawn, startDrive);
function suspend() {
  input.clear();
  sound.stop();
  monitor.reset();
}
const settings = createSettings(ctx.daylight, memoryAtmosphere, drivingResolution, followCam, monitor,
  suspend, () => {
    nextSky = nextChapter = 0;
    if (vehicle && !settings.visible) {
      input.clear();
      monitor.reset();
    }
  }, text => showDreamCaption(text, 2));
const trials = createTrials(ctx.scene, chart, {
  pause: suspend,
  currentCar: () => mode === "menu" ? menu.car : selectedCar,
  launch(car, arrival) {
    if (mode === "menu") menu.close();
    input.clear();
    vehicle?.dispose();
    tireEffects.clear();
    wreck.hidden = true;
    dreamCaption?.classList.remove("visible");
    startDrive(car, arrival);
  },
  park: recover,
});
const atlas = createAtlas(chart, () => pose, suspend, (spawn, name) => {
  if (trials.run) trials.clear();
  const arrived = relocate(spawn);
  showDreamCaption(arrived === spawn ? name : "落点有障碍，已在附近道路重生", 4);
}, trials);

const photo = createPhotography(followCam.camera, canvas, {
  enter() {
    if (!vehicle) return;
    suspend();
    return vehicle.root.position;
  },
  leave() {
    input.clear();
    followCam.reset();
    monitor.reset();
    if (vehicle) followCam.update(0, vehicle.root.position, vehicle.root.rotationQuaternion!, vehicle.body.linvel(), vehicle);
  },
  settings: settings.toggle,
  blocked: () => settings.visible || atlas.visible || trials.visible,
  ground: (x,z) => world.map.ground(x,z,world.map.nearest(x,z,38,"land")),
});

function showDreamCaption(message: string, duration = 6.5): void {
  if (!dreamCaption) return;
  dreamCaption.textContent = message;
  dreamCaption.classList.add("visible");
  dreamCaption.classList.remove("changing");
  void dreamCaption.offsetWidth;
  dreamCaption.classList.add("changing");
  captionUntil = driveElapsed + duration;
}

function setMobileDrivingControlsVisible(v: boolean): void {
  if (!isTouchDevice) return;
  mobileControls?.classList.toggle("driving", v);
  if (!v) input.releaseTouchControls();
}

function showMenu(): void {
  if (trials.run) trials.clear();
  mode = "menu";
  appRoot!.dataset.mode = mode;
  vehicle?.dispose();
  vehicle = null;
  pose = undefined;
  tireEffects.clear();
  drivingResolution.reset();
  dreamCaption?.classList.remove("visible", "changing");
  wreck.hidden = true;
  setMobileDrivingControlsVisible(false);
  world.reset(world.spawn.position);
  memoryMood = 2;
  nextSky = 0;
  sound.stop();
  menu.show(selectedCar);
  syncRadioUi();
}

function startDrive(car: CarSpec, raceStart?: Arrival): void {
  selectedCar = car;
  const start = world.arrive(raceStart ?? departure.arrival, car);
  followCam.car = car;
  settings.sync();
  vehicle = createVehicle(ctx, phys, start, selectedCar);
  phys.world.updateSceneQueries();
  monitor.reset();
  mode = "drive";
  appRoot!.dataset.mode = mode;
  driveElapsed = journeyDistance = hudDue = nextChapter = nextSky = 0;
  memoryMood = 1;
  pose = { x: start.position.x, y: start.position.y, z: start.position.z, yaw: start.yaw };
  followCam.reset(start.viewYaw);
  ctx.scene.activeCamera = followCam.camera;
  setMobileDrivingControlsVisible(true);
  if (!raceStart) showDreamCaption("重庆 · 奉节县　/　" + departure.name, 6);
}

function relocate(point: Arrival) {
  if (!vehicle) return;
  const spawn = world.arrive(point, selectedCar);
  monitor.reset();
  hudDue = 0;
  vehicle.reset(spawn.position, spawn.yaw);
  pose = { x: spawn.position.x, y: spawn.position.y, z: spawn.position.z, yaw: spawn.yaw };
  // A water recovery can happen after this frame's physics and render sync.
  vehicle.syncRender();
  followCam.reset(spawn.viewYaw);
  followCam.update(0, vehicle.root.position, vehicle.root.rotationQuaternion!, vehicle.body.linvel());
  ctx.landscape.aim(pose.x, pose.z, pose.yaw);
  tireEffects.clear();
  wreck.hidden = true;
  setMobileDrivingControlsVisible(true);
  dreamCaption?.classList.remove("visible", "changing");
  return spawn;
}

function recover() {
  if (!pose) return;
  const nearest = world.map.nearest(pose.x, pose.z, Infinity, pose.y);
  relocate(nearest ? onRoad(nearest.road, nearest.s, pose.yaw) : world.spawn);
}

const onGlobalKeyDown = (e: KeyboardEvent): void => {
  if (trials.visible || e.defaultPrevented) return;
  if (e.code === "F3" && !e.altKey && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    if (!e.repeat) { monitor.toggle(); settings.sync(); }
    return;
  }
  if (e.code === "F2" && !atlas.visible && !e.altKey && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    if (!e.repeat) settings.toggle();
    return;
  }
  if (settings.visible || photo.active) return;
  sound.start();
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target instanceof HTMLSelectElement) return;
  if (e.target instanceof HTMLInputElement && e.target.closest("#mixer")) return;
  if (radioAutoStart && !dreamRadio.isPlaying && !(e.target instanceof Element && e.target.closest("#dreamRadio"))
      && ["Enter", "ArrowUp", "ArrowDown", "KeyW"].includes(e.code)) {
    dreamRadio.start();
    syncRadioUi();
  }
  if ((e.code === "KeyJ" || (trials.run && e.code === "Escape")) && !atlas.visible) {
    e.preventDefault();
    trials.open();
  } else if (e.code === "KeyP" && mode === "drive" && !atlas.visible) {
    photo.toggle();
  } else if (e.code === "KeyV" && mode === "drive" && !atlas.visible) {
    settings.cycle();
  } else if (e.code === "KeyM" && mode === "drive") {
    atlas.toggle();
  } else if (e.code === "KeyT" && mode === "drive" && !atlas.visible) {
    showMenu();
  } else if (e.code === "KeyG") {
    dreamRadio.toggle();
    radioAutoStart = dreamRadio.isPlaying;
    syncRadioUi();
  }
};
window.addEventListener("keydown", onGlobalKeyDown);

const onResize = (): void => {
  monitor.reset();
  drivingResolution.viewportChanged();
  ctx.engine.resize();
  menu.resize();
  atlas.resize();
};
window.addEventListener("resize", onResize);

const onFirstPointerDown = (event: PointerEvent): void => {
  sound.start();
  const target = event.target;
  if (target instanceof Element && target.closest("#dreamRadio")) return;
  if (radioAutoStart) dreamRadio.start();
  syncRadioUi();
  window.removeEventListener("pointerdown", onFirstPointerDown);
};
window.addEventListener("pointerdown", onFirstPointerDown);

showMenu();
loading.hidden = true;
const trialId = request.get("trial");
const firstCourse = trials.courses.find(c => c.info.id === trialId);
if (firstCourse) trials.open(firstCourse);

const tmpQ = new Quaternion();
let last = performance.now();
const onVisibilityChange = () => {
  last = performance.now();
  monitor.reset();
  if (document.hidden) input.clear();
};
document.addEventListener("visibilitychange", onVisibilityChange);
let hudDue = 0, sceneryTime = 0;

function drive(car: Vehicle, dt: number) {
  const run = trials.run;
  if (input.consumeReset()) {
    if (run) return trials.retry();
    recover();
  }
  const beforePhysics = performance.now();
  if (run && run.countdown > 0) {
    run.countdown = Math.max(0,run.countdown - dt);
  } else {
    phys.step(dt, fixed => car.update(fixed, input.state),
      run && !car.wrecked ? fixed => {
        if (!car.wrecked) run.advance(car.body.translation(),fixed);
      } : undefined);
  }
  monitor.physics = performance.now() - beforePhysics;
  car.syncRender();
  const impact = car.takeImpact();
  if (impact) sound.impact(impact);
  const r = car.body.rotation();
  tmpQ.set(r.x, r.y, r.z, r.w);
  const { x, y, z } = car.body.translation();
  const yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
  driveElapsed += dt;
  if (!car.wrecked && pose) {
    const delta = Math.hypot(x - pose.x, z - pose.z);
    if (delta < 12) journeyDistance += delta;
  }
  pose = { x, y, z, yaw };

  // Water is below every street, including the approaches to the bridges.
  // The relief has a generous off-road margin beyond the outermost roads.
  if (y < .3 || !inCounty(pose)) {
    if (run) return trials.retry();
    recover();
    showDreamCaption("已回到附近道路", 3);
    return;
  }
  if (run) trials.frame();
  if (car.wrecked && wreck.hidden && !run?.complete) {
    wreck.hidden = false;
    setMobileDrivingControlsVisible(false);
    dreamCaption?.classList.remove("visible");
    restartRun.focus({ preventScroll: true });
  }
  const beforeStream = performance.now();
  const velocity = car.body.linvel();
  weather.velocity.set(velocity.x, velocity.y, velocity.z);
  world.follow(pose, driveElapsed, velocity);
  monitor.streaming = performance.now() - beforeStream;
  if (driveElapsed >= nextChapter) {
    const atmosphere = memoryAtmosphere.update(driveElapsed);
    memoryMood = atmosphere.mood;
    chapter = atmosphere.chapterName;
    nextChapter = driveElapsed + 1/16;
  }
  if (driveElapsed > captionUntil) dreamCaption?.classList.remove("visible");

  const kmh = car.speedKmh(), speed = kmh / 3.6;
  followCam.update(dt, car.root.position, tmpQ, velocity, car, impact);
  ctx.landscape.aim(x, z, yaw);
  tireEffects.update(car, yaw, speed, dt, selectedCar, impact);
  const dusk = 1 - ctx.daylight.climate.x;
  sound.update(car, selectedCar, speed, dusk);
  const status = dreamRadio.isPlaying ? chapter : "DREAM RADIO";
  if (musicStatus && musicStatus.textContent !== status) musicStatus.textContent = status;
  hudDue -= dt;
  if (hudDue <= .001 || car.wrecked) {
    if (run) trials.hud(pose,speed);
    updateHud(kmh, car.gear, car.rpm / selectedCar.redline,
      journeyDistance, !run && !requestedStart && !car.wrecked && !isTouchDevice && driveElapsed < 9, car.damage);
    hudDue = 1/25 + Math.min(0, hudDue);
  }
  minimap.draw(pose, speed, dt);
}

ctx.engine.runRenderLoop(() => {
  const now = performance.now();
  const elapsed = (now - last) / 1000;
  last = now;
  input.update();
  if (atlas.visible || trials.visible || document.hidden) {
    input.consumeReset();
    if (!document.hidden) {
      const target = atlas.visible ? atlas.destination : trials.destination;
      if (target) world.prepare(target);
    }
    return;
  }
  monitor.begin(now, elapsed);
  const paused = settings.visible || photo.active;
  if (!paused) sceneryTime += Math.min(.1,elapsed);
  if (vehicle && !paused) drivingResolution.sample(elapsed, monitor);
  monitor.physics = monitor.streaming = 0;
  if (vehicle && !paused) {
    drive(vehicle, Math.min(.05, elapsed));
  } else {
    input.consumeReset();
    const start = performance.now();
    if (vehicle && pose) {
      const velocity = vehicle.body.linvel();
      if (photo.active) {
        if (!settings.visible) photo.update(Math.min(.05, elapsed));
      } else followCam.update(0, vehicle.root.position, vehicle.root.rotationQuaternion!, velocity, vehicle);
      world.follow(pose, driveElapsed, velocity);
    } else if (settings.visible || world.stream.pending) world.follow(world.spawn.position, 0);
    else world.prepare(departure.arrival.position);
    monitor.streaming = performance.now()-start;
  }

  if (now >= nextSky) {
    ctx.daylight.update(memoryAtmosphere.hour ?? memoryMood, sceneryTime);
    ctx.scene.fogColor.copyFrom(ctx.daylight.haze);
    ctx.scene.clearColor.set(ctx.daylight.haze.r, ctx.daylight.haze.g, ctx.daylight.haze.b, 1);
    ctx.scene.fogStart = 25;
    ctx.scene.fogEnd = 246 - 21*ctx.daylight.climate.y;
    nextSky = now + 1000/17;
  } else ctx.daylight.animate(sceneryTime);
  horizon.mesh.position.copyFrom(photo.active ? followCam.camera.position : vehicle?.root.position ?? world.spawn.position);
  if (!vehicle || photo.active) weather.velocity.setAll(0);
  weather.update(sceneryTime, vehicle?.root.position, pose?.yaw);
  monitor.beforeRender();
  ctx.scene.render();
  if (photo.active) photo.afterRender();
  monitor.end(vehicle?.speedKmh() ?? 0);
});

import.meta.hot?.dispose(() => {
  ctx.engine.stopRenderLoop();
  document.removeEventListener("visibilitychange", onVisibilityChange);
  window.removeEventListener("keydown", onGlobalKeyDown);
  window.removeEventListener("resize", onResize);
  window.removeEventListener("pointerdown", onFirstPointerDown);
  btnMenu?.removeEventListener("click", onMobileMenuClick);
  btnReset?.removeEventListener("click", onMobileResetClick);
  restartRun.removeEventListener("click", onMobileResetClick);
  leaveRun.removeEventListener("click", onMobileMenuClick);
  btnTilt?.removeEventListener("click", onMobileTiltClick);
  musicTrack?.removeEventListener("change", onMusicTrackChange);
  musicToggle?.removeEventListener("click", onMusicToggle);
  trials.dispose();
  atlas.dispose();
  settings.dispose();
  photo.dispose();
  menu.dispose();
  input.dispose();
  disposeMixer();
  sound.dispose();
  tireEffects.dispose();
  weather.dispose();
  vehicle?.dispose();
  world.dispose();
  ctx.scene.dispose();
  ctx.engine.dispose();
  phys.dispose();
});
