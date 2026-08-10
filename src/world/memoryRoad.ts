import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
} from "../babylon";
import { palette } from "../render/palette";
import type { Materials } from "../render/scene";
import type { Vec2 } from "../track/spline";

type EncounterKind =
  | "backrooms"
  | "giants"
  | "stonehenge"
  | "pyramid"
  | "sky-garden"
  | "giant-umbrella"
  | "moai"
  | "wounded-giant"
  | "sun-idol"
  | "first-pair"
  | "portal"
  | "pool"
  | "playground"
  | "houses"
  | "bus-stop";

interface PathSample {
  x: number;
  z: number;
  yaw: number;
}

interface MotionPart {
  node: TransformNode;
  baseY: number;
  amplitude: number;
  speed: number;
  phase: number;
  rotateX?: boolean;
}

interface Encounter {
  ordinal: number;
  kind: EncounterKind;
  root: TransformNode;
  visual: TransformNode;
  position: { x: number; z: number };
  distanceAlong: number;
  message: string;
  intrusion: string;
  triggered: boolean;
  intrusionTriggered: boolean;
  glitchTriggered: boolean;
  motions: MotionPart[];
}

interface MemoryMaterials {
  frame: StandardMaterial;
  portal: StandardMaterial;
  cream: StandardMaterial;
  pink: StandardMaterial;
  lavender: StandardMaterial;
  cyan: StandardMaterial;
  mint: StandardMaterial;
  mauve: StandardMaterial;
  yellow: StandardMaterial;
  fluorescent: StandardMaterial;
  dark: StandardMaterial;
  glass: StandardMaterial;
  roadMark: StandardMaterial;
}

export interface MemoryRoadState {
  intensity: number;
  caption: string | null;
  intrusion: string | null;
  signalBurst: boolean;
}

export interface MemoryRoadOptions {
  seed: number;
  streaming: boolean;
  closed?: boolean;
}

const ENCOUNTER_KINDS: ReadonlyArray<EncounterKind> = [
  "backrooms",
  "giants",
  "stonehenge",
  "pyramid",
  "sky-garden",
  "giant-umbrella",
  "moai",
  "wounded-giant",
  "sun-idol",
  "first-pair",
  "portal",
  "pool",
  "playground",
  "houses",
  "bus-stop",
];

// These large or impossible landmarks briefly interrupt the signal when the
// car passes them. Familiar roadside memories stay readable and do not flash.
const SIGNAL_BURST_KINDS: ReadonlySet<EncounterKind> = new Set([
  "backrooms",
  "giants",
  "stonehenge",
  "pyramid",
  "sky-garden",
  "giant-umbrella",
  "moai",
  "wounded-giant",
  "sun-idol",
  "first-pair",
  "portal",
]);

const ENCOUNTER_MESSAGES: Readonly<Record<EncounterKind, string>> = {
  backrooms: "灯从来没有熄灭 / THE LIGHTS NEVER WENT OUT",
  giants: "它们比记忆里更大 / THEY ARE LARGER THAN MEMORY",
  stonehenge: "石头记得另一个天空 / THE STONES REMEMBER ANOTHER SKY",
  pyramid: "里面的房间比外面更大 / IT IS LARGER ON THE INSIDE",
  "sky-garden": "花园拒绝落地 / THE GARDEN REFUSES THE GROUND",
  "giant-umbrella": "这里从来没有下雨 / IT HAS NEVER RAINED HERE",
  moai: "所有石像都看向同一个梦 / EVERY STATUE FACES THE SAME DREAM",
  "wounded-giant": "箭来自没有人的方向 / THE ARROWS CAME FROM NOWHERE",
  "sun-idol": "太阳正在记住你的名字 / THE SUN IS LEARNING YOUR NAME",
  "first-pair": "第一座花园没有出口 / THE FIRST GARDEN HAS NO EXIT",
  portal: "前方没有出口 / THERE IS NO EXIT AHEAD",
  pool: "泳池记得那个夏天 / THE POOL REMEMBERS THAT SUMMER",
  playground: "他们已经回家了 / EVERYONE WENT HOME",
  houses: "第四栋房子不是你的 / THE FOURTH HOUSE ISN'T YOURS",
  "bus-stop": "末班车昨天离开 / THE LAST BUS LEFT YESTERDAY",
};

const ENCOUNTER_INTRUSIONS: Readonly<Record<EncounterKind, string>> = {
  backrooms: "你已经来过这里\nYOU HAVE BEEN HERE BEFORE",
  giants: "它看见你了\nIT SAW YOU",
  stonehenge: "不要站在圆心\nDO NOT STAND AT THE CENTRE",
  pyramid: "它的门刚刚睁开\nITS DOOR JUST OPENED",
  "sky-garden": "根在寻找你\nTHE ROOTS ARE LOOKING FOR YOU",
  "giant-umbrella": "不要站在伞下\nDO NOT STAND UNDER IT",
  moai: "有一张脸转过来了\nONE FACE HAS TURNED",
  "wounded-giant": "还有一支箭属于你\nONE ARROW IS FOR YOU",
  "sun-idol": "不要直视第二个太阳\nDO NOT LOOK AT THE SECOND SUN",
  "first-pair": "不要摘下第二颗果实\nDO NOT TAKE THE SECOND FRUIT",
  portal: "不要穿过去\nDO NOT GO THROUGH",
  pool: "水在你身后\nTHE WATER IS BEHIND YOU",
  playground: "不要数秋千\nDO NOT COUNT THE SWINGS",
  houses: "不要看第四扇窗\nDO NOT LOOK AT THE FOURTH WINDOW",
  "bus-stop": "它不会停\nIT WILL NOT STOP",
};

/**
 * Track-bound dream encounters. Unlike the decorative horizon dreamscape,
 * these landmarks stay in world space so the player can approach, pass
 * through, and leave them behind. All road changes are visual-only meshes;
 * Rapier geometry is deliberately untouched.
 */
export class MemoryRoad {
  private readonly scene: Scene;
  private readonly roadMaterials: Materials;
  private readonly root: TransformNode;
  private readonly materials: MemoryMaterials;
  private readonly streaming: boolean;
  private readonly closed: boolean;
  private readonly random: () => number;
  private readonly encounters: Encounter[] = [];
  private centerline: ReadonlyArray<Vec2> = [];
  private cumulative: number[] = [];
  private nextEventDistance: number;
  private nextOrdinal = 0;
  private fallbackSpawned = false;
  private closestIndex = 0;

  constructor(
    scene: Scene,
    roadMaterials: Materials,
    options: MemoryRoadOptions,
  ) {
    this.scene = scene;
    this.roadMaterials = roadMaterials;
    this.streaming = options.streaming;
    this.closed = options.closed ?? false;
    this.random = mulberry32(options.seed >>> 0);
    this.nextEventDistance = 185 + this.random() * 55;
    this.root = new TransformNode("memoryRoad.root", scene);
    this.materials = createMaterials(scene);
  }

  setCenterline(points: ReadonlyArray<Vec2>): void {
    if (points.length < 2) return;
    this.centerline = points;
    this.cumulative = cumulativeDistances(points);
    const total = this.cumulative[this.cumulative.length - 1] ?? 0;
    const endMargin = this.closed ? 95 : 70;

    while (this.nextEventDistance <= total - endMargin) {
      this.addEncounter(this.nextEventDistance);
      this.nextEventDistance += 315 + this.random() * 240;
    }

    // Player-drawn roads can be much shorter than the preset/endless roads.
    // Give any usable fixed road one encounter without crowding its spawn.
    if (!this.streaming && !this.fallbackSpawned && this.encounters.length === 0 && total > 105) {
      this.fallbackSpawned = true;
      this.addEncounter(Math.min(total - 32, Math.max(68, total * 0.62)));
    }
  }

  update(
    carPosition: { x: number; z: number },
    elapsedSeconds: number,
    allowTextEvents = true,
  ): MemoryRoadState {
    const progress = this.progressAt(carPosition);
    let intensity = 0;
    let caption: string | null = null;
    let intrusion: string | null = null;
    let signalBurst = false;

    for (let i = this.encounters.length - 1; i >= 0; i--) {
      const encounter = this.encounters[i];
      const dx = carPosition.x - encounter.position.x;
      const dz = carPosition.z - encounter.position.z;
      const distance = Math.hypot(dx, dz);
      const reach = encounter.kind === "portal" ? 145 : 118;
      const proximity = clamp01(1 - distance / reach);
      const weight = encounter.kind === "portal" ? 1 : 0.78;
      intensity = Math.max(intensity, proximity * proximity * weight);

      if (allowTextEvents && !encounter.triggered && distance < 62) {
        encounter.triggered = true;
        caption ??= encounter.message;
      }
      if (allowTextEvents && !encounter.intrusionTriggered && distance < 27) {
        encounter.intrusionTriggered = true;
        intrusion ??= encounter.intrusion;
      }
      if (
        !encounter.glitchTriggered &&
        distance < 27 &&
        SIGNAL_BURST_KINDS.has(encounter.kind)
      ) {
        encounter.glitchTriggered = true;
        signalBurst = true;
      }

      animateEncounter(encounter, elapsedSeconds);

      if (
        this.streaming &&
        encounter.distanceAlong < progress - 470
      ) {
        encounter.root.dispose(false, false);
        this.encounters.splice(i, 1);
      }
    }

    this.materials.portal.alpha = 0.09 + intensity * 0.17;
    this.materials.glass.alpha = 0.16 + intensity * 0.08;
    return { intensity: clamp01(intensity), caption, intrusion, signalBurst };
  }

  reset(): void {
    for (const encounter of this.encounters) {
      encounter.triggered = false;
      encounter.intrusionTriggered = false;
      encounter.glitchTriggered = false;
    }
    this.closestIndex = 0;
  }

  dispose(): void {
    this.root.dispose(false, false);
    for (const material of Object.values(this.materials)) material.dispose();
    this.encounters.length = 0;
  }

  private addEncounter(distanceAlong: number): void {
    const sample = samplePath(this.centerline, this.cumulative, distanceAlong);
    if (!sample) return;

    const ordinal = this.nextOrdinal++;
    const kind = ENCOUNTER_KINDS[ordinal % ENCOUNTER_KINDS.length];
    const side: -1 | 1 = this.random() < 0.5 ? -1 : 1;
    const root = new TransformNode(`memory.${kind}.${ordinal}`, this.scene);
    root.position.set(sample.x, 0, sample.z);
    root.rotation.y = sample.yaw;
    root.parent = this.root;

    const visual = new TransformNode(`memory.${kind}.${ordinal}.visual`, this.scene);
    visual.parent = root;
    const motions = buildEncounter(
      this.scene,
      visual,
      this.materials,
      kind,
      side,
      ordinal,
    );
    motions.push(...buildDreamcoreVignette(
      this.scene,
      visual,
      this.materials,
      side,
      ordinal,
    ));
    motions.push(...buildSceneryErrors(
      this.scene,
      visual,
      this.materials,
      side,
      ordinal,
    ));
    buildRoadAnomaly(
      this.scene,
      root,
      this.roadMaterials.road,
      this.materials.roadMark,
      ordinal,
    );

    this.encounters.push({
      ordinal,
      kind,
      root,
      visual,
      position: { x: sample.x, z: sample.z },
      distanceAlong,
      message: ENCOUNTER_MESSAGES[kind],
      intrusion: ENCOUNTER_INTRUSIONS[kind],
      triggered: false,
      intrusionTriggered: false,
      glitchTriggered: false,
      motions,
    });
  }

  private progressAt(position: { x: number; z: number }): number {
    if (this.centerline.length === 0 || this.cumulative.length === 0) return 0;

    const localStart = Math.max(0, this.closestIndex - 90);
    const localEnd = Math.min(this.centerline.length, this.closestIndex + 180);
    let bestIndex = this.closestIndex;
    let bestDistance2 = Infinity;

    const search = (start: number, end: number): void => {
      for (let i = start; i < end; i++) {
        const point = this.centerline[i];
        const dx = position.x - point.x;
        const dz = position.z - point.z;
        const distance2 = dx * dx + dz * dz;
        if (distance2 < bestDistance2) {
          bestDistance2 = distance2;
          bestIndex = i;
        }
      }
    };

    search(localStart, localEnd);
    if (bestDistance2 > 90 * 90) search(0, this.centerline.length);
    this.closestIndex = bestIndex;
    return this.cumulative[bestIndex] ?? 0;
  }
}

export function memorySeedForPath(points: ReadonlyArray<Vec2>): number {
  let seed = 0x7f4a7c15 ^ points.length;
  const stride = Math.max(1, Math.floor(points.length / 24));
  for (let i = 0; i < points.length; i += stride) {
    seed ^= Math.round(points[i].x * 10) + 0x9e3779b9 + (seed << 6) + (seed >>> 2);
    seed ^= Math.round(points[i].z * 10) + 0x85ebca6b + (seed << 6) + (seed >>> 2);
  }
  return seed >>> 0;
}

function buildEncounter(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  kind: EncounterKind,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  switch (kind) {
    case "backrooms":
      return buildBackrooms(scene, parent, materials, side, ordinal);
    case "giants":
      return buildGiants(scene, parent, materials, side, ordinal);
    case "stonehenge":
      return buildStonehenge(scene, parent, materials, side, ordinal);
    case "pyramid":
      return buildPyramid(scene, parent, materials, side, ordinal);
    case "sky-garden":
      return buildSkyGarden(scene, parent, materials, side, ordinal);
    case "giant-umbrella":
      return buildGiantUmbrella(scene, parent, materials, side, ordinal);
    case "moai":
      return buildMoai(scene, parent, materials, side, ordinal);
    case "wounded-giant":
      return buildWoundedGiant(scene, parent, materials, side, ordinal);
    case "sun-idol":
      return buildSunIdol(scene, parent, materials, side, ordinal);
    case "first-pair":
      return buildFirstPair(scene, parent, materials, side, ordinal);
    case "portal":
      return buildPortal(scene, parent, materials, ordinal);
    case "pool":
      return buildPool(scene, parent, materials, side, ordinal);
    case "playground":
      return buildPlayground(scene, parent, materials, side, ordinal);
    case "houses":
      return buildHouses(scene, parent, materials, side, ordinal);
    case "bus-stop":
      return buildBusStop(scene, parent, materials, side, ordinal);
  }
}

function buildDreamcoreVignette(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const vignette = new TransformNode(`memory.dreamcore.${ordinal}`, scene);
  const baseY = ordinal % 5 === 4 ? 1.2 : 0;
  vignette.position.set(
    -side * (22 + (ordinal % 2) * 3),
    baseY,
    ordinal % 2 === 0 ? 39 : -41,
  );
  vignette.rotation.y = side * (0.1 + (ordinal % 3) * 0.07);
  vignette.scaling.setAll(0.88);
  vignette.parent = parent;

  const motions: MotionPart[] = [];
  switch (ordinal % 5) {
    case 0:
      motions.push(...buildOpenBedroom(scene, vignette, materials, ordinal));
      break;
    case 1:
      motions.push(...buildFloatingClassroom(scene, vignette, materials, side, ordinal));
      break;
    case 2:
      motions.push(...buildEmptyBirthday(scene, vignette, materials, ordinal));
      break;
    case 3:
      motions.push(...buildWalllessLivingRoom(scene, vignette, materials, side, ordinal));
      break;
    case 4:
      motions.push(...buildGiantTelephone(scene, vignette, materials, side, ordinal));
      break;
  }
  motions.push({
    node: vignette,
    baseY,
    amplitude: ordinal % 5 === 4 ? 0.34 : 0.12,
    speed: 0.07 + (ordinal % 3) * 0.015,
    phase: ordinal * 0.91,
  });
  return motions;
}

function buildOpenBedroom(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  ordinal: number,
): MotionPart[] {
  addBox(scene, parent, `memory.bedroom.${ordinal}.frame`, 8.4, 0.55, 5.2, 0, 0.55, 0, materials.mauve);
  addBox(scene, parent, `memory.bedroom.${ordinal}.mattress`, 7.8, 0.8, 4.7, 0, 1.18, 0, materials.cream);
  addBox(scene, parent, `memory.bedroom.${ordinal}.headboard`, 0.5, 4.2, 5.5, -4.05, 2.1, 0, materials.lavender);
  addBox(scene, parent, `memory.bedroom.${ordinal}.blanket`, 4.25, 0.16, 4.75, 1.55, 1.67, 0, materials.pink);
  addLowPolySphere(scene, parent, `memory.bedroom.${ordinal}.pillowA`, -2.25, 1.72, -1.18, 1.15, 0.38, 0.86, materials.fluorescent);
  addLowPolySphere(scene, parent, `memory.bedroom.${ordinal}.pillowB`, -2.25, 1.72, 1.18, 1.15, 0.38, 0.86, materials.fluorescent);

  addBox(scene, parent, `memory.bedroom.${ordinal}.table`, 2.1, 0.3, 2.1, -2.7, 1.5, -4.0, materials.lavender);
  addBox(scene, parent, `memory.bedroom.${ordinal}.tableLeg`, 0.38, 1.5, 0.38, -2.7, 0.75, -4.0, materials.mauve);
  addCylinder(scene, parent, `memory.bedroom.${ordinal}.lampStand`, 0.22, 0.28, 2.4, 7, -2.7, 2.85, -4.0, materials.dark);
  addCylinder(scene, parent, `memory.bedroom.${ordinal}.lampShade`, 0.75, 2.1, 1.55, 8, -2.7, 4.55, -4.0, materials.fluorescent);

  // A window with no wall behind it makes the otherwise ordinary bed feel
  // like a remembered room that failed to load.
  addBox(scene, parent, `memory.bedroom.${ordinal}.windowTop`, 0.32, 0.32, 6.2, 4.5, 6.5, 0, materials.cream);
  addBox(scene, parent, `memory.bedroom.${ordinal}.windowBottom`, 0.32, 0.32, 6.2, 4.5, 2.2, 0, materials.cream);
  addBox(scene, parent, `memory.bedroom.${ordinal}.windowA`, 0.32, 4.6, 0.32, 4.5, 4.35, -2.95, materials.cream);
  addBox(scene, parent, `memory.bedroom.${ordinal}.windowB`, 0.32, 4.6, 0.32, 4.5, 4.35, 2.95, materials.cream);
  addBox(scene, parent, `memory.bedroom.${ordinal}.windowCross`, 0.18, 4.15, 0.2, 4.34, 4.35, 0, materials.cyan);
  return [];
}

function buildFloatingClassroom(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const boardX = side * 4.8;
  addBox(scene, parent, `memory.classroom.${ordinal}.board`, 0.26, 4.3, 10.5, boardX, 5.0, 0, materials.dark);
  addBox(scene, parent, `memory.classroom.${ordinal}.boardTop`, 0.4, 0.28, 11.0, boardX, 7.2, 0, materials.cream);
  addBox(scene, parent, `memory.classroom.${ordinal}.boardBottom`, 0.4, 0.28, 11.0, boardX, 2.8, 0, materials.cream);

  const clock = addCylinder(
    scene,
    parent,
    `memory.classroom.${ordinal}.clock`,
    1.9,
    1.9,
    0.34,
    12,
    boardX - side * 0.22,
    8.65,
    3.4,
    materials.fluorescent,
  );
  clock.rotation.z = Math.PI / 2;
  addBox(scene, parent, `memory.classroom.${ordinal}.clockHandA`, 0.12, 0.14, 0.72, boardX - side * 0.42, 8.65, 3.65, materials.mauve);
  const clockHandB = addBox(scene, parent, `memory.classroom.${ordinal}.clockHandB`, 0.12, 0.16, 0.58, boardX - side * 0.43, 8.9, 3.4, materials.mauve);
  clockHandB.rotation.x = 0.68;

  for (let i = 0; i < 4; i++) {
    const row = Math.floor(i / 2);
    const column = i % 2;
    const desk = new TransformNode(`memory.classroom.${ordinal}.desk.${i}`, scene);
    desk.position.set(-side * (1.0 + row * 3.2), 0, (column === 0 ? -1 : 1) * 3.0);
    desk.rotation.y = side * (column === 0 ? -0.05 : 0.05);
    desk.parent = parent;
    addBox(scene, desk, `memory.classroom.${ordinal}.deskTop.${i}`, 2.4, 0.28, 3.6, 0, 2.5, 0, materials.lavender);
    addBox(scene, desk, `memory.classroom.${ordinal}.deskLegA.${i}`, 0.25, 2.45, 0.25, -0.85, 1.23, -1.35, materials.mauve);
    addBox(scene, desk, `memory.classroom.${ordinal}.deskLegB.${i}`, 0.25, 2.45, 0.25, 0.85, 1.23, 1.35, materials.mauve);
    addBox(scene, desk, `memory.classroom.${ordinal}.chair.${i}`, 1.6, 0.28, 2.4, -side * 2.15, 1.3, 0, materials.cream);
  }

  const light = addBox(scene, parent, `memory.classroom.${ordinal}.light`, 4.8, 0.18, 0.65, 0, 10.8, 0, materials.fluorescent);
  light.rotation.y = side * 0.15;
  return [{ node: light, baseY: 10.8, amplitude: 0.32, speed: 0.16, phase: ordinal }];
}

function buildEmptyBirthday(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  ordinal: number,
): MotionPart[] {
  addBox(scene, parent, `memory.birthday.${ordinal}.tableTop`, 3.6, 0.42, 9.2, 0, 3.0, 0, materials.cream);
  for (const z of [-3.5, 3.5]) {
    addBox(scene, parent, `memory.birthday.${ordinal}.tableLegA.${z}`, 0.38, 3.0, 0.38, -1.25, 1.5, z, materials.mauve);
    addBox(scene, parent, `memory.birthday.${ordinal}.tableLegB.${z}`, 0.38, 3.0, 0.38, 1.25, 1.5, z, materials.mauve);
  }

  addCylinder(scene, parent, `memory.birthday.${ordinal}.cakeBase`, 2.6, 2.8, 1.1, 12, 0, 3.78, 0, materials.pink);
  addCylinder(scene, parent, `memory.birthday.${ordinal}.cakeTop`, 1.65, 1.85, 0.82, 12, 0, 4.7, 0, materials.fluorescent);
  for (let candle = -1; candle <= 1; candle++) {
    addBox(scene, parent, `memory.birthday.${ordinal}.candle.${candle}`, 0.16, 1.0, 0.16, 0, 5.55, candle * 0.52, materials.cyan);
    addLowPolySphere(scene, parent, `memory.birthday.${ordinal}.flame.${candle}`, 0, 6.12, candle * 0.52, 0.2, 0.34, 0.2, materials.fluorescent);
  }

  for (const [index, z] of [-5.7, 5.7].entries()) {
    addBox(scene, parent, `memory.birthday.${ordinal}.chairSeat.${index}`, 2.4, 0.3, 2.2, 0, 1.45, z, materials.lavender);
    addBox(scene, parent, `memory.birthday.${ordinal}.chairBack.${index}`, 2.4, 2.8, 0.3, 0, 2.75, z + (index === 0 ? -1 : 1), materials.lavender);
  }

  const motions: MotionPart[] = [];
  for (let i = 0; i < 5; i++) {
    const balloon = new TransformNode(`memory.birthday.${ordinal}.balloon.${i}`, scene);
    const baseY = 7.2 + (i % 2) * 1.4;
    balloon.position.set(i % 2 === 0 ? -3.9 : 3.9, baseY, -4.5 + i * 2.2);
    balloon.parent = parent;
    addLowPolySphere(scene, balloon, `memory.birthday.${ordinal}.balloonBody.${i}`, 0, 0, 0, 0.85, 1.1, 0.85, i % 2 === 0 ? materials.pink : materials.cyan);
    addBox(scene, balloon, `memory.birthday.${ordinal}.balloonString.${i}`, 0.08, 4.5, 0.08, 0, -2.7, 0, materials.mauve);
    motions.push({ node: balloon, baseY, amplitude: 0.28, speed: 0.13 + i * 0.012, phase: ordinal + i });
  }
  return motions;
}

function buildWalllessLivingRoom(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  addBox(scene, parent, `memory.living.${ordinal}.rug`, 11.5, 0.1, 13.5, 0, 0.08, 0, materials.pink);
  addBox(scene, parent, `memory.living.${ordinal}.sofaBase`, 3.2, 2.0, 8.0, side * 1.2, 1.4, 0, materials.lavender);
  addBox(scene, parent, `memory.living.${ordinal}.sofaBack`, 1.0, 4.2, 8.4, side * 2.8, 3.0, 0, materials.lavender);
  addBox(scene, parent, `memory.living.${ordinal}.cushionA`, 2.7, 0.55, 3.3, -side * 0.1, 2.55, -2.05, materials.cream);
  addBox(scene, parent, `memory.living.${ordinal}.cushionB`, 2.7, 0.55, 3.3, -side * 0.1, 2.55, 2.05, materials.cream);

  const television = new TransformNode(`memory.living.${ordinal}.television`, scene);
  television.position.set(-side * 4.4, 0, 0);
  television.parent = parent;
  addBox(scene, television, `memory.living.${ordinal}.tvBody`, 1.8, 5.1, 6.8, 0, 4.1, 0, materials.dark);
  addBox(scene, television, `memory.living.${ordinal}.tvScreen`, 0.1, 3.6, 5.3, side * 0.96, 4.35, 0, materials.cyan);
  addBox(scene, television, `memory.living.${ordinal}.tvGlow`, 0.05, 1.15, 4.1, side * 1.03, 4.35, 0, materials.portal);
  addBox(scene, television, `memory.living.${ordinal}.tvStand`, 2.1, 1.3, 2.1, 0, 0.65, 0, materials.mauve);
  addBox(scene, television, `memory.living.${ordinal}.antennaA`, 0.18, 3.4, 0.18, 0, 8.0, -1.25, materials.mauve).rotation.x = -0.5;
  addBox(scene, television, `memory.living.${ordinal}.antennaB`, 0.18, 3.4, 0.18, 0, 8.0, 1.25, materials.mauve).rotation.x = 0.5;

  addCylinder(scene, parent, `memory.living.${ordinal}.lampPole`, 0.2, 0.28, 6.8, 7, side * 3.5, 3.4, -5.2, materials.mauve);
  addCylinder(scene, parent, `memory.living.${ordinal}.lampShade`, 0.75, 3.0, 2.0, 9, side * 3.5, 7.6, -5.2, materials.fluorescent);
  return [{ node: television, baseY: 0, amplitude: 0.18, speed: 0.11, phase: ordinal * 1.3 }];
}

function buildGiantTelephone(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  addBox(scene, parent, `memory.telephone.${ordinal}.base`, 7.2, 2.8, 9.5, 0, 1.5, 0, materials.pink);
  const dial = addCylinder(
    scene,
    parent,
    `memory.telephone.${ordinal}.dial`,
    4.3,
    4.3,
    0.46,
    14,
    side * 3.75,
    1.75,
    0,
    materials.cream,
  );
  dial.rotation.z = Math.PI / 2;
  addCylinder(scene, parent, `memory.telephone.${ordinal}.dialCentre`, 1.25, 1.25, 0.52, 12, side * 4.02, 1.75, 0, materials.dark).rotation.z = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    addLowPolySphere(
      scene,
      parent,
      `memory.telephone.${ordinal}.dialHole.${i}`,
      side * 4.05,
      1.75 + Math.cos(angle) * 1.55,
      Math.sin(angle) * 1.55,
      0.18,
      0.3,
      0.3,
      materials.dark,
    );
  }

  const receiver = new TransformNode(`memory.telephone.${ordinal}.receiver`, scene);
  const receiverBaseY = 5.6;
  receiver.position.set(0, receiverBaseY, 0);
  receiver.rotation.x = 0.05;
  receiver.parent = parent;
  addBox(scene, receiver, `memory.telephone.${ordinal}.receiverGrip`, 1.6, 1.3, 7.2, 0, 0, 0, materials.mauve);
  addLowPolySphere(scene, receiver, `memory.telephone.${ordinal}.receiverA`, 0, 0, -4.3, 1.4, 1.45, 1.8, materials.mauve);
  addLowPolySphere(scene, receiver, `memory.telephone.${ordinal}.receiverB`, 0, 0, 4.3, 1.4, 1.45, 1.8, materials.mauve);

  for (let i = 0; i < 6; i++) {
    const cord = addBox(
      scene,
      parent,
      `memory.telephone.${ordinal}.cord.${i}`,
      0.2,
      0.2,
      2.2,
      side * (3.5 + i * 0.55),
      0.5 + (i % 2) * 0.45,
      5.5 + i * 1.35,
      materials.dark,
    );
    cord.rotation.y = side * (0.2 + i * 0.06);
  }

  return [{ node: receiver, baseY: receiverBaseY, amplitude: 0.38, speed: 0.18, phase: ordinal }];
}

function buildSceneryErrors(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const motions: MotionPart[] = [];

  if (ordinal % 4 === 0) {
    for (let i = 0; i < 3; i++) {
      const echo = new TransformNode(`memory.errorDoor.${ordinal}.${i}`, scene);
      const baseY = 2.8 + i * 1.45;
      echo.position.set(-side * (13 + i * 4.2), baseY, -31 + i * 22);
      echo.rotation.y = -side * (0.16 + i * 0.2);
      echo.rotation.z = (i - 1) * 0.12;
      echo.scaling.setAll(0.72 + i * 0.18);
      echo.parent = parent;
      addBox(scene, echo, `memory.errorDoor.${ordinal}.${i}.left`, 0.34, 5.6, 0.38, -1.75, 0, 0, materials.cream);
      addBox(scene, echo, `memory.errorDoor.${ordinal}.${i}.right`, 0.34, 5.6, 0.38, 1.75, 0, 0, materials.cream);
      addBox(scene, echo, `memory.errorDoor.${ordinal}.${i}.top`, 3.84, 0.34, 0.38, 0, 2.64, 0, materials.cream);
      if (i === 1) {
        addBox(scene, echo, `memory.errorDoor.${ordinal}.${i}.void`, 3.15, 5.0, 0.04, 0, -0.16, 0.08, materials.dark);
      }
      motions.push({ node: echo, baseY, amplitude: 0.18 + i * 0.06, speed: 0.14, phase: ordinal + i });
    }
  } else if (ordinal % 4 === 1) {
    const stair = new TransformNode(`memory.errorStair.${ordinal}`, scene);
    stair.position.set(side * 14, 0.4, -24);
    stair.rotation.y = side * 0.24;
    stair.parent = parent;
    for (let i = 0; i < 9; i++) {
      const broken = i >= 3 && i <= 5;
      const step = addBox(
        scene,
        stair,
        `memory.errorStair.${ordinal}.${i}`,
        4.8,
        0.32,
        1.25,
        broken ? -side * 3.2 : i > 5 ? side * 1.15 : 0,
        i * 0.54,
        i * 1.16,
        i === 4 ? materials.pink : materials.lavender,
      );
      step.rotation.y = i === 5 ? side * 0.7 : 0;
      step.rotation.z = i === 3 ? side * 0.12 : 0;
    }
    motions.push({ node: stair, baseY: 0.4, amplitude: 0.22, speed: 0.1, phase: ordinal });
  } else if (ordinal % 4 === 2) {
    const lights = new TransformNode(`memory.errorLights.${ordinal}`, scene);
    lights.position.set(-side * 16, 0, -8);
    lights.rotation.y = -side * 0.2;
    lights.parent = parent;
    addBox(scene, lights, `memory.errorLights.${ordinal}.beam`, 15, 0.32, 0.4, 0, 10.2, 0, materials.dark);
    for (let i = -1; i <= 1; i++) {
      const length = 4.4 + (i + 1) * 1.5;
      const pole = addBox(
        scene,
        lights,
        `memory.errorLights.${ordinal}.pole.${i}`,
        0.24,
        length,
        0.24,
        i * 4.8,
        10.0 - length / 2,
        i * 0.65,
        materials.mauve,
      );
      pole.rotation.z = i * 0.08;
      addBox(
        scene,
        lights,
        `memory.errorLights.${ordinal}.light.${i}`,
        2.7,
        0.16,
        0.65,
        i * 4.8,
        9.7 - length,
        i * 0.65,
        materials.fluorescent,
      );
    }
    motions.push({ node: lights, baseY: 0, amplitude: 0.16, speed: 0.08, phase: ordinal });
  } else {
    for (let i = 0; i < 2; i++) {
      const room = new TransformNode(`memory.errorRoom.${ordinal}.${i}`, scene);
      const baseY = 3.4 + i * 3.1;
      room.position.set((i === 0 ? side : -side) * (15 + i * 4), baseY, -19 + i * 35);
      room.rotation.set(i * 0.11, side * (0.3 + i * 0.24), (i === 0 ? -1 : 1) * 0.14);
      room.scaling.setAll(0.78 + i * 0.2);
      room.parent = parent;
      addBox(scene, room, `memory.errorRoom.${ordinal}.${i}.floor`, 8.4, 0.28, 6.5, 0, 0, 0, materials.lavender);
      addBox(scene, room, `memory.errorRoom.${ordinal}.${i}.back`, 8.4, 4.8, 0.26, 0, 2.45, 3.1, materials.cream);
      addBox(scene, room, `memory.errorRoom.${ordinal}.${i}.side`, 0.26, 4.8, 6.5, -4.05, 3.2, 0, materials.cream);
      addBox(scene, room, `memory.errorRoom.${ordinal}.${i}.window`, 2.1, 1.65, 0.04, 1.6, 2.7, 2.94, materials.portal);
      motions.push({ node: room, baseY, amplitude: 0.26, speed: 0.09, phase: ordinal + i * 1.4 });
    }
  }

  return motions;
}

function buildGiants(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const dinosaur = new TransformNode(`memory.giants.${ordinal}.dinosaur`, scene);
  dinosaur.position.set(side * 28, 0, -3);
  dinosaur.rotation.y = side * 0.16;
  dinosaur.parent = parent;

  addLowPolySphere(scene, dinosaur, `memory.giants.${ordinal}.body`, 0, 6.3, 0, 5.8, 2.7, 2.5, materials.mint);
  addBox(scene, dinosaur, `memory.giants.${ordinal}.legA`, 1.05, 5.6, 1.15, -3.2, 2.8, -0.8, materials.mint);
  addBox(scene, dinosaur, `memory.giants.${ordinal}.legB`, 1.05, 5.6, 1.15, 2.8, 2.8, -0.8, materials.mint);
  addBox(scene, dinosaur, `memory.giants.${ordinal}.legC`, 0.95, 5.1, 1.05, -2.8, 2.55, 1.1, materials.mint);
  addBox(scene, dinosaur, `memory.giants.${ordinal}.legD`, 0.95, 5.1, 1.05, 2.5, 2.55, 1.1, materials.mint);

  const neckA = addBox(scene, dinosaur, `memory.giants.${ordinal}.neckA`, 1.65, 6.8, 1.65, 3.9, 9.0, 0.55, materials.mint);
  neckA.rotation.z = -0.28;
  const neckB = addBox(scene, dinosaur, `memory.giants.${ordinal}.neckB`, 1.35, 5.2, 1.35, 5.6, 14.1, 0.55, materials.mint);
  neckB.rotation.z = -0.14;
  addLowPolySphere(scene, dinosaur, `memory.giants.${ordinal}.head`, 6.35, 17.0, 0.35, 1.7, 1.25, 1.55, materials.mint);
  const tailA = addBox(scene, dinosaur, `memory.giants.${ordinal}.tailA`, 8.5, 1.35, 1.5, -7.9, 6.55, 0, materials.mint);
  tailA.rotation.z = 0.08;
  const tailB = addBox(scene, dinosaur, `memory.giants.${ordinal}.tailB`, 7.2, 0.72, 0.76, -14.7, 7.15, 0, materials.mint);
  tailB.rotation.z = 0.09;

  const motions: MotionPart[] = [
    { node: dinosaur, baseY: 0, amplitude: 0.16, speed: 0.18, phase: ordinal },
  ];
  for (let i = 0; i < 3; i++) {
    const figure = new TransformNode(`memory.giants.${ordinal}.figure.${i}`, scene);
    const scale = 0.86 + i * 0.18;
    const baseY = i === 2 ? 1.8 : 0;
    figure.position.set(-side * (22 + i * 5), baseY, -13 + i * 12);
    figure.scaling.setAll(scale);
    figure.parent = parent;
    addBox(scene, figure, `memory.giants.${ordinal}.figure.${i}.torso`, 2.5, 6.8, 1.4, 0, 8.3, 0, materials.dark);
    addBox(scene, figure, `memory.giants.${ordinal}.figure.${i}.legA`, 0.72, 5.2, 0.8, -0.62, 2.7, 0, materials.dark);
    addBox(scene, figure, `memory.giants.${ordinal}.figure.${i}.legB`, 0.72, 5.2, 0.8, 0.62, 2.7, 0, materials.dark);
    addBox(scene, figure, `memory.giants.${ordinal}.figure.${i}.armA`, 0.5, 7.8, 0.58, -1.65, 7.3, 0, materials.dark);
    addBox(scene, figure, `memory.giants.${ordinal}.figure.${i}.armB`, 0.5, 7.8, 0.58, 1.65, 7.3, 0, materials.dark);
    addLowPolySphere(scene, figure, `memory.giants.${ordinal}.figure.${i}.head`, 0, 12.5, 0, 1.4, 1.65, 1.3, materials.cream);
    motions.push({ node: figure, baseY, amplitude: 0.12 + i * 0.06, speed: 0.13, phase: ordinal + i * 1.8 });
  }

  return motions;
}

function buildStonehenge(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const monument = new TransformNode(`memory.stonehenge.${ordinal}`, scene);
  monument.position.set(side * 24, 0, 0);
  monument.rotation.y = side * 0.08;
  monument.parent = parent;

  const count = 9;
  const radius = 7.2;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const nextAngle = ((i + 1) / count) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const pillar = addBox(
      scene,
      monument,
      `memory.stonehenge.${ordinal}.pillar.${i}`,
      1.45,
      6.2,
      1.6,
      x,
      3.1,
      z,
      i % 3 === 0 ? materials.cream : materials.lavender,
    );
    pillar.rotation.y = -angle;
    pillar.rotation.z = Math.sin(i * 2.3) * 0.025;

    const middleAngle = (angle + nextAngle) / 2;
    const chord = 2 * radius * Math.sin(Math.PI / count) + 0.45;
    const lintel = addBox(
      scene,
      monument,
      `memory.stonehenge.${ordinal}.lintel.${i}`,
      chord,
      0.72,
      1.55,
      Math.cos(middleAngle) * radius * Math.cos(Math.PI / count),
      6.35,
      Math.sin(middleAngle) * radius * Math.cos(Math.PI / count),
      i % 3 === 0 ? materials.cream : materials.lavender,
    );
    lintel.rotation.y = -middleAngle - Math.PI / 2;
  }

  addBox(scene, monument, `memory.stonehenge.${ordinal}.innerA`, 1.65, 8.0, 1.7, 0, 4, -2.45, materials.mauve);
  addBox(scene, monument, `memory.stonehenge.${ordinal}.innerB`, 1.65, 8.0, 1.7, 0, 4, 2.45, materials.mauve);
  addBox(scene, monument, `memory.stonehenge.${ordinal}.innerTop`, 1.7, 0.85, 6.4, 0, 8.1, 0, materials.mauve);
  addLowPolySphere(scene, monument, `memory.stonehenge.${ordinal}.centre`, 0, 0.42, 0, 1.25, 0.42, 1.25, materials.pink);

  return [{ node: monument, baseY: 0, amplitude: 0.16, speed: 0.11, phase: ordinal }];
}

function buildPyramid(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const monument = new TransformNode(`memory.pyramid.${ordinal}`, scene);
  monument.position.set(side * 28, 0, 0);
  monument.parent = parent;

  const pyramid = addCylinder(
    scene,
    monument,
    `memory.pyramid.${ordinal}.main`,
    0.18,
    22,
    15.8,
    4,
    0,
    7.9,
    0,
    materials.yellow,
  );
  pyramid.rotation.y = Math.PI / 4;
  addBox(
    scene,
    monument,
    `memory.pyramid.${ordinal}.door`,
    0.12,
    3.15,
    2.25,
    -side * 7.05,
    1.58,
    0,
    materials.dark,
  );

  for (const [index, z] of [-12.5, 12.5].entries()) {
    const satellite = addCylinder(
      scene,
      monument,
      `memory.pyramid.${ordinal}.satellite.${index}`,
      0.12,
      7.2 - index * 0.8,
      5.4 - index * 0.45,
      4,
      side * (4.3 + index),
      2.7 - index * 0.225,
      z,
      index === 0 ? materials.cream : materials.lavender,
    );
    satellite.rotation.y = Math.PI / 4;
  }

  const floatingTip = addCylinder(
    scene,
    monument,
    `memory.pyramid.${ordinal}.floatingTip`,
    0.08,
    2.5,
    2.0,
    4,
    0,
    18.4,
    0,
    materials.pink,
  );
  floatingTip.rotation.y = Math.PI / 4;

  return [{ node: monument, baseY: 0, amplitude: 0.12, speed: 0.09, phase: ordinal * 0.7 }];
}

function buildSkyGarden(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const garden = new TransformNode(`memory.skyGarden.${ordinal}`, scene);
  garden.position.set(side * 25, 6.4, 0);
  garden.rotation.y = -side * 0.12;
  garden.parent = parent;

  const terraces = [
    { width: 17, depth: 12, y: 0, material: materials.lavender },
    { width: 12.5, depth: 9.2, y: 3.0, material: materials.cream },
    { width: 8.5, depth: 6.2, y: 6.0, material: materials.mint },
  ] as const;

  for (const [level, terrace] of terraces.entries()) {
    addBox(
      scene,
      garden,
      `memory.skyGarden.${ordinal}.terrace.${level}`,
      terrace.width,
      0.72,
      terrace.depth,
      0,
      terrace.y,
      0,
      terrace.material,
    );
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 === 0 ? -1 : 1) * (terrace.width * 0.27);
      const z = (i < 2 ? -1 : 1) * (terrace.depth * 0.28);
      addLowPolySphere(
        scene,
        garden,
        `memory.skyGarden.${ordinal}.foliage.${level}.${i}`,
        x,
        terrace.y + 1.25 + (i % 2) * 0.25,
        z,
        1.55 - level * 0.12,
        1.35 + (i % 2) * 0.22,
        1.45,
        i === 3 && level === 2 ? materials.pink : materials.mint,
      );
    }
  }

  addBox(scene, garden, `memory.skyGarden.${ordinal}.waterfall`, 0.14, 10.5, 2.1, -side * 8.42, 0.25, 1.7, materials.cyan);
  for (let i = 0; i < 7; i++) {
    const length = 4.5 + (i % 3) * 1.25;
    const root = addBox(
      scene,
      garden,
      `memory.skyGarden.${ordinal}.root.${i}`,
      0.18 + (i % 2) * 0.08,
      length,
      0.2,
      -6.6 + i * 2.2,
      -0.3 - length / 2,
      i % 2 === 0 ? -3.7 : 3.7,
      i % 3 === 0 ? materials.pink : materials.mauve,
    );
    root.rotation.z = (i - 3) * 0.025;
  }

  return [{ node: garden, baseY: 6.4, amplitude: 0.48, speed: 0.12, phase: ordinal * 0.6 }];
}

function buildGiantUmbrella(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const umbrella = new TransformNode(`memory.umbrella.${ordinal}`, scene);
  umbrella.position.set(side * 24, 0, 0);
  umbrella.rotation.z = side * 0.025;
  umbrella.parent = parent;

  addCylinder(scene, umbrella, `memory.umbrella.${ordinal}.shaft`, 0.5, 0.62, 14.8, 8, 0, 7.5, 0, materials.mauve);
  const canopy = addCylinder(
    scene,
    umbrella,
    `memory.umbrella.${ordinal}.canopy`,
    1.2,
    19.5,
    3.2,
    12,
    0,
    16.0,
    0,
    materials.pink,
  );
  canopy.rotation.y = Math.PI / 12;
  addLowPolySphere(scene, umbrella, `memory.umbrella.${ordinal}.cap`, 0, 18.0, 0, 0.55, 0.72, 0.55, materials.cream);

  addBox(scene, umbrella, `memory.umbrella.${ordinal}.handleA`, 0.58, 2.5, 0.58, 0, 0.75, 0, materials.mauve);
  const handleB = addBox(scene, umbrella, `memory.umbrella.${ordinal}.handleB`, 2.8, 0.58, 0.58, -side * 1.1, -0.3, 0, materials.mauve);
  handleB.rotation.z = side * 0.22;
  addBox(scene, umbrella, `memory.umbrella.${ordinal}.handleEnd`, 0.58, 2.1, 0.58, -side * 2.42, 0.45, 0, materials.mauve);

  for (let i = -1; i <= 1; i++) {
    const chair = new TransformNode(`memory.umbrella.${ordinal}.chair.${i}`, scene);
    chair.position.set(i * 4.1, 0, 3.1 + Math.abs(i) * 1.4);
    chair.rotation.y = i * 0.28;
    chair.parent = umbrella;
    addBox(scene, chair, `memory.umbrella.${ordinal}.chair.${i}.seat`, 2.2, 0.3, 2.0, 0, 1.2, 0, materials.cream);
    addBox(scene, chair, `memory.umbrella.${ordinal}.chair.${i}.back`, 2.2, 2.6, 0.3, 0, 2.45, 0.85, materials.cream);
    addBox(scene, chair, `memory.umbrella.${ordinal}.chair.${i}.legA`, 0.22, 1.2, 0.22, -0.8, 0.6, -0.65, materials.dark);
    addBox(scene, chair, `memory.umbrella.${ordinal}.chair.${i}.legB`, 0.22, 1.2, 0.22, 0.8, 0.6, -0.65, materials.dark);
  }

  return [{ node: umbrella, baseY: 0, amplitude: 0.22, speed: 0.13, phase: ordinal }];
}

function buildMoai(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const island = new TransformNode(`memory.moai.${ordinal}`, scene);
  island.position.set(side * 23, 0, 0);
  island.rotation.y = -side * 0.06;
  island.parent = parent;

  const motions: MotionPart[] = [];
  for (let i = 0; i < 4; i++) {
    const statue = new TransformNode(`memory.moai.${ordinal}.statue.${i}`, scene);
    const scale = 0.82 + i * 0.09;
    statue.position.set((i % 2 === 0 ? -side : side) * 1.1, 0, -13.5 + i * 9);
    statue.rotation.y = side * (i - 1.5) * 0.035;
    statue.scaling.setAll(scale);
    statue.parent = island;

    addBox(scene, statue, `memory.moai.${ordinal}.body.${i}`, 3.8, 6.0, 3.1, 0, 3.0, 0, materials.lavender);
    addLowPolySphere(scene, statue, `memory.moai.${ordinal}.head.${i}`, 0, 9.0, 0, 2.05, 3.55, 1.7, materials.cream);
    addBox(scene, statue, `memory.moai.${ordinal}.brow.${i}`, 0.18, 0.5, 2.65, -side * 1.88, 9.65, 0, materials.mauve);
    addBox(scene, statue, `memory.moai.${ordinal}.nose.${i}`, 2.25, 0.72, 0.78, -side * 2.3, 9.1, 0, materials.cream);
    addBox(scene, statue, `memory.moai.${ordinal}.mouth.${i}`, 0.16, 0.32, 1.55, -side * 1.94, 7.85, 0, materials.dark);
    addBox(scene, statue, `memory.moai.${ordinal}.base.${i}`, 5.2, 0.7, 4.5, 0, 0.35, 0, materials.mauve);

    motions.push({
      node: statue,
      baseY: 0,
      amplitude: i === 2 ? 0.38 : 0.08,
      speed: 0.08 + i * 0.012,
      phase: ordinal + i * 1.7,
    });
  }

  return motions;
}

function buildWoundedGiant(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const giant = new TransformNode(`memory.woundedGiant.${ordinal}`, scene);
  giant.position.set(side * 26, 0, 0);
  giant.rotation.z = side * 0.1;
  giant.rotation.y = -side * 0.14;
  giant.parent = parent;

  addBox(scene, giant, `memory.woundedGiant.${ordinal}.torso`, 4.8, 8.0, 2.65, 0, 10.0, 0, materials.dark);
  addBox(scene, giant, `memory.woundedGiant.${ordinal}.legA`, 1.35, 7.2, 1.4, -1.25, 3.65, 0, materials.dark);
  addBox(scene, giant, `memory.woundedGiant.${ordinal}.legB`, 1.35, 7.2, 1.4, 1.25, 3.65, 0, materials.dark);
  addBox(scene, giant, `memory.woundedGiant.${ordinal}.footA`, 2.4, 0.8, 3.1, -1.25, 0.42, -0.55, materials.dark);
  addBox(scene, giant, `memory.woundedGiant.${ordinal}.footB`, 2.4, 0.8, 3.1, 1.25, 0.42, -0.55, materials.dark);

  const armA = addBox(scene, giant, `memory.woundedGiant.${ordinal}.armA`, 1.0, 9.0, 1.15, -3.1, 9.2, 0, materials.dark);
  armA.rotation.z = -side * 0.18;
  const armB = addBox(scene, giant, `memory.woundedGiant.${ordinal}.armB`, 1.0, 9.0, 1.15, 3.2, 10.5, 0, materials.dark);
  armB.rotation.z = side * 0.35;
  addLowPolySphere(scene, giant, `memory.woundedGiant.${ordinal}.head`, 0, 16.2, 0, 2.0, 2.35, 1.85, materials.cream);
  addBox(scene, giant, `memory.woundedGiant.${ordinal}.blindfold`, 4.0, 0.65, 2.0, 0, 16.55, -0.05, materials.mauve);
  addBox(scene, giant, `memory.woundedGiant.${ordinal}.sash`, 5.15, 1.6, 2.85, 0, 6.55, 0, materials.lavender);

  const arrowHeights = [8.0, 10.6, 12.55] as const;
  for (const [index, height] of arrowHeights.entries()) {
    const arrow = new TransformNode(`memory.woundedGiant.${ordinal}.arrow.${index}`, scene);
    arrow.position.set(0, height, (index - 1) * 0.72);
    arrow.rotation.z = side * (-0.18 + index * 0.16);
    arrow.parent = giant;
    addBox(scene, arrow, `memory.woundedGiant.${ordinal}.shaft.${index}`, 12.5, 0.2, 0.2, 0, 0, 0, materials.pink);
    const arrowhead = addCylinder(
      scene,
      arrow,
      `memory.woundedGiant.${ordinal}.head.${index}`,
      0.08,
      1.35,
      2.0,
      4,
      -side * 6.6,
      0,
      0,
      materials.pink,
    );
    arrowhead.rotation.z = side * Math.PI / 2;
  }

  return [{ node: giant, baseY: 0, amplitude: 0.12, speed: 0.1, phase: ordinal * 0.85 }];
}

function buildSunIdol(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const idol = new TransformNode(`memory.sunIdol.${ordinal}`, scene);
  idol.position.set(side * 25, 0, 0);
  idol.parent = parent;

  addBox(scene, idol, `memory.sunIdol.${ordinal}.stepA`, 9.5, 1.0, 8.2, 0, 0.5, 0, materials.mauve);
  addBox(scene, idol, `memory.sunIdol.${ordinal}.stepB`, 6.8, 1.0, 6.0, 0, 1.5, 0, materials.lavender);
  addBox(scene, idol, `memory.sunIdol.${ordinal}.body`, 3.9, 8.0, 4.8, 0, 6.0, 0, materials.yellow);
  addBox(scene, idol, `memory.sunIdol.${ordinal}.belt`, 4.15, 1.0, 5.05, 0, 4.0, 0, materials.pink);

  const armA = addBox(scene, idol, `memory.sunIdol.${ordinal}.armA`, 1.0, 7.5, 1.1, 0, 8.3, -4.15, materials.yellow);
  armA.rotation.x = -0.34;
  const armB = addBox(scene, idol, `memory.sunIdol.${ordinal}.armB`, 1.0, 7.5, 1.1, 0, 8.3, 4.15, materials.yellow);
  armB.rotation.x = 0.34;

  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const ray = addBox(
      scene,
      idol,
      `memory.sunIdol.${ordinal}.ray.${i}`,
      0.62,
      4.2,
      0.62,
      0,
      15.4 + Math.cos(angle) * 5.05,
      Math.sin(angle) * 5.05,
      i % 3 === 0 ? materials.pink : materials.yellow,
    );
    ray.rotation.x = angle;
  }

  const sun = addCylinder(
    scene,
    idol,
    `memory.sunIdol.${ordinal}.sun`,
    7.4,
    7.4,
    0.75,
    12,
    0,
    15.4,
    0,
    materials.yellow,
  );
  sun.rotation.z = Math.PI / 2;
  const faceX = -side * 0.43;
  addBox(scene, idol, `memory.sunIdol.${ordinal}.eyeA`, 0.13, 0.62, 0.76, faceX, 16.15, -1.25, materials.dark);
  addBox(scene, idol, `memory.sunIdol.${ordinal}.eyeB`, 0.13, 0.62, 0.76, faceX, 16.15, 1.25, materials.dark);
  addBox(scene, idol, `memory.sunIdol.${ordinal}.mouth`, 0.13, 0.38, 2.2, faceX, 14.3, 0, materials.dark);

  return [{ node: idol, baseY: 0, amplitude: 0.24, speed: 0.085, phase: ordinal * 0.72 }];
}

function buildFirstPair(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const garden = new TransformNode(`memory.firstPair.${ordinal}`, scene);
  garden.position.set(side * 24, 0, 0);
  garden.rotation.y = side * 0.08;
  garden.parent = parent;

  const tree = new TransformNode(`memory.firstPair.${ordinal}.tree`, scene);
  tree.position.set(side * 2.6, 0, 0);
  tree.parent = garden;
  addBox(scene, tree, `memory.firstPair.${ordinal}.trunk`, 1.25, 9.5, 1.25, 0, 4.75, 0, materials.mauve);
  const branchA = addBox(scene, tree, `memory.firstPair.${ordinal}.branchA`, 0.7, 5.2, 0.72, 0, 8.2, -2.0, materials.mauve);
  branchA.rotation.x = -0.62;
  const branchB = addBox(scene, tree, `memory.firstPair.${ordinal}.branchB`, 0.7, 5.2, 0.72, 0, 8.2, 2.0, materials.mauve);
  branchB.rotation.x = 0.62;
  addLowPolySphere(scene, tree, `memory.firstPair.${ordinal}.crownA`, 0, 11.2, 0, 4.4, 3.6, 4.5, materials.mint);
  addLowPolySphere(scene, tree, `memory.firstPair.${ordinal}.crownB`, 0, 10.0, -3.1, 2.7, 2.5, 2.8, materials.mint);
  addLowPolySphere(scene, tree, `memory.firstPair.${ordinal}.crownC`, 0, 10.0, 3.1, 2.7, 2.5, 2.8, materials.mint);
  addLowPolySphere(scene, tree, `memory.firstPair.${ordinal}.fruitA`, -side * 3.1, 10.5, -2.2, 0.48, 0.48, 0.48, materials.pink);
  addLowPolySphere(scene, tree, `memory.firstPair.${ordinal}.fruitB`, -side * 3.2, 9.25, 2.45, 0.48, 0.48, 0.48, materials.pink);

  const motions: MotionPart[] = [
    { node: tree, baseY: 0, amplitude: 0.16, speed: 0.1, phase: ordinal },
  ];
  for (let i = 0; i < 2; i++) {
    const figure = new TransformNode(`memory.firstPair.${ordinal}.figure.${i}`, scene);
    figure.position.set(-side * 2.0, 0, i === 0 ? -4.8 : 4.8);
    figure.rotation.y = side * (i === 0 ? -0.08 : 0.08);
    figure.parent = garden;
    const bodyMaterial = i === 0 ? materials.cream : materials.lavender;
    addBox(scene, figure, `memory.firstPair.${ordinal}.torso.${i}`, 1.8, 5.0, 2.3, 0, 6.8, 0, bodyMaterial);
    addBox(scene, figure, `memory.firstPair.${ordinal}.legA.${i}`, 0.68, 4.2, 0.72, 0, 2.2, -0.58, bodyMaterial);
    addBox(scene, figure, `memory.firstPair.${ordinal}.legB.${i}`, 0.68, 4.2, 0.72, 0, 2.2, 0.58, bodyMaterial);
    addBox(scene, figure, `memory.firstPair.${ordinal}.armA.${i}`, 0.5, 5.6, 0.56, 0, 6.4, -1.5, bodyMaterial);
    addBox(scene, figure, `memory.firstPair.${ordinal}.armB.${i}`, 0.5, 5.6, 0.56, 0, 6.4, 1.5, bodyMaterial);
    addLowPolySphere(scene, figure, `memory.firstPair.${ordinal}.head.${i}`, 0, 10.2, 0, 1.15, 1.38, 1.15, bodyMaterial);
    addBox(scene, figure, `memory.firstPair.${ordinal}.leaf.${i}`, 2.1, 1.6, 2.65, 0, 4.55, 0, materials.mint);
    if (i === 1) {
      addBox(scene, figure, `memory.firstPair.${ordinal}.hair.${i}`, 0.48, 3.6, 2.4, side * 0.82, 9.0, 0, materials.dark);
    }
    motions.push({
      node: figure,
      baseY: 0,
      amplitude: 0.12,
      speed: 0.09,
      phase: ordinal + i * Math.PI,
    });
  }

  return motions;
}

function buildBackrooms(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const x = side * 15.5;
  const farWallX = x + side * 6.65;
  const openWallX = x - side * 6.65;

  // A small, impossible roadside room: low ceiling, repeated partitions and
  // fluorescent bars. The road-facing wall is deliberately broken so the
  // player catches brief views of the same-looking corridors while passing.
  addBox(scene, parent, `memory.backrooms.${ordinal}.floor`, 13.5, 0.18, 27, x, 0.09, 0, materials.yellow);
  addBox(scene, parent, `memory.backrooms.${ordinal}.ceiling`, 13.5, 0.2, 27, x, 3.5, 0, materials.yellow);
  addBox(scene, parent, `memory.backrooms.${ordinal}.farWall`, 0.24, 3.4, 27, farWallX, 1.7, 0, materials.yellow);
  addBox(scene, parent, `memory.backrooms.${ordinal}.endA`, 13.5, 3.4, 0.24, x, 1.7, -13.4, materials.yellow);
  addBox(scene, parent, `memory.backrooms.${ordinal}.endB`, 13.5, 3.4, 0.24, x, 1.7, 13.4, materials.yellow);
  addBox(scene, parent, `memory.backrooms.${ordinal}.openA`, 0.24, 3.4, 6.2, openWallX, 1.7, -10.2, materials.yellow);
  addBox(scene, parent, `memory.backrooms.${ordinal}.openB`, 0.24, 3.4, 6.2, openWallX, 1.7, 10.2, materials.yellow);

  for (let i = -2; i <= 2; i++) {
    const z = i * 5.2;
    addBox(
      scene,
      parent,
      `memory.backrooms.${ordinal}.column.${i}`,
      0.46,
      3.35,
      0.46,
      x - side * 2.7,
      1.7,
      z,
      materials.yellow,
    );
    addBox(
      scene,
      parent,
      `memory.backrooms.${ordinal}.light.${i}`,
      4.8,
      0.07,
      0.3,
      x + side * 1.7,
      3.36,
      z,
      materials.fluorescent,
    );
  }

  for (const z of [-6.9, 6.9]) {
    addBox(
      scene,
      parent,
      `memory.backrooms.${ordinal}.partition.${z}`,
      6.0,
      3.35,
      0.24,
      x + side * 3.7,
      1.7,
      z,
      materials.yellow,
    );
  }

  addBox(
    scene,
    parent,
    `memory.backrooms.${ordinal}.doorway`,
    0.08,
    2.65,
    1.9,
    farWallX - side * 0.14,
    1.34,
    3.4,
    materials.dark,
  );
  return [];
}

function buildPortal(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  ordinal: number,
): MotionPart[] {
  addBox(scene, parent, `memory.portal.${ordinal}.left`, 0.5, 8.6, 0.65, -4.75, 4.3, 0, materials.frame);
  addBox(scene, parent, `memory.portal.${ordinal}.right`, 0.5, 8.6, 0.65, 4.75, 4.3, 0, materials.frame);
  addBox(scene, parent, `memory.portal.${ordinal}.top`, 10, 0.5, 0.65, 0, 8.35, 0, materials.frame);
  addBox(scene, parent, `memory.portal.${ordinal}.light`, 9, 7.8, 0.035, 0, 4.05, 0.1, materials.portal);

  const echo = new TransformNode(`memory.portal.${ordinal}.echo`, scene);
  echo.position.z = 18;
  echo.scaling.setAll(0.58);
  echo.parent = parent;
  addBox(scene, echo, `memory.portal.${ordinal}.echo.left`, 0.5, 8.6, 0.65, -4.75, 4.3, 0, materials.lavender);
  addBox(scene, echo, `memory.portal.${ordinal}.echo.right`, 0.5, 8.6, 0.65, 4.75, 4.3, 0, materials.lavender);
  addBox(scene, echo, `memory.portal.${ordinal}.echo.top`, 10, 0.5, 0.65, 0, 8.35, 0, materials.lavender);

  return [{ node: parent, baseY: 0, amplitude: 0.12, speed: 0.42, phase: ordinal }];
}

function buildPool(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const x = side * 17;
  addBox(scene, parent, `memory.pool.${ordinal}.floor`, 12, 0.12, 18, x, 0.09, 0, materials.cyan);
  addBox(scene, parent, `memory.pool.${ordinal}.rimL`, 0.55, 0.65, 19, x - 6.2, 0.33, 0, materials.cream);
  addBox(scene, parent, `memory.pool.${ordinal}.rimR`, 0.55, 0.65, 19, x + 6.2, 0.33, 0, materials.cream);
  addBox(scene, parent, `memory.pool.${ordinal}.rimF`, 12.9, 0.65, 0.55, x, 0.33, -9.2, materials.cream);
  addBox(scene, parent, `memory.pool.${ordinal}.rimB`, 12.9, 0.65, 0.55, x, 0.33, 9.2, materials.cream);
  addBox(scene, parent, `memory.pool.${ordinal}.board`, 1.15, 0.16, 4.8, x, 1.25, -6.7, materials.pink);
  addBox(scene, parent, `memory.pool.${ordinal}.stand`, 0.35, 1.35, 0.35, x, 0.68, -8.2, materials.frame);

  const float = addBox(
    scene,
    parent,
    `memory.pool.${ordinal}.float`,
    2.2,
    0.14,
    0.7,
    x + side * 2.6,
    0.32,
    1.8,
    materials.pink,
  );
  float.rotation.y = 0.42;
  return [{ node: float, baseY: 0.32, amplitude: 0.11, speed: 0.65, phase: ordinal * 0.8 }];
}

function buildPlayground(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const x = side * 15;
  addBox(scene, parent, `memory.play.${ordinal}.postA`, 0.28, 4.6, 0.28, x - 3.2, 2.3, 0, materials.frame);
  addBox(scene, parent, `memory.play.${ordinal}.postB`, 0.28, 4.6, 0.28, x + 3.2, 2.3, 0, materials.frame);
  addBox(scene, parent, `memory.play.${ordinal}.beam`, 7, 0.3, 0.32, x, 4.5, 0, materials.frame);

  const motions: MotionPart[] = [];
  for (const offset of [-1.45, 1.45]) {
    const swing = new TransformNode(`memory.play.${ordinal}.swing.${offset}`, scene);
    swing.position.set(x + offset, 4.35, 0);
    swing.parent = parent;
    addBox(scene, swing, `memory.play.${ordinal}.ropeA.${offset}`, 0.07, 2.9, 0.07, -0.45, -1.45, 0, materials.mauve);
    addBox(scene, swing, `memory.play.${ordinal}.ropeB.${offset}`, 0.07, 2.9, 0.07, 0.45, -1.45, 0, materials.mauve);
    addBox(scene, swing, `memory.play.${ordinal}.seat.${offset}`, 1.2, 0.16, 0.55, 0, -2.9, 0, materials.pink);
    motions.push({
      node: swing,
      baseY: 4.35,
      amplitude: 0.18,
      speed: 0.58,
      phase: ordinal + offset,
      rotateX: true,
    });
  }

  const seesaw = addBox(scene, parent, `memory.play.${ordinal}.seesaw`, 5.8, 0.22, 0.65, x, 1.0, 6, materials.lavender);
  seesaw.rotation.z = 0.16 * side;
  addBox(scene, parent, `memory.play.${ordinal}.pivot`, 0.55, 1.3, 0.55, x, 0.58, 6, materials.cream);
  return motions;
}

function buildHouses(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const motions: MotionPart[] = [];
  for (let i = 0; i < 4; i++) {
    const house = new TransformNode(`memory.house.${ordinal}.${i}`, scene);
    const baseY = i === 3 ? 3.2 : 0;
    house.position.set(side * (18 + i * 0.7), baseY, -18 + i * 12);
    house.scaling.setAll(i === 3 ? 1.22 : 1);
    house.parent = parent;
    addBox(scene, house, `memory.house.${ordinal}.${i}.body`, 7.2, 4.5, 6.4, 0, 2.25, 0, i === 3 ? materials.lavender : materials.cream);
    const roofLeft = addBox(scene, house, `memory.house.${ordinal}.${i}.roofL`, 4.7, 0.3, 7.0, -1.75, 5.1, 0, materials.pink);
    const roofRight = addBox(scene, house, `memory.house.${ordinal}.${i}.roofR`, 4.7, 0.3, 7.0, 1.75, 5.1, 0, materials.pink);
    roofLeft.rotation.z = 0.55;
    roofRight.rotation.z = -0.55;
    addBox(scene, house, `memory.house.${ordinal}.${i}.door`, 1.35, 2.7, 0.12, 0, 1.35, -3.25, materials.mauve);
    addBox(scene, house, `memory.house.${ordinal}.${i}.window`, 1.7, 1.25, 0.14, -2.1, 2.65, -3.27, materials.cyan);
    if (i === 3) {
      motions.push({ node: house, baseY, amplitude: 0.7, speed: 0.3, phase: ordinal * 1.4 });
    }
  }
  return motions;
}

function buildBusStop(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  const x = side * 11.5;
  addBox(scene, parent, `memory.bus.${ordinal}.back`, 8.2, 3.7, 0.12, x, 1.85, 1.5, materials.glass);
  addBox(scene, parent, `memory.bus.${ordinal}.roof`, 8.8, 0.25, 3.4, x, 3.8, 0, materials.cream);
  addBox(scene, parent, `memory.bus.${ordinal}.postA`, 0.25, 3.8, 0.25, x - 4, 1.9, 0, materials.frame);
  addBox(scene, parent, `memory.bus.${ordinal}.postB`, 0.25, 3.8, 0.25, x + 4, 1.9, 0, materials.frame);
  addBox(scene, parent, `memory.bus.${ordinal}.bench`, 5.2, 0.32, 1.0, x, 1.1, 0.75, materials.lavender);
  addBox(scene, parent, `memory.bus.${ordinal}.benchLegA`, 0.22, 1.05, 0.22, x - 2, 0.55, 0.75, materials.mauve);
  addBox(scene, parent, `memory.bus.${ordinal}.benchLegB`, 0.22, 1.05, 0.22, x + 2, 0.55, 0.75, materials.mauve);
  addBox(scene, parent, `memory.bus.${ordinal}.signPole`, 0.22, 4.8, 0.22, x - side * 5.3, 2.4, -1.8, materials.frame);
  const sign = addBox(scene, parent, `memory.bus.${ordinal}.sign`, 2.1, 1.5, 0.18, x - side * 5.3, 4.5, -1.8, materials.pink);
  return [{ node: sign, baseY: 4.5, amplitude: 0.18, speed: 0.5, phase: ordinal * 0.73 }];
}

function buildRoadAnomaly(
  scene: Scene,
  parent: TransformNode,
  roadMaterial: StandardMaterial,
  markMaterial: StandardMaterial,
  ordinal: number,
): void {
  const root = new TransformNode(`memory.roadError.${ordinal}`, scene);
  root.position.z = -27;
  root.parent = parent;

  // This thin plate only hides the ordinary dashed centerline. It is visual
  // and intentionally has no collider, so vehicle grip remains unchanged.
  addBox(scene, root, `memory.roadError.${ordinal}.cover`, 7.45, 0.018, 15.5, 0, 0.082, 0, roadMaterial);

  switch (ordinal % 4) {
    case 0:
      for (let i = -4; i <= 4; i++) {
        addBox(scene, root, `memory.roadError.${ordinal}.cross.${i}`, 7.2, 0.025, 0.42, 0, 0.1, i * 1.15, markMaterial);
      }
      break;
    case 1:
      for (let i = -2; i <= 2; i++) {
        const dash = addBox(scene, root, `memory.roadError.${ordinal}.drift.${i}`, 0.22, 0.025, 2.6, i * 0.75, 0.1, i * 2.8, markMaterial);
        dash.rotation.y = i * 0.08;
      }
      break;
    case 2: {
      const left = addBox(scene, root, `memory.roadError.${ordinal}.chevronL`, 0.28, 0.025, 5.0, -1.5, 0.1, 0, markMaterial);
      const right = addBox(scene, root, `memory.roadError.${ordinal}.chevronR`, 0.28, 0.025, 5.0, 1.5, 0.1, 0, markMaterial);
      left.rotation.y = -0.62;
      right.rotation.y = 0.62;
      break;
    }
    case 3:
      for (let i = -2; i <= 2; i++) {
        addBox(scene, root, `memory.roadError.${ordinal}.doubleA.${i}`, 0.18, 0.025, 2.2, -1.15, 0.1, i * 3, markMaterial);
        addBox(scene, root, `memory.roadError.${ordinal}.doubleB.${i}`, 0.18, 0.025, 2.2, 1.15, 0.1, i * 3, markMaterial);
      }
      break;
  }
}

function animateEncounter(encounter: Encounter, elapsedSeconds: number): void {
  for (const motion of encounter.motions) {
    const wave = Math.sin(elapsedSeconds * motion.speed + motion.phase);
    if (motion.rotateX) {
      motion.node.rotation.x = wave * motion.amplitude;
    } else {
      motion.node.position.y = motion.baseY + wave * motion.amplitude;
    }
  }

  if (encounter.kind === "portal") {
    const pulse = 1 + Math.sin(elapsedSeconds * 0.7 + encounter.ordinal) * 0.008;
    encounter.visual.scaling.set(pulse, 1 / pulse, pulse);
  }
}

function createMaterials(scene: Scene): MemoryMaterials {
  const frame = flatMaterial("memory.mat.frame", scene, palette.cream, 0.55);
  const portal = flatMaterial("memory.mat.portal", scene, palette.pink, 1);
  portal.alpha = 0.09;
  portal.backFaceCulling = false;
  const glass = flatMaterial("memory.mat.glass", scene, palette.cyan, 0.8);
  glass.alpha = 0.16;
  glass.backFaceCulling = false;
  return {
    frame,
    portal,
    cream: flatMaterial("memory.mat.cream", scene, palette.cream, 0.3),
    pink: flatMaterial("memory.mat.pink", scene, palette.pink, 0.38),
    lavender: flatMaterial("memory.mat.lavender", scene, palette.lavender, 0.38),
    cyan: flatMaterial("memory.mat.cyan", scene, palette.cyan, 0.48),
    mint: flatMaterial("memory.mat.mint", scene, palette.mint, 0.35),
    mauve: flatMaterial("memory.mat.mauve", scene, palette.mauve, 0.25),
    yellow: flatMaterial("memory.mat.yellow", scene, new Color3(0.72, 0.67, 0.4), 0.28),
    fluorescent: flatMaterial("memory.mat.fluorescent", scene, new Color3(0.98, 0.93, 0.67), 0.95),
    dark: flatMaterial("memory.mat.dark", scene, new Color3(0.09, 0.075, 0.12), 0.18),
    glass,
    roadMark: flatMaterial("memory.mat.roadMark", scene, palette.cream, 0.72),
  };
}

function flatMaterial(
  name: string,
  scene: Scene,
  color: Color3,
  emissiveScale: number,
): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = color;
  material.emissiveColor = color.scale(emissiveScale);
  material.specularColor = new Color3(0, 0, 0);
  return material;
}

function addBox(
  scene: Scene,
  parent: TransformNode,
  name: string,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  material: StandardMaterial,
): Mesh {
  const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
  mesh.position.set(x, y, z);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.parent = parent;
  return mesh;
}

function addCylinder(
  scene: Scene,
  parent: TransformNode,
  name: string,
  diameterTop: number,
  diameterBottom: number,
  height: number,
  tessellation: number,
  x: number,
  y: number,
  z: number,
  material: StandardMaterial,
): Mesh {
  const mesh = MeshBuilder.CreateCylinder(
    name,
    { diameterTop, diameterBottom, height, tessellation },
    scene,
  );
  mesh.position.set(x, y, z);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.parent = parent;
  return mesh;
}

function addLowPolySphere(
  scene: Scene,
  parent: TransformNode,
  name: string,
  x: number,
  y: number,
  z: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  material: StandardMaterial,
): Mesh {
  const mesh = MeshBuilder.CreateSphere(name, { diameter: 2, segments: 6 }, scene);
  mesh.position.set(x, y, z);
  mesh.scaling.set(scaleX, scaleY, scaleZ);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.parent = parent;
  return mesh;
}

function cumulativeDistances(points: ReadonlyArray<Vec2>): number[] {
  const cumulative = new Array<number>(points.length);
  cumulative[0] = 0;
  for (let i = 1; i < points.length; i++) {
    cumulative[i] = cumulative[i - 1] + Math.hypot(
      points[i].x - points[i - 1].x,
      points[i].z - points[i - 1].z,
    );
  }
  return cumulative;
}

function samplePath(
  points: ReadonlyArray<Vec2>,
  cumulative: ReadonlyArray<number>,
  targetDistance: number,
): PathSample | null {
  if (points.length < 2 || cumulative.length !== points.length) return null;
  let high = cumulative.length - 1;
  let low = 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (cumulative[mid] < targetDistance) low = mid + 1;
    else high = mid;
  }
  const index = Math.max(1, low);
  const a = points[index - 1];
  const b = points[index];
  const segmentStart = cumulative[index - 1];
  const segmentLength = Math.max(0.0001, cumulative[index] - segmentStart);
  const t = clamp01((targetDistance - segmentStart) / segmentLength);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return {
    x: a.x + dx * t,
    z: a.z + dz * t,
    yaw: Math.atan2(dx, dz),
  };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
