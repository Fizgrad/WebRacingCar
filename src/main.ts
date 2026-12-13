import type { RoadClearance } from "./track/clearance";
import { Quaternion } from "./babylon";
import { createRenderContext } from "./render/scene";
import { DrivingResolution } from "./render/resolution";
import { buildSky } from "./render/sky";
import { MemoryAtmosphere } from "./render/memoryAtmosphere";
import { createPhysicsWorld } from "./physics/world";
import {
  buildPlayerTrack,
  buildPresetTrack,
  type BuiltTrack,
} from "./track/builder";
import { buildGround } from "./track/ground";
import { buildEndlessTrack, type EndlessTrack } from "./track/streamer";
import { TrackDesigner } from "./track/designer";
import { createVehicle, type Vehicle } from "./vehicle/vehicle";
import { APEX_RS, type CarSpec } from "./vehicle/cars";
import { buildRoadside, type Roadside } from "./world/endlessProps";
import { buildCounty } from "./world/county/town";
import { buildDreamscape } from "./world/dreamscape";
import { MemoryRoad, memorySeedForPath } from "./world/memoryRoad";
import { Input } from "./game/input";
import { FollowCamera } from "./game/camera";
import { Minimap } from "./game/minimap";
import { DriveAudio } from "./game/audio";
import { mixer } from "./game/mixer";
import { DREAM_TRACKS } from "./game/score";
import { createMenu } from "./game/menu";
import { RaceTimer } from "./game/race";
import { createHud } from "./game/hud";
import { TireEffects } from "./game/tireEffects";

const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement | null;
const designHint = document.getElementById("designHint");
const designPanel = document.getElementById("designPanel");
const curveSlider = document.getElementById("curveSlider") as HTMLInputElement | null;
const segmentMode = document.getElementById("segmentMode") as HTMLSelectElement | null;
const closedTrackToggle = document.getElementById("closedTrackToggle") as HTMLInputElement | null;
const editorHintToggle = document.getElementById("editorHintToggle") as HTMLInputElement | null;
const clearTrackBtn = document.querySelector<HTMLButtonElement>("#clearTrackBtn");
const editorBack = document.getElementById("editorBack");
const smoothness = document.getElementById("smoothness");
const startTrackBtn = document.querySelector<HTMLButtonElement>("#startTrackBtn");
const designStats = document.getElementById("designStats");
const menuEl = document.getElementById("menu");
const appRoot = document.getElementById("app");
const musicTrack = document.getElementById("musicTrack") as HTMLSelectElement | null;
const musicToggle = document.getElementById("musicToggle") as HTMLButtonElement | null;
const musicStatus = document.getElementById("musicStatus");
const dreamCaption = document.getElementById("dreamCaption");
const intrusiveCaption = document.getElementById("intrusiveCaption");
const wreck = document.getElementById("wreck")!;
const restartRun = document.getElementById("restartRun")!;
const leaveRun = document.getElementById("leaveRun")!;
if (!canvas) throw new Error("renderCanvas not found");
if (!appRoot) throw new Error("#app not found");
if (!menuEl) throw new Error("#menu not found");

const ctx = createRenderContext(canvas);
const drivingResolution = new DrivingResolution(ctx.engine);
const phys = await createPhysicsWorld();

const dreamSky = buildSky(ctx);
const dreamscape = buildDreamscape(ctx);
const memoryAtmosphere = new MemoryAtmosphere(ctx.scene);
const ground = buildGround(ctx, phys);

const input = new Input();
const followCam = new FollowCamera(ctx.scene, phys);
const designer = new TrackDesigner(ctx.scene, ctx.engine, canvas);
const minimap = new Minimap(appRoot);
const updateHud = createHud(appRoot);
const sound = new DriveAudio();
const disposeMixer = mixer(sound);
const dreamRadio = sound.radio;
const tireEffects = new TireEffects(ctx);
let raceTimer: RaceTimer | null = null;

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
    musicToggle.title = label + " (M)";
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

type Mode = "menu" | "design" | "drive";
let mode: Mode = "menu";
let track: BuiltTrack | null = null;
let endless: EndlessTrack | null = null;
let endlessSeed: number | null = null;
let vehicle: Vehicle | null = null;
let roadside: Roadside | null = null;
let memoryRoad: MemoryRoad | null = null;
let selectedCar: CarSpec = APEX_RS;
let driveElapsed = 0;
let journeyDistance = 0;
let lastJourneyPosition: { x: number; z: number } | null = null;
let captionUntil = 0;
let intrusiveUntil = 0;
let nextIntrusionAt = 30;
let lastSiteCaption: string | undefined;
let intrusionIndex = 0;
let memoryIntensity = 0;
let memoryMood = 0;

const TEXT_QUIET_SECONDS = 30;
const AMBIENT_INTRUSIONS = [
  "不要回头\nDO NOT TURN AROUND",
  "你不在车里\nYOU ARE NOT IN THE CAR",
  "刚才少了一秒\nONE SECOND IS MISSING",
  "终点在看着你\nTHE FINISH IS WATCHING",
  "请保持做梦\nPLEASE REMAIN ASLEEP",
] as const;

function disposeMemoryRoad(): void {
  memoryRoad?.dispose();
  memoryRoad = null;
}

function resetDreamJourney(): void {
  wreck.hidden = true;
  driveElapsed = 0;
  journeyDistance = 0;
  lastJourneyPosition = null;
  captionUntil = 0;
  intrusiveUntil = 0;
  nextIntrusionAt = TEXT_QUIET_SECONDS;
  lastSiteCaption = undefined;
  intrusionIndex = 0;
  memoryIntensity = 0;
  memoryMood = 0;
  memoryAtmosphere.reset();
  appRoot!.style.setProperty("--memory-haze-opacity", "0");
  dreamCaption?.classList.remove("visible", "changing");
  if (dreamCaption) dreamCaption.textContent = "";
  intrusiveCaption?.classList.remove("visible");
  if (intrusiveCaption) intrusiveCaption.textContent = "";
  sound.stop();
}

function showDreamCaption(message: string, duration = 6.5): void {
  if (!dreamCaption) return;
  dreamCaption.textContent = message;
  dreamCaption.classList.add("visible");
  dreamCaption.classList.remove("changing");
  void dreamCaption.offsetWidth;
  dreamCaption.classList.add("changing");
  captionUntil = driveElapsed + duration;
}

function showIntrusiveCaption(message: string, duration = 1.75): void {
  if (!intrusiveCaption) return;
  intrusiveCaption.textContent = message;
  intrusiveCaption.classList.remove("visible");
  void intrusiveCaption.offsetWidth;
  intrusiveCaption.classList.add("visible");
  intrusiveUntil = driveElapsed + duration;
}

function installMemoryRoad(
  points: ReadonlyArray<{ x: number; z: number }>,
  seed: number,
  streaming: boolean,
  clearance: RoadClearance,
): void {
  disposeMemoryRoad();
  if (ctx.setting === "county") return;
  memoryRoad = new MemoryRoad(ctx, phys, { seed, streaming, clearance });
  memoryRoad.setCenterline(points);
}

// ── menu ──────────────────────────────────────────────────────────────────

const menu = createMenu(ctx, menuEl, {
  setting: (value) => {
    ctx.setting = value;
    const county = value === "county";
    appRoot.dataset.setting = value;
    memoryAtmosphere.reset();
    ctx.daylight.county = county;
    ctx.landscape.setCounty(county);
    dreamSky.setCounty(county);
    dreamscape.root.setEnabled(!county);
  },
  selectCar: (car) => { selectedCar = car; },
  preset: enterDriveModePreset,
  endless: enterDriveModeEndless,
  draw: enterDesignMode,
});

function showMenu(): void {
  drivingResolution.reset();
  mode = "menu";
  appRoot!.dataset.mode = mode;
  disposeMemoryRoad();
  if (vehicle) { vehicle.dispose(); vehicle = null; }
  if (track) { track.dispose(); track = null; }
  if (endless) { endless.dispose(); endless = null; }
  endlessSeed = null;
  if (roadside) { roadside.dispose(); roadside = null; }
  if (raceTimer) { raceTimer.dispose(); raceTimer = null; }
  tireEffects.clear();
  designer.deactivate();
  ground.showroom();
  ctx.scene.fogEnabled = true;
  dreamSky.root.setEnabled(true);
  designHint?.classList.remove("visible");
  designPanel?.classList.remove("visible");
  minimap.hide();
  resetDreamJourney();
  setMobileDrivingControlsVisible(false);
  dreamscape.root.setEnabled(ctx.setting === "valley");
  menu.show(selectedCar);
  syncRadioUi();
}

function setMobileDrivingControlsVisible(v: boolean): void {
  if (!isTouchDevice) return;
  mobileControls?.classList.toggle("driving", v);
  if (!v) input.releaseTouchControls();
}

// ── design mode (custom drawing) ──────────────────────────────────────────

function enterDesignMode(): void {
  mode = "design";
  appRoot!.dataset.mode = mode;
  disposeMemoryRoad();
  if (vehicle) { vehicle.dispose(); vehicle = null; }
  if (track) { track.dispose(); track = null; }
  if (endless) { endless.dispose(); endless = null; }
  endlessSeed = null;
  if (roadside) { roadside.dispose(); roadside = null; }
  if (raceTimer) { raceTimer.dispose(); raceTimer = null; }
  tireEffects.clear();
  ground.hide();
  ctx.scene.fogEnabled = false;
  dreamSky.root.setEnabled(false);
  designer.clear();
  designer.activate();
  dreamscape.root.setEnabled(false);
  designHint?.classList.toggle("visible", !!editorHintToggle?.checked);
  designPanel?.classList.add("visible");
  updateDesignStats();
  minimap.hide();
  resetDreamJourney();
  ctx.scene.clearColor.set(.155, .215, .24, 1);
  setMobileDrivingControlsVisible(false);
}

// ── drive mode ────────────────────────────────────────────────────────────

function landmarkNearby(x: number, z: number, padding: number): boolean {
  return memoryRoad?.blocksScenery(x, z, padding) ?? false;
}

function startDrive(built: BuiltTrack): void {
  endlessSeed = null;
  track = built;
  ctx.scene.fogEnabled = true;
  dreamSky.root.setEnabled(true);
  ground.follow(built.spawn.position);
  dreamscape.root.setEnabled(ctx.setting === "valley");
  const seed = memorySeedForPath(built.centerline) ^ (Math.random() * 0xffffffff);
  installMemoryRoad(built.centerline, seed, false, built.clearance);
  vehicle = createVehicle(ctx, phys, built.spawn, selectedCar);
  roadside = ctx.setting === "county" ? buildCounty(ctx, phys, built.clearance, seed, false) : buildRoadside(ctx, phys, {
    seed,
    exclusions: [{ x: built.spawn.position.x, z: built.spawn.position.z, radius: 14 }],
    clearance: built.clearance,
    occupied: landmarkNearby,
  });
  roadside.setCenterline(built.centerline);
  roadside.update(built.spawn.position);
  if (raceTimer) raceTimer.dispose();
  raceTimer = new RaceTimer(ctx.scene, built.centerline, built.closed);
  tireEffects.clear();
  followCam.reset();
  ctx.scene.activeCamera = followCam.camera;
  mode = "drive";
  appRoot!.dataset.mode = mode;
  designHint?.classList.remove("visible");
  designPanel?.classList.remove("visible");
  minimap.setCenterline(built.centerline, built.closed);
  minimap.show();
  resetDreamJourney();
  showDreamCaption(ctx.setting === "county" ? "回川县 · 一九九七年 / HUICHUAN, 1997" : "这条路记得你 / THE ROAD REMEMBERS", 7.5);
  setMobileDrivingControlsVisible(true);
}

function enterDriveModeFromDesigner(): void {
  const drawn = designer.deactivate();
  if (drawn.length < 2) { designer.activate(); return; }
  const built = buildPlayerTrack(ctx, phys, drawn, { closed: designer.isClosed() });
  if (!built) {
    designer.activate();
    if (designStats) designStats.textContent = "节点太近了，请拉开距离再试。";
    return;
  }
  startDrive(built);
}

function enterDriveModePreset(presetId: string): void {
  const built = buildPresetTrack(ctx, phys, presetId);
  if (!built) return;
  startDrive(built);
}

function enterDriveModeEndless(): void {
  disposeMemoryRoad();
  if (vehicle) { vehicle.dispose(); vehicle = null; }
  if (track) { track.dispose(); track = null; }
  if (endless) { endless.dispose(); endless = null; }
  if (roadside) { roadside.dispose(); roadside = null; }
  if (raceTimer) { raceTimer.dispose(); raceTimer = null; }
  tireEffects.clear();

  // Random seed every time. Could expose a seed input later.
  const seed = (Math.random() * 0xffffffff) >>> 0;
  endlessSeed = seed;
  const rebuilt = createEndlessWorld(seed);
  endless = rebuilt.stream;
  roadside = rebuilt.props;
  vehicle = createVehicle(ctx, phys, endless.spawn, selectedCar);
  followCam.reset();
  ctx.scene.activeCamera = followCam.camera;
  mode = "drive";
  appRoot!.dataset.mode = mode;
  designHint?.classList.remove("visible");
  designPanel?.classList.remove("visible");
  minimap.setCenterline(endless.centerline);
  minimap.show();
  resetDreamJourney();
  showDreamCaption(ctx.setting === "county" ? "回川县 · 末班车已开走 / LAST BUS HOME" : "一直走，直到公路忘记你 / DRIVE UNTIL THE ROAD FORGETS", 8.5);
  setMobileDrivingControlsVisible(true);
}

function createEndlessWorld(seed: number): {
  stream: EndlessTrack;
  props: Roadside;
} {
  const stream = buildEndlessTrack(ctx, phys, seed);
  ground.follow(stream.spawn.position);
  const spawn2d = { x: stream.spawn.position.x, z: stream.spawn.position.z };
  stream.update(spawn2d);
  installMemoryRoad(stream.centerline, seed ^ 0x6d2b79f5, true, stream.clearance);
  const props = ctx.setting === "county" ? buildCounty(ctx, phys, stream.clearance, seed, true) : buildRoadside(ctx, phys, {
    seed, clearance: stream.clearance, exclusions: stream.sceneryExclusions, streaming: true, occupied: landmarkNearby,
  });
  props.setCenterline(stream.centerline);
  props.update(spawn2d);
  return { stream, props };
}

function resetEndlessToStart(): void {
  if (!vehicle || endlessSeed == null) return;

  // The streamer has already disposed chunks far behind the car. Rebuilding
  // from the same seed restores the origin road and scenery without keeping
  // every visited chunk alive for the lifetime of the endless run.
  roadside?.dispose();
  roadside = null;
  disposeMemoryRoad();
  endless?.dispose();
  endless = null;

  const rebuilt = createEndlessWorld(endlessSeed);
  endless = rebuilt.stream;
  roadside = rebuilt.props;

  vehicle.reset(endless.spawn.position, endless.spawn.yaw);
  followCam.reset();
  ground.follow({ x: endless.spawn.position.x, z: endless.spawn.position.z });
  minimap.setCenterline(endless.centerline);
  resetDreamJourney();
  showDreamCaption("你回到了开始的地方 / YOU RETURNED TO THE BEGINNING", 7.5);
}

// ── input wiring ──────────────────────────────────────────────────────────

function updateDesignStats(): void {
  if (mode !== "design") return;
  if (designStats) designStats.textContent = designer.statsText();
  if (startTrackBtn) startTrackBtn.disabled = !designer.hasUsableStroke();
  if (clearTrackBtn) clearTrackBtn.disabled = !designer.keyPointCount();
  if (smoothness && curveSlider) smoothness.textContent = curveSlider.value + "%";
}

const onCurveInput = (): void => {
  const value = Number(curveSlider?.value ?? 65) / 100;
  designer.setCurve(value);
  updateDesignStats();
};
const onSegmentModeChange = (): void => {
  if (curveSlider) curveSlider.disabled = segmentMode?.value === "line";
  designer.setSegmentMode(segmentMode?.value === "line" ? "line" : "curve");
  updateDesignStats();
};
const onClosedTrackChange = (): void => {
  designer.setClosed(!!closedTrackToggle?.checked);
  updateDesignStats();
};
const onEditorHintToggle = (): void => {
  designHint?.classList.toggle("visible", !!editorHintToggle?.checked && mode === "design");
};
const onClearTrack = (): void => {
  designer.clear();
  updateDesignStats();
};
const onStartTrack = (): void => {
  if (mode === "design" && designer.hasUsableStroke()) enterDriveModeFromDesigner();
};
editorBack?.addEventListener("click", showMenu);
canvas.addEventListener("pointerup", updateDesignStats);
canvas.addEventListener("pointercancel", updateDesignStats);
curveSlider?.addEventListener("input", onCurveInput);
segmentMode?.addEventListener("change", onSegmentModeChange);
closedTrackToggle?.addEventListener("change", onClosedTrackChange);
editorHintToggle?.addEventListener("change", onEditorHintToggle);
clearTrackBtn?.addEventListener("click", onClearTrack);
startTrackBtn?.addEventListener("click", onStartTrack);

const onGlobalKeyDown = (e: KeyboardEvent): void => {
  sound.start();
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target instanceof HTMLSelectElement) return;
  if (e.target instanceof HTMLInputElement && e.target.closest("#mixer")) return;
  if (radioAutoStart && !dreamRadio.isPlaying && !(e.target instanceof Element && e.target.closest("#dreamRadio"))
      && ["Enter", "ArrowUp", "ArrowDown", "KeyW"].includes(e.code)) {
    dreamRadio.start();
    syncRadioUi();
  }
  if (e.code === "Enter" && !(e.target instanceof HTMLButtonElement)) {
    if (mode === "design" && designer.hasUsableStroke()) enterDriveModeFromDesigner();
  } else if (e.code === "KeyT") {
    if (mode === "drive") showMenu();
  } else if (e.code === "Escape") {
    if (mode === "design") showMenu();
  } else if (e.code === "KeyM" && !e.repeat) {
    dreamRadio.toggle();
    radioAutoStart = dreamRadio.isPlaying;
    syncRadioUi();
  }
};
window.addEventListener("keydown", onGlobalKeyDown);

const onResize = (): void => {
  ctx.engine.resize();
  menu.resize();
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

// Initial state: menu.
showMenu();

// ── render loop ───────────────────────────────────────────────────────────

const tmpQ = new Quaternion();
const ambienceOrigin = { x: 0, z: 0 };
let last = performance.now();
let frameCounter = 0;

ctx.engine.runRenderLoop(() => {
  const now = performance.now();
  const elapsed = (now - last) / 1000;
  const dt = Math.min(0.05, elapsed);
  const elapsedSeconds = now / 1000;
  last = now;

  input.update();
  frameCounter += 1;

  if (mode === "drive" && vehicle && (track || endless)) {
    drivingResolution.sample(elapsed);
    if (input.consumeReset()) {
      if (track) {
        roadside?.reset();
        phys.breakables.reset();
        ground.follow(track.spawn.position);
        roadside?.update(track.spawn.position);
        vehicle.reset(track.spawn.position, track.spawn.yaw);
        memoryRoad?.reset();
        resetDreamJourney();
        showDreamCaption("你回到了开始的地方 / YOU RETURNED TO THE BEGINNING", 7.5);
        followCam.reset();
      } else {
        resetEndlessToStart();
      }
      tireEffects.clear();
      raceTimer?.resetLap();
      setMobileDrivingControlsVisible(true);
    }
    const activeVehicle = vehicle;
    phys.step(dt, (fixedDt) => activeVehicle.update(fixedDt, input.state));
    vehicle.syncRender();
    const impact = vehicle.takeImpact();
    if (impact) sound.impact(impact);
    if (vehicle.wrecked && wreck.hidden) {
      wreck.hidden = false;
      setMobileDrivingControlsVisible(false);
      dreamCaption?.classList.remove("visible", "changing");
      intrusiveCaption?.classList.remove("visible");
      restartRun.focus({ preventScroll: true });
    }

    const r = vehicle.body.rotation();
    tmpQ.set(r.x, r.y, r.z, r.w);
    const pos = vehicle.body.translation();
    const siny = 2 * (r.w * r.y + r.x * r.z);
    const cosy = 1 - 2 * (r.y * r.y + r.x * r.x);
    const yaw = Math.atan2(siny, cosy);

    driveElapsed += dt;
    if (!vehicle.wrecked && lastJourneyPosition) {
      const delta = Math.hypot(pos.x - lastJourneyPosition.x, pos.z - lastJourneyPosition.z);
      if (delta < 12) journeyDistance += delta;
    }
    lastJourneyPosition = { x: pos.x, z: pos.z };

    // Keep the ground tile centred under the car so the world feels infinite.
    ground.follow({ x: pos.x, z: pos.z });

    // Endless mode: stream more chunks ahead, recycle behind.
    if (endless) {
      endless.update({ x: pos.x, z: pos.z });
      if (frameCounter % 15 === 0) {
        memoryRoad?.setCenterline(endless.centerline);
        roadside?.setCenterline(endless.centerline);
      }
      if (frameCounter % 30 === 0) minimap.setCenterline(endless.centerline);
    }
    roadside?.update(pos, driveElapsed);

    const textEventsEnabled = !vehicle.wrecked && driveElapsed >= TEXT_QUIET_SECONDS;
    const roadState = memoryRoad?.update(
      { x: pos.x, z: pos.z },
      elapsedSeconds,
      textEventsEnabled,
    );
    memoryIntensity = roadState?.intensity ?? 0;
    const atmosphere = memoryAtmosphere.update(driveElapsed, memoryIntensity);
    memoryMood = atmosphere.mood;
    const site = roadState?.sound ? null : roadside?.nearbySite(pos);
    // Town blocks can be just a second apart at speed. Keep a quiet gap
    // between lines and don't repeat a caption while parked at a landmark.
    if (textEventsEnabled && roadState?.caption) showDreamCaption(roadState.caption);
    else if (textEventsEnabled && atmosphere.caption) showDreamCaption(atmosphere.caption, 7.2);
    else if (textEventsEnabled && site?.caption && site.caption !== lastSiteCaption
        && Math.hypot(site.dx, site.dz) <= 23 && driveElapsed > captionUntil + 12
        && driveElapsed > intrusiveUntil + 2 && nextIntrusionAt - driveElapsed > 7) {
      showDreamCaption(site.caption);
      lastSiteCaption = site.caption;
    }

    appRoot!.style.setProperty(
      "--memory-haze-opacity",
      (memoryIntensity * 0.28).toFixed(3),
    );

    if (textEventsEnabled && roadState?.intrusion) {
      showIntrusiveCaption(roadState.intrusion);
      nextIntrusionAt = Math.max(nextIntrusionAt, driveElapsed + 14);
    } else if (textEventsEnabled && driveElapsed >= nextIntrusionAt) {
      const message = AMBIENT_INTRUSIONS[intrusionIndex % AMBIENT_INTRUSIONS.length];
      showIntrusiveCaption(message);
      intrusionIndex += 1;
      nextIntrusionAt = driveElapsed + 22 + ((intrusionIndex * 11) % 13);
    }

    const speed = vehicle.speedKmh() / 3.6;
    followCam.update(dt, vehicle.root.position, tmpQ, vehicle.body.linvel());
    ctx.landscape.aim(pos.x, pos.z, yaw);
    minimap.draw(pos.x, pos.z, yaw, speed, dt);
    if (!vehicle.wrecked) raceTimer?.update({ x: pos.x, z: pos.z, yaw }, dt);
    tireEffects.update(vehicle, yaw, speed, dt, selectedCar, impact);
    const dusk = .5 - .5 * Math.sin((memoryMood + .5) * Math.PI / 2);
    const source = roadState?.sound ?? site ?? null;
    sound.update(vehicle, selectedCar, speed, yaw, dusk, memoryIntensity, source);

    if (dreamCaption && driveElapsed > captionUntil) {
      dreamCaption.classList.remove("visible");
    }
    if (intrusiveCaption && driveElapsed > intrusiveUntil) {
      intrusiveCaption.classList.remove("visible");
    }

    if (musicStatus && frameCounter % 8 === 0) {
      const baseStatus = dreamRadio.isPlaying
        ? memoryIntensity > 0.48
          ? "SIGNAL BENDING"
          : atmosphere.chapterName
        : "DREAM RADIO";
      if (musicStatus.textContent !== baseStatus) musicStatus.textContent = baseStatus;
    }
  } else {
    input.consumeReset();
    memoryMood = mode === "menu" ? 2 : 0;
  }

  const ambienceFocus = vehicle?.root.position ?? ambienceOrigin;
  ctx.daylight.update(memoryMood, elapsedSeconds);
  if (ctx.setting === "county" && mode !== "design") {
    ctx.scene.fogColor.copyFrom(ctx.daylight.haze);
    ctx.scene.fogStart = 25;
    ctx.scene.fogEnd = 285;
  }
  dreamSky.update(ambienceFocus);
  if (mode !== "design" && ctx.setting === "valley") dreamscape.update(elapsedSeconds, ambienceFocus, mode === "menu");

  ctx.scene.render();

  if (mode === "drive" && vehicle) {
    updateHud(
      vehicle.speedKmh(), vehicle.gear, vehicle.rpm / selectedCar.redline,
      journeyDistance, raceTimer?.snapshot(), !vehicle.wrecked && !isTouchDevice && driveElapsed < 8, vehicle.damage,
    );
  }
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener("keydown", onGlobalKeyDown);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("pointerdown", onFirstPointerDown);
    btnMenu?.removeEventListener("click", onMobileMenuClick);
    btnReset?.removeEventListener("click", onMobileResetClick);
    restartRun.removeEventListener("click", onMobileResetClick);
    leaveRun.removeEventListener("click", onMobileMenuClick);
    btnTilt?.removeEventListener("click", onMobileTiltClick);
    editorBack?.removeEventListener("click", showMenu);
    canvas.removeEventListener("pointerup", updateDesignStats);
    canvas.removeEventListener("pointercancel", updateDesignStats);
    curveSlider?.removeEventListener("input", onCurveInput);
    segmentMode?.removeEventListener("change", onSegmentModeChange);
    closedTrackToggle?.removeEventListener("change", onClosedTrackChange);
    editorHintToggle?.removeEventListener("change", onEditorHintToggle);
    clearTrackBtn?.removeEventListener("click", onClearTrack);
    startTrackBtn?.removeEventListener("click", onStartTrack);
    musicTrack?.removeEventListener("change", onMusicTrackChange);
    musicToggle?.removeEventListener("click", onMusicToggle);
    menu.dispose();
    input.dispose();
    designer.dispose();
    minimap.dispose();
    disposeMixer();
    sound.dispose();
    tireEffects.dispose();
    if (raceTimer) raceTimer.dispose();
    if (vehicle) vehicle.dispose();
    if (track) track.dispose();
    if (endless) endless.dispose();
    if (roadside) roadside.dispose();
    if (memoryRoad) memoryRoad.dispose();
    ground.dispose();
    dreamscape.dispose();
    dreamSky.dispose();
    ctx.engine.stopRenderLoop();
    ctx.scene.dispose();
    ctx.engine.dispose();
    phys.dispose();
  });
}
