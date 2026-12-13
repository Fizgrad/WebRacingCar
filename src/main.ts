import { Quaternion, Vector3 } from "./babylon";
import { createRenderContext } from "./render/scene";
import { DrivingResolution } from "./render/resolution";
import { buildSky } from "./render/sky";
import { MemoryAtmosphere } from "./render/memoryAtmosphere";
import { createPhysicsWorld } from "./physics/world";
import {
  buildGround,
  buildPlayerTrack,
  buildPresetTrack,
  PRESETS,
  type BuiltTrack,
  type Ground,
} from "./track/builder";
import { buildEndlessTrack, type EndlessTrack } from "./track/streamer";
import { TrackDesigner } from "./track/designer";
import { createVehicle, type Vehicle } from "./vehicle/vehicle";
import { CARS, APEX_RS, type CarSpec } from "./vehicle/cars";
import { buildVegetation, type Vegetation } from "./world/vegetation";
import { buildEndlessProps, type EndlessProps } from "./world/endlessProps";
import { buildTerrainFeatures, type TerrainFeatures } from "./world/terrain";
import { buildDreamscape } from "./world/dreamscape";
import { MemoryRoad, memorySeedForPath } from "./world/memoryRoad";
import { Input } from "./game/input";
import { FollowCamera } from "./game/camera";
import { Minimap } from "./game/minimap";
import {
  DREAM_TRACKS,
  DreamRadio,
  EngineAudio,
  TireScreech,
  type DreamTrackId,
} from "./game/audio";
import { createCarPreview, type CarPreview } from "./game/carPreview";
import { RaceTimer, formatLap } from "./game/race";
import { TireEffects } from "./game/tireEffects";
import { UiFracture } from "./game/uiFracture";

const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement | null;
const hud = document.getElementById("hud");
const designHint = document.getElementById("designHint");
const designPanel = document.getElementById("designPanel");
const curveSlider = document.getElementById("curveSlider") as HTMLInputElement | null;
const segmentMode = document.getElementById("segmentMode") as HTMLSelectElement | null;
const closedTrackToggle = document.getElementById("closedTrackToggle") as HTMLInputElement | null;
const editorHintToggle = document.getElementById("editorHintToggle") as HTMLInputElement | null;
const clearTrackBtn = document.getElementById("clearTrackBtn");
const startTrackBtn = document.getElementById("startTrackBtn");
const designStats = document.getElementById("designStats");
const menuEl = document.getElementById("menu");
const appRoot = document.getElementById("app");
const musicTrack = document.getElementById("musicTrack") as HTMLSelectElement | null;
const musicToggle = document.getElementById("musicToggle") as HTMLButtonElement | null;
const musicStatus = document.getElementById("musicStatus");
const dreamCaption = document.getElementById("dreamCaption");
const intrusiveCaption = document.getElementById("intrusiveCaption");
if (!canvas) throw new Error("renderCanvas not found");
if (!appRoot) throw new Error("#app not found");
if (!menuEl) throw new Error("#menu not found");

const ctx = createRenderContext(canvas);
const drivingResolution = new DrivingResolution(ctx.engine);
const phys = await createPhysicsWorld();

const dreamSky = buildSky(ctx);
const dreamscape = buildDreamscape(ctx.scene);
const memoryAtmosphere = new MemoryAtmosphere(ctx.scene);
const ground: Ground = buildGround(ctx, phys);

const input = new Input();
const followCam = new FollowCamera(ctx.scene);
const designer = new TrackDesigner(ctx.scene, ctx.engine, canvas);
const minimap = new Minimap(appRoot);
const uiFracture = new UiFracture(appRoot, hud);
const engineAudio = new EngineAudio();
const dreamRadio = new DreamRadio(engineAudio.ctx);
const tireScreech = new TireScreech(engineAudio.ctx);
const tireEffects = new TireEffects(ctx.scene);
let raceTimer: RaceTimer | null = null;

for (const trackOption of DREAM_TRACKS) {
  const option = document.createElement("option");
  option.value = trackOption.id;
  option.textContent = trackOption.label;
  musicTrack?.appendChild(option);
}

function isDreamTrackId(value: string): value is DreamTrackId {
  return DREAM_TRACKS.some((trackOption) => trackOption.id === value);
}

function syncRadioUi(): void {
  const playing = dreamRadio.isPlaying;
  if (musicTrack) musicTrack.value = dreamRadio.currentTrack;
  if (musicToggle) {
    musicToggle.textContent = playing ? "PAUSE" : "PLAY";
    musicToggle.setAttribute("aria-pressed", playing ? "true" : "false");
  }
  if (musicStatus) {
    musicStatus.textContent = playing ? "ON AIR · 实时合成" : "SIGNAL SLEEPING";
  }
  document.getElementById("dreamRadio")?.classList.toggle("playing", playing);
}

const onMusicTrackChange = (): void => {
  const value = musicTrack?.value;
  if (value && isDreamTrackId(value)) dreamRadio.setTrack(value);
  syncRadioUi();
};
let radioAutoStart = true;
const onMusicToggle = (): void => {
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
const onMobileTiltClick = async (): Promise<void> => {
  if (!btnTilt) return;
  (btnTilt as HTMLButtonElement).disabled = true;
  const enabled = await input.requestMotion();
  (btnTilt as HTMLButtonElement).disabled = false;
  btnTilt.classList.toggle("active", enabled);
  btnTilt.setAttribute("aria-pressed", enabled ? "true" : "false");
  btnTilt.textContent = enabled ? "TILT ON" : "TILT N/A";
};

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
let vegetation: Vegetation | null = null;
let terrainFeatures: TerrainFeatures | null = null;
let endlessProps: EndlessProps | null = null;
let memoryRoad: MemoryRoad | null = null;
let selectedCar: CarSpec = APEX_RS;
let carPreviews: CarPreview[] = [];
let driveElapsed = 0;
let journeyDistance = 0;
let lastJourneyPosition: { x: number; z: number } | null = null;
let captionUntil = 0;
let intrusiveUntil = 0;
let nextIntrusionAt = 30;
let intrusionIndex = 0;
let memoryIntensity = 0;
let uiFractureAmount = 0;
let memoryMood = 0;
let ambientCycleStartedAt: number | null = null;
let landmarkSignalStartedAt: number | null = null;
let suddenGlitchIndex = 0;
let nextSuddenGlitchAt = 8;
let suddenGlitchStartedAt = 0;
let suddenGlitchUntil = 0;
let suddenGlitchStrength = 0;
let dreamCaptionSource = dreamCaption?.textContent ?? "";
let intrusiveCaptionSource = "";

const TEXT_QUIET_SECONDS = 30;
const AMBIENT_FRACTURE_ENABLED = false;
const AMBIENT_CYCLE_SECONDS = 30;
const AMBIENT_FRACTURE_MIN = 0.04;
const AMBIENT_FRACTURE_MAX = 0.3;
const LANDMARK_SIGNAL_ATTACK_SECONDS = 0.07;
const LANDMARK_SIGNAL_HOLD_SECONDS = 0.1;
const LANDMARK_SIGNAL_RELEASE_SECONDS = 0.18;
const SUDDEN_GLITCH_GAPS = [13, 19, 11, 21, 15] as const;
const SUDDEN_GLITCH_DURATIONS = [0.18, 0.28, 0.16, 0.42, 0.24] as const;
const SUDDEN_GLITCH_STRENGTHS = [0.48, 0.72, 0.58, 0.86, 0.66] as const;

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
  driveElapsed = 0;
  journeyDistance = 0;
  lastJourneyPosition = null;
  captionUntil = 0;
  intrusiveUntil = 0;
  nextIntrusionAt = TEXT_QUIET_SECONDS;
  intrusionIndex = 0;
  memoryIntensity = 0;
  uiFractureAmount = 0;
  memoryMood = 0;
  ambientCycleStartedAt = null;
  landmarkSignalStartedAt = null;
  suddenGlitchIndex = 0;
  nextSuddenGlitchAt = 8;
  suddenGlitchStartedAt = 0;
  suddenGlitchUntil = 0;
  suddenGlitchStrength = 0;
  intrusiveCaptionSource = "";
  memoryAtmosphere.reset();
  uiFracture.reset();
  minimap.setFracture(0);
  appRoot!.style.setProperty("--memory-haze-opacity", "0");
  intrusiveCaption?.classList.remove("visible");
  if (intrusiveCaption) intrusiveCaption.textContent = "";
  dreamRadio.updateDreamState(0, performance.now() / 1000);
  engineAudio.setDreamIntensity(0);
}

function showDreamCaption(message: string, duration = 6.5): void {
  if (!dreamCaption) return;
  dreamCaptionSource = message;
  dreamCaption.textContent = message;
  dreamCaption.classList.add("visible");
  dreamCaption.classList.remove("changing");
  void dreamCaption.offsetWidth;
  dreamCaption.classList.add("changing");
  captionUntil = driveElapsed + duration;
}

function showIntrusiveCaption(message: string, duration = 1.75): void {
  if (!intrusiveCaption) return;
  intrusiveCaptionSource = message;
  intrusiveCaption.textContent = message;
  intrusiveCaption.classList.remove("visible");
  void intrusiveCaption.offsetWidth;
  intrusiveCaption.classList.add("visible");
  intrusiveUntil = driveElapsed + duration;
}

function applyAmbientFractureCycle(progress: number): number {
  const limitedAmount = clamp01(progress) * AMBIENT_FRACTURE_MAX;
  if (progress < 0.995) {
    ambientCycleStartedAt = null;
    return limitedAmount;
  }

  ambientCycleStartedAt ??= driveElapsed;
  const phase = (driveElapsed - ambientCycleStartedAt) % AMBIENT_CYCLE_SECONDS;
  if (phase < 10) {
    const recovery = smoothstep01(phase / 10);
    return AMBIENT_FRACTURE_MAX - recovery * (
      AMBIENT_FRACTURE_MAX - AMBIENT_FRACTURE_MIN
    );
  }
  if (phase < 20) return AMBIENT_FRACTURE_MIN;
  const returnProgress = smoothstep01((phase - 20) / 10);
  return AMBIENT_FRACTURE_MIN + returnProgress * (
    AMBIENT_FRACTURE_MAX - AMBIENT_FRACTURE_MIN
  );
}

function triggerLandmarkSignal(): void {
  landmarkSignalStartedAt = driveElapsed;
}

function updateLandmarkSignal(): number {
  if (landmarkSignalStartedAt === null) return 0;
  const elapsed = driveElapsed - landmarkSignalStartedAt;
  if (elapsed < LANDMARK_SIGNAL_ATTACK_SECONDS) {
    return smoothstep01(elapsed / LANDMARK_SIGNAL_ATTACK_SECONDS);
  }
  const releaseStart = LANDMARK_SIGNAL_ATTACK_SECONDS + LANDMARK_SIGNAL_HOLD_SECONDS;
  if (elapsed < releaseStart) return 1;
  const releaseEnd = releaseStart + LANDMARK_SIGNAL_RELEASE_SECONDS;
  if (elapsed < releaseEnd) {
    return 1 - smoothstep01(
      (elapsed - releaseStart) / LANDMARK_SIGNAL_RELEASE_SECONDS,
    );
  }
  landmarkSignalStartedAt = null;
  return 0;
}

function updateSuddenVisualGlitch(): number {
  if (driveElapsed >= nextSuddenGlitchAt && driveElapsed >= suddenGlitchUntil) {
    const patternIndex = suddenGlitchIndex % SUDDEN_GLITCH_GAPS.length;
    suddenGlitchStartedAt = driveElapsed;
    suddenGlitchUntil = driveElapsed + SUDDEN_GLITCH_DURATIONS[patternIndex];
    suddenGlitchStrength = SUDDEN_GLITCH_STRENGTHS[patternIndex];
    nextSuddenGlitchAt = driveElapsed + SUDDEN_GLITCH_GAPS[patternIndex];
    suddenGlitchIndex += 1;
  }

  if (driveElapsed >= suddenGlitchUntil) return 0;
  const duration = Math.max(0.001, suddenGlitchUntil - suddenGlitchStartedAt);
  const progress = clamp01((driveElapsed - suddenGlitchStartedAt) / duration);
  if (progress < 0.35) return suddenGlitchStrength;
  const fade = smoothstep01((progress - 0.35) / 0.65);
  return suddenGlitchStrength * (1 - fade);
}

function installMemoryRoad(
  points: ReadonlyArray<{ x: number; z: number }>,
  seed: number,
  streaming: boolean,
  closed = false,
): void {
  disposeMemoryRoad();
  memoryRoad = new MemoryRoad(ctx.scene, ctx.landscape.road, { seed, streaming, closed });
  memoryRoad.setCenterline(points);
}

// ── menu ──────────────────────────────────────────────────────────────────

let menuStep: "car" | "track" = "car";

function appendMenuHeading(kicker: string, title: string, note: string): void {
  const eyebrow = document.createElement("div");
  eyebrow.className = "menuEyebrow";
  eyebrow.textContent = kicker;
  const heading = document.createElement("h2");
  heading.textContent = title;
  const subtitle = document.createElement("p");
  subtitle.className = "menuNote";
  subtitle.textContent = note;
  menuEl!.append(eyebrow, heading, subtitle);
}

function renderMenu(): void {
  for (const p of carPreviews) p.dispose();
  carPreviews = [];
  menuEl!.innerHTML = "";
  if (menuStep === "car") {
    appendMenuHeading(
      "RALLY DREAM / SIGNAL 07",
      "选择一辆旧梦里的车",
      "CHOOSE THE CAR YOU REMEMBER",
    );

    for (const car of CARS) {
      const b = document.createElement("button");
      b.className = "opt carOpt";
      const preview = createCarPreview(car);
      carPreviews.push(preview);
      const copy = document.createElement("div");
      copy.className = "carCopy";
      copy.innerHTML = `<strong>${car.label}</strong><span>${car.description}</span>`;
      b.appendChild(preview.canvas);
      b.appendChild(copy);
      b.addEventListener("click", () => {
        selectedCar = car;
        menuStep = "track";
        renderMenu();
      });
      menuEl!.appendChild(b);
    }
  } else {
    appendMenuHeading(
      `MEMORY VEHICLE / ${selectedCar.label.toUpperCase()}`,
      "你想开向哪里？",
      "THE ROAD IS WAITING. IT MAY NOT LEAD BACK.",
    );

    for (const p of PRESETS) {
      const b = document.createElement("button");
      b.className = "opt";
      b.innerHTML = `<strong>${p.label}</strong><span>${p.description}</span>`;
      b.addEventListener("click", () => enterDriveModePreset(p.id));
      menuEl!.appendChild(b);
    }

    const endlessBtn = document.createElement("button");
    endlessBtn.className = "opt";
    endlessBtn.innerHTML =
      `<strong>Endless Highway / 无尽公路</strong>` +
      `<span>A road assembled from a memory that never happened.</span>`;
    endlessBtn.addEventListener("click", () => enterDriveModeEndless());
    menuEl!.appendChild(endlessBtn);

    const draw = document.createElement("button");
    draw.className = "opt";
    draw.innerHTML =
      `<strong>Draw a Memory / 绘制记忆</strong>` +
      `<span>Sketch a road, then enter it.</span>`;
    draw.addEventListener("click", () => enterDesignMode());
    menuEl!.appendChild(draw);

    const back = document.createElement("button");
    back.className = "opt backOpt";
    back.innerHTML = `<strong>← WAKE UP</strong><span>Pick a different car.</span>`;
    back.addEventListener("click", () => {
      menuStep = "car";
      renderMenu();
    });
    menuEl!.appendChild(back);
  }
}

function showMenu(): void {
  drivingResolution.reset();
  mode = "menu";
  appRoot!.dataset.mode = mode;
  disposeMemoryRoad();
  if (vehicle) { vehicle.dispose(); vehicle = null; }
  if (track) { track.dispose(); track = null; }
  if (endless) { endless.dispose(); endless = null; }
  endlessSeed = null;
  if (vegetation) { vegetation.dispose(); vegetation = null; }
  if (terrainFeatures) { terrainFeatures.dispose(); terrainFeatures = null; }
  if (endlessProps) { endlessProps.dispose(); endlessProps = null; }
  if (raceTimer) { raceTimer.dispose(); raceTimer = null; }
  engineAudio.stop();
  tireScreech.stop();
  tireEffects.clear();
  designer.deactivate();
  followCam.camera.position.set(0, 5, -10);
  followCam.camera.setTarget(new Vector3(0, 4, 0));
  ctx.scene.activeCamera = followCam.camera;
  ground.follow({ x: 0, z: 0 });
  designHint?.classList.remove("visible");
  designPanel?.classList.remove("visible");
  minimap.hide();
  dreamCaption?.classList.remove("visible");
  resetDreamJourney();
  setMobileDrivingControlsVisible(false);
  menuStep = "car";
  renderMenu();
  menuEl!.classList.add("visible");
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
  if (vegetation) { vegetation.dispose(); vegetation = null; }
  if (terrainFeatures) { terrainFeatures.dispose(); terrainFeatures = null; }
  if (endlessProps) { endlessProps.dispose(); endlessProps = null; }
  if (raceTimer) { raceTimer.dispose(); raceTimer = null; }
  tireEffects.clear();
  designer.clear();
  designer.activate();
  designHint?.classList.toggle("visible", !!editorHintToggle?.checked);
  designPanel?.classList.add("visible");
  updateDesignStats();
  minimap.hide();
  dreamCaption?.classList.remove("visible");
  resetDreamJourney();
  setMobileDrivingControlsVisible(false);
  menuEl!.classList.remove("visible");
}

// ── drive mode ────────────────────────────────────────────────────────────

function startDrive(built: BuiltTrack): void {
  endlessSeed = null;
  track = built;
  installMemoryRoad(
    built.centerline,
    memorySeedForPath(built.centerline),
    false,
    built.closed,
  );
  vehicle = createVehicle(ctx, phys, built.spawn, selectedCar);
  vegetation = buildVegetation(
    ctx.scene,
    built.centerline,
    { x: built.spawn.position.x, z: built.spawn.position.z },
  );
  terrainFeatures = buildTerrainFeatures(
    ctx.scene,
    built.centerline,
    { x: built.spawn.position.x, z: built.spawn.position.z },
  );
  if (raceTimer) raceTimer.dispose();
  raceTimer = new RaceTimer(ctx.scene, built.centerline, built.closed);
  tireEffects.clear();
  followCam.reset();
  ctx.scene.activeCamera = followCam.camera;
  mode = "drive";
  appRoot!.dataset.mode = mode;
  designHint?.classList.remove("visible");
  designPanel?.classList.remove("visible");
  menuEl!.classList.remove("visible");
  minimap.setCenterline(built.centerline, built.closed);
  minimap.show();
  resetDreamJourney();
  showDreamCaption("这条路记得你 / THE ROAD REMEMBERS", 7.5);
  setMobileDrivingControlsVisible(true);
}

function enterDriveModeFromDesigner(): void {
  const drawn = designer.deactivate();
  if (drawn.length < 2) { designer.activate(); return; }
  const built = buildPlayerTrack(ctx, phys, drawn, { closed: designer.isClosed() });
  if (!built) { designer.activate(); return; }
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
  if (vegetation) { vegetation.dispose(); vegetation = null; }
  if (terrainFeatures) { terrainFeatures.dispose(); terrainFeatures = null; }
  if (endlessProps) { endlessProps.dispose(); endlessProps = null; }
  if (raceTimer) { raceTimer.dispose(); raceTimer = null; }
  tireEffects.clear();

  // Random seed every time. Could expose a seed input later.
  const seed = (Math.random() * 0xffffffff) >>> 0;
  endlessSeed = seed;
  const rebuilt = createEndlessWorld(seed);
  endless = rebuilt.stream;
  endlessProps = rebuilt.props;
  installMemoryRoad(endless.centerline, seed ^ 0x6d2b79f5, true);
  vehicle = createVehicle(ctx, phys, endless.spawn, selectedCar);
  followCam.reset();
  ctx.scene.activeCamera = followCam.camera;
  mode = "drive";
  appRoot!.dataset.mode = mode;
  designHint?.classList.remove("visible");
  designPanel?.classList.remove("visible");
  menuEl!.classList.remove("visible");
  minimap.setCenterline(endless.centerline);
  minimap.show();
  resetDreamJourney();
  showDreamCaption("一直走，直到界面忘记你 / DRIVE UNTIL THE SIGNAL FORGETS", 8.5);
  setMobileDrivingControlsVisible(true);
}

function createEndlessWorld(seed: number): {
  stream: EndlessTrack;
  props: EndlessProps;
} {
  const stream = buildEndlessTrack(ctx, phys, seed);
  const spawn2d = { x: stream.spawn.position.x, z: stream.spawn.position.z };
  stream.update(spawn2d);
  const props = buildEndlessProps(ctx.scene, seed, stream.sceneryExclusions);
  props.setCenterline(stream.centerline);
  props.update(spawn2d);
  return { stream, props };
}

function resetEndlessToStart(): void {
  if (!vehicle || endlessSeed == null) return;

  // The streamer has already disposed chunks far behind the car. Rebuilding
  // from the same seed restores the origin road and scenery without keeping
  // every visited chunk alive for the lifetime of the endless run.
  endlessProps?.dispose();
  endlessProps = null;
  disposeMemoryRoad();
  endless?.dispose();
  endless = null;

  const rebuilt = createEndlessWorld(endlessSeed);
  endless = rebuilt.stream;
  endlessProps = rebuilt.props;
  installMemoryRoad(endless.centerline, endlessSeed ^ 0x6d2b79f5, true);

  vehicle.reset(endless.spawn.position, endless.spawn.yaw);
  tireEffects.clear();
  followCam.reset();
  ground.follow({ x: endless.spawn.position.x, z: endless.spawn.position.z });
  minimap.setCenterline(endless.centerline);
  resetDreamJourney();
  showDreamCaption("你回到了开始的地方 / YOU RETURNED TO THE BEGINNING", 7.5);
}

// ── input wiring ──────────────────────────────────────────────────────────

function updateDesignStats(): void {
  if (!designStats) return;
  designStats.textContent = designer.statsText();
}

const onCurveInput = (): void => {
  const value = Number(curveSlider?.value ?? 65) / 100;
  designer.setCurve(value);
  updateDesignStats();
};
const onSegmentModeChange = (): void => {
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
curveSlider?.addEventListener("input", onCurveInput);
segmentMode?.addEventListener("change", onSegmentModeChange);
closedTrackToggle?.addEventListener("change", onClosedTrackChange);
editorHintToggle?.addEventListener("change", onEditorHintToggle);
clearTrackBtn?.addEventListener("click", onClearTrack);
startTrackBtn?.addEventListener("click", onStartTrack);

const onGlobalKeyDown = (e: KeyboardEvent): void => {
  engineAudio.start();
  if (e.code === "Enter") {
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

const onResize = (): void => ctx.engine.resize();
window.addEventListener("resize", onResize);

const onFirstPointerDown = (event: PointerEvent): void => {
  engineAudio.start();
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

  input.update(dt);
  frameCounter += 1;

  if (mode === "drive" && vehicle && (track || endless)) {
    drivingResolution.sample(elapsed);
    if (input.consumeReset()) {
      if (track) {
        vehicle.reset(track.spawn.position, track.spawn.yaw);
        memoryRoad?.reset();
        resetDreamJourney();
        showDreamCaption("你回到了开始的地方 / YOU RETURNED TO THE BEGINNING", 7.5);
        followCam.reset();
      } else {
        resetEndlessToStart();
      }
      raceTimer?.resetLap();
    }
    const activeVehicle = vehicle;
    phys.step(dt, (fixedDt) => activeVehicle.update(fixedDt, input.state));
    vehicle.syncRender();

    const r = vehicle.body.rotation();
    tmpQ.set(r.x, r.y, r.z, r.w);
    const pos = vehicle.body.translation();
    const siny = 2 * (r.w * r.y + r.x * r.z);
    const cosy = 1 - 2 * (r.y * r.y + r.x * r.x);
    const yaw = Math.atan2(siny, cosy);

    driveElapsed += dt;
    if (lastJourneyPosition) {
      const delta = Math.hypot(pos.x - lastJourneyPosition.x, pos.z - lastJourneyPosition.z);
      if (delta < 12) journeyDistance += delta;
    }
    lastJourneyPosition = { x: pos.x, z: pos.z };

    // Keep the ground tile centred under the car so the world feels infinite.
    ground.follow({ x: pos.x, z: pos.z });

    if (frameCounter % 15 === 0) {
      vegetation?.updateLOD({ x: pos.x, z: pos.z });
      terrainFeatures?.updateLOD({ x: pos.x, z: pos.z });
    }

    // Endless mode: stream more chunks ahead, recycle behind.
    if (endless) {
      endless.update({ x: pos.x, z: pos.z });
      if (frameCounter % 15 === 0) memoryRoad?.setCenterline(endless.centerline);
      if (frameCounter % 30 === 0) minimap.setCenterline(endless.centerline);
      if (endlessProps) {
        if (frameCounter % 15 === 0) endlessProps.setCenterline(endless.centerline);
        endlessProps.update({ x: pos.x, z: pos.z });
      }
    }

    const textEventsEnabled = driveElapsed >= TEXT_QUIET_SECONDS;
    const roadState = memoryRoad?.update(
      { x: pos.x, z: pos.z },
      elapsedSeconds,
      textEventsEnabled,
    );
    if (roadState?.signalBurst) triggerLandmarkSignal();
    memoryIntensity = roadState?.intensity ?? 0;
    const fractureProgress = endless
      ? smoothstep01((journeyDistance - 220) / 2200)
      : 0;
    const journeyFractureAmount = endless && AMBIENT_FRACTURE_ENABLED
      ? applyAmbientFractureCycle(fractureProgress)
      : 0;
    const landmarkSignalAmount = updateLandmarkSignal();
    uiFractureAmount = Math.max(
      journeyFractureAmount,
      updateSuddenVisualGlitch(),
    );
    const atmosphere = memoryAtmosphere.update(
      driveElapsed,
      clamp01(memoryIntensity + uiFractureAmount * 0.22),
    );
    memoryMood = atmosphere.mood;
    if (roadState?.caption) showDreamCaption(roadState.caption);
    else if (textEventsEnabled && atmosphere.caption) showDreamCaption(atmosphere.caption, 7.2);

    const audioDream = clamp01(memoryIntensity * 0.92 + uiFractureAmount * 0.62);
    dreamRadio.updateDreamState(audioDream, elapsedSeconds);
    engineAudio.setDreamIntensity(audioDream * 0.78);
    appRoot!.style.setProperty(
      "--memory-haze-opacity",
      (memoryIntensity * 0.28 + uiFractureAmount * 0.16).toFixed(3),
    );
    minimap.setFracture(uiFractureAmount);
    uiFracture.update(uiFractureAmount, elapsedSeconds, landmarkSignalAmount);

    if (roadState?.intrusion) {
      showIntrusiveCaption(roadState.intrusion);
      nextIntrusionAt = Math.max(nextIntrusionAt, driveElapsed + 14);
    } else if (textEventsEnabled && driveElapsed >= nextIntrusionAt) {
      const message = AMBIENT_INTRUSIONS[intrusionIndex % AMBIENT_INTRUSIONS.length];
      showIntrusiveCaption(message);
      intrusionIndex += 1;
      const ordinaryGap = 22 + ((intrusionIndex * 11) % 13);
      nextIntrusionAt = driveElapsed + (uiFracture.isTerminal ? 4.2 : ordinaryGap);
    }

    if (dreamCaption?.classList.contains("visible")) {
      dreamCaption.textContent = uiFracture.corruptText(
        dreamCaptionSource,
        elapsedSeconds,
        1,
      );
    }
    if (intrusiveCaption?.classList.contains("visible")) {
      intrusiveCaption.textContent = uiFracture.corruptText(
        intrusiveCaptionSource,
        elapsedSeconds,
        1,
      );
    }

    followCam.update(dt, vehicle.root.position, tmpQ);
    minimap.draw(pos.x, pos.z, yaw, vehicle.speedKmh() / 3.6, dt);
    raceTimer?.update({ x: pos.x, z: pos.z, yaw }, dt);
    tireEffects.update({ x: pos.x, z: pos.z }, yaw, vehicle.tireSlip, vehicle.speedKmh() / 3.6, dt);

    engineAudio.update(vehicle.driveLoad(), vehicle.speedKmh() / 3.6, dt);
    tireScreech.update(vehicle.tireSlip, vehicle.speedKmh() / 3.6);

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
          : `ON AIR · ${atmosphere.chapterName}`
        : "SIGNAL SLEEPING";
      musicStatus.textContent = uiFracture.corruptText(
        baseStatus,
        elapsedSeconds,
        uiFracture.isTerminal ? 1 : 0.85,
      );
    }
  } else {
    input.consumeReset();
    if (mode === "design" && frameCounter % 10 === 0) updateDesignStats();
    memoryMood = 0;
  }

  const ambienceFocus = vehicle?.root.position ?? ambienceOrigin;
  ctx.daylight.update(memoryMood, elapsedSeconds);
  dreamSky.update(elapsedSeconds, ambienceFocus, memoryMood);
  dreamscape.update(elapsedSeconds, ambienceFocus);

  ctx.scene.render();

  if (hud) {
    if (mode === "menu") {
      hud.textContent = "";
    } else if (mode === "design") {
      hud.textContent =
        `TRACK EDITOR\n` +
        `Click empty ground     add key point\n` +
        `Drag point             adjust point\n` +
        `Mouse wheel            zoom\n` +
        `Enter / Start          drive\n` +
        `Esc                    back to menu`;
    } else if (vehicle) {
      const speed = vehicle.speedKmh().toFixed(0).padStart(3, " ");
      const compactTouch = isTouchDevice && (window.innerHeight > window.innerWidth || window.innerHeight < 520);
      const showControls = driveElapsed < 8;
      const controlsHud = showControls
        ? isTouchDevice
          ? compactTouch
            ? ""
            : `Touch      steer / gas / brake-reverse\n` +
              `DRIFT      handbrake\n` +
              `RESET      reset to start\n` +
              `MENU       back to menu`
          : `WASD / Arrows  drive\n` +
            `Space          handbrake\n` +
            `R              reset to start\n` +
            `T              back to menu\n` +
            `M              dream radio`
        : "";
      const race = raceTimer?.snapshot();
      const raceHud = race?.enabled
        ? `LAP ${race.lap}  CP ${race.checkpoint}/${race.checkpointCount}\nTIME ${formatLap(race.currentLapMs)}\nBEST ${formatLap(race.bestLapMs)}\n`
        : "";
      const brokenSignal = endless && uiFractureAmount > 0.08
        ? `${uiFracture.corruptText("SIGNAL 07", elapsedSeconds, 1)}\n`
        : "";
      const readableHud =
        `SPEED ${speed} km/h\n` +
        raceHud +
        brokenSignal +
        controlsHud;
      hud.textContent = uiFracture.corruptText(
        readableHud,
        elapsedSeconds,
        uiFracture.isTerminal ? 1 : 0.62,
      );
    }
  }
});

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep01(value: number): number {
  const clamped = clamp01(value);
  return clamped * clamped * (3 - 2 * clamped);
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener("keydown", onGlobalKeyDown);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("pointerdown", onFirstPointerDown);
    btnMenu?.removeEventListener("click", onMobileMenuClick);
    btnReset?.removeEventListener("click", onMobileResetClick);
    btnTilt?.removeEventListener("click", onMobileTiltClick);
    curveSlider?.removeEventListener("input", onCurveInput);
    segmentMode?.removeEventListener("change", onSegmentModeChange);
    closedTrackToggle?.removeEventListener("change", onClosedTrackChange);
    editorHintToggle?.removeEventListener("change", onEditorHintToggle);
    clearTrackBtn?.removeEventListener("click", onClearTrack);
    startTrackBtn?.removeEventListener("click", onStartTrack);
    musicTrack?.removeEventListener("change", onMusicTrackChange);
    musicToggle?.removeEventListener("click", onMusicToggle);
    for (const p of carPreviews) p.dispose();
    carPreviews = [];
    input.dispose();
    designer.dispose();
    minimap.dispose();
    uiFracture.dispose();
    dreamRadio.dispose();
    tireScreech.dispose();
    engineAudio.dispose();
    tireEffects.dispose();
    if (raceTimer) raceTimer.dispose();
    if (vehicle) vehicle.dispose();
    if (track) track.dispose();
    if (endless) endless.dispose();
    if (vegetation) vegetation.dispose();
    if (terrainFeatures) terrainFeatures.dispose();
    if (endlessProps) endlessProps.dispose();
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
