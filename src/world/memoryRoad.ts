import { shuffled } from "./relics/deck";
import type { PhysicsWorld } from "../physics/world";
import { SceneryBodies } from "../physics/scenery";
import type { RoadClearance } from "../track/clearance";
import { settleSite, solidMesh } from "./site";
import { Props, brass, blush, oak, tau } from "./props";
import { doorway, hangingLights, roomFragment, stairway } from "./fragments";
import { noonDoor, otherSide } from "./noonDoor";
import { furnish } from "./vignettes";
import { panes } from "../render/panes";
import { busStop, pool, playground, type MotionPart } from "./parks";
import { sunDisc } from "./sunDisc";
import { broadleaf } from "./foliage";
import { cottage } from "./country";
import { skyGarden } from "./skyGarden";
import { waterSurface } from "./terrain";
import { parasol } from "./parasol";
import { corridorMaterial } from "./interior";
import { moai, pyramidCourses, ruinGround, stoneRing } from "./stone";
import { contactMaterial, Footprints } from "./contact";
import { exterior } from "../render/exterior";
import { soilSurface } from "../render/landscape";
import type { RenderContext } from "../render/scene";
import { buildCorridor, buildSauropod, buildWatcher } from "./landmarks";
import { Mesh, MeshBuilder, Scene, ShaderMaterial, TransformNode, Vector3 } from "../babylon";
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

interface ReservedSite {
  distanceAlong: number;
  ordinal: number;
  kind: EncounterKind;
  side: -1 | 1;
  position: PathSample;
  vignette: Vector3;
}

interface Encounter {
  ordinal: number;
  kind: EncounterKind;
  root: TransformNode;
  bodies: SceneryBodies;
  position: { x: number; z: number };
  soundOrigin: Vector3;
  vignette: Vector3;
  distanceAlong: number;
  message: string;
  intrusion: string;
  triggered: boolean;
  intrusionTriggered: boolean;
  motions: MotionPart[];
}

interface MemoryMaterials {
  noon: ShaderMaterial;
  contact: ShaderMaterial;
  soil: ShaderMaterial;
  scenery: ShaderMaterial;
  corridor: ShaderMaterial;
  water: ShaderMaterial;
  portal: ShaderMaterial;
  glass: ShaderMaterial;
}

export interface MemoryRoadState {
  intensity: number;
  caption: string | null;
  intrusion: string | null;
  sound: MemorySound | null;
}

export interface MemorySound {
  site: number;
  voice: "lamp" | "water" | "bell" | "stone";
  dx: number;
  dz: number;
}

function voiceAt(kind: EncounterKind): MemorySound["voice"] {
  switch (kind) {
    case "backrooms": case "houses": return "lamp";
    case "sky-garden": case "pool": case "giant-umbrella": return "water";
    case "playground": case "bus-stop": case "portal": case "first-pair": return "bell";
    default: return "stone";
  }
}

export interface MemoryRoadOptions {
  seed: number;
  streaming: boolean;
  clearance: RoadClearance;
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
 * through, and leave them behind. Paint and light are visual only.
 */
export class MemoryRoad {
  private readonly scene: Scene;
  private readonly asphalt: ShaderMaterial;
  private readonly root: TransformNode;
  private readonly materials: MemoryMaterials;
  private readonly streaming: boolean;
  private readonly clearance: RoadClearance;
  private readonly random: () => number;
  private readonly nextKind: () => EncounterKind;
  private readonly encounters: Encounter[] = [];
  private readonly reserved: ReservedSite[] = [];
  private centerline: ReadonlyArray<Vec2> = [];
  private cumulative: number[] = [];
  private nextEventDistance: number;
  private nextOrdinal = 0;
  private fallbackSpawned = false;
  private closestIndex = 0;

  constructor(ctx: RenderContext, private readonly phys: PhysicsWorld, options: MemoryRoadOptions) {
    this.scene = ctx.scene;
    this.asphalt = ctx.landscape.road;
    this.streaming = options.streaming;
    this.clearance = options.clearance;
    this.random = mulberry32(options.seed >>> 0);
    this.nextKind = shuffled(ENCOUNTER_KINDS, mulberry32(options.seed ^ 0x36148b));
    this.nextEventDistance = 185 + this.random() * 55;
    this.root = new TransformNode("memoryRoad.root", ctx.scene);
    this.materials = createMaterials(ctx);
  }

  setCenterline(points: ReadonlyArray<Vec2>): void {
    if (points.length < 2) return;
    if (this.centerline === points && this.cumulative.length === points.length) return;
    if (points !== this.centerline || this.cumulative.length > points.length) this.cumulative = [0];
    this.centerline = points;
    this.clearance.setCenterline(points);
    for (let i = this.cumulative.length; i < points.length; i++) {
      this.cumulative[i] = this.cumulative[i-1] + Math.hypot(points[i].x - points[i-1].x, points[i].z - points[i-1].z);
    }
    const total = this.cumulative[this.cumulative.length - 1] ?? 0;
    const endMargin = this.clearance.closed ? 95 : 70;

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

  update(carPosition: { x: number; z: number }, elapsedSeconds: number, allowTextEvents = true): MemoryRoadState {
    const progress = this.progressAt(carPosition);
    // A long chunk may reserve several sites. Build each on approach, far
    // outside visibility, independently of the road mesh that reserved it.
    while (this.reserved.length && this.reserved[0].distanceAlong <= progress + 760) {
      this.buildSite(this.reserved.shift()!);
    }
    let intensity = 0;
    let caption: string | null = null;
    let intrusion: string | null = null;
    let sound: MemorySound | null = null;
    let nearest = 104;

    for (let i = this.encounters.length - 1; i >= 0; i--) {
      const encounter = this.encounters[i];
      const dx = carPosition.x - encounter.position.x;
      const dz = carPosition.z - encounter.position.z;
      const distance = Math.hypot(dx, dz);
      const reach = encounter.kind === "portal" ? 145 : 118;
      const proximity = clamp01(1 - distance / reach);
      const weight = encounter.kind === "portal" ? 1 : 0.78;
      intensity = Math.max(intensity, proximity * proximity * weight);
      if (distance < 139) {
        const dx = encounter.soundOrigin.x - carPosition.x;
        const dz = encounter.soundOrigin.z - carPosition.z;
        const range = Math.hypot(dx, dz);
        if (range < nearest) {
          nearest = range;
          sound = { site: encounter.ordinal, voice: voiceAt(encounter.kind), dx, dz };
        }
      }

      if (allowTextEvents && !encounter.triggered && distance < 62) {
        encounter.triggered = true;
        caption ??= encounter.message;
      }
      if (allowTextEvents && !encounter.intrusionTriggered && distance < 27) {
        encounter.intrusionTriggered = true;
        intrusion ??= encounter.intrusion;
      }

      // Hide whole encounter hierarchies behind the far fog before testing
      // every prop individually. Triggers and progress continue to update.
      const visible = distance < this.scene.fogEnd + 70;
      if (encounter.root.isEnabled() !== visible) encounter.root.setEnabled(visible);
      if (visible) {
        animateEncounter(encounter, elapsedSeconds);
        if (distance < 100) encounter.bodies.update();
      }

      if (this.streaming && encounter.distanceAlong < progress - 470) {
        encounter.bodies.dispose();
        encounter.root.dispose(false, false);
        this.encounters.splice(i, 1);
      }
    }

    return { intensity: clamp01(intensity), caption, intrusion, sound };
  }

  /** Keep roadside vegetation clear of both the landmark and its vignette
   * across the road, including roots and the footprint of wide canopies. */
  blocksScenery(x: number, z: number, padding: number): boolean {
    const overlaps = ({position, vignette}: Pick<Encounter,"position"|"vignette">) =>
        (x - position.x) ** 2 + (z - position.z) ** 2 < (42 + padding) ** 2 ||
        (x - vignette.x) ** 2 + (z - vignette.z) ** 2 < (10 + padding) ** 2;
    return this.reserved.some(overlaps) || this.encounters.some(overlaps);
  }

  reset(): void {
    for (const encounter of this.encounters) {
      encounter.triggered = false;
      encounter.intrusionTriggered = false;
    }
    this.closestIndex = 0;
  }

  dispose(): void {
    for (const encounter of this.encounters) encounter.bodies.dispose();
    this.root.dispose(false, false);
    for (const material of Object.values(this.materials)) material.dispose();
    this.encounters.length = this.reserved.length = 0;
  }

  private addEncounter(distanceAlong: number): void {
    const sample = samplePath(this.centerline, this.cumulative, distanceAlong);
    if (!sample) return;

    const ordinal = this.nextOrdinal++;
    const kind = this.nextKind();
    const side: -1 | 1 = this.random() < 0.5 ? -1 : 1;
    const v = vignettePosition(ordinal, side);
    const c = Math.cos(sample.yaw), s = Math.sin(sample.yaw);
    const vignette = new Vector3(sample.x + v.x*c + v.z*s,0,sample.z - v.x*s + v.z*c);
    const site = { distanceAlong, ordinal, kind, side, position: sample, vignette } satisfies ReservedSite;
    if (this.streaming) this.reserved.push(site);
    else this.buildSite(site);
  }

  private buildSite({distanceAlong, ordinal, kind, side, position: sample, vignette}: ReservedSite) {
    const root = new TransformNode(`memory.${kind}.${ordinal}`, this.scene);
    root.position.set(sample.x, 0, sample.z);
    root.rotation.y = sample.yaw;
    root.parent = this.root;

    const visual = new TransformNode(`memory.${kind}.${ordinal}.visual`, this.scene);
    visual.parent = root;
    groundLandmark(root, this.materials.contact, kind, side, ordinal);
    if (kind === "stonehenge" || kind === "pyramid" || kind === "moai" || kind === "sun-idol") {
      ruinGround(this.scene, root, this.materials.scenery, this.materials.soil, kind, side);
    }
    const motions = buildEncounter(this.scene, visual, this.materials, kind, side, ordinal);
    motions.push(...buildDreamcoreVignette(this.scene, visual, this.materials, side, ordinal));
    motions.push(...buildSceneryErrors(this.scene, visual, this.materials, side, ordinal));
    const mark = samplePath(this.centerline, this.cumulative, Math.max(0, distanceAlong - 27));
    if (mark) {
      const anomaly = buildRoadAnomaly(this.scene, root, this.asphalt, this.materials.scenery, ordinal);
      root.computeWorldMatrix(true);
      anomaly.setAbsolutePosition(new Vector3(mark.x, 0, mark.z));
      anomaly.rotation.y = mark.yaw - sample.yaw;
    }

    const moving = settleSite(root, motions);
    const bodies = new SceneryBodies(this.phys);
    for (const mesh of root.getChildMeshes()) {
      if (!(mesh instanceof Mesh) || !mesh.isVisible || mesh.name.startsWith("memory.roadError.")) continue;
      const material = mesh.material;
      if (material !== this.materials.scenery && material !== this.materials.corridor && material !== this.materials.glass) continue;
      if (!solidMesh(mesh, bodies, this.clearance, moving(mesh))) {
        bodies.dispose();
        root.dispose(false, false);
        return;
      }
    }

    this.encounters.push({
      ordinal,
      kind,
      root,
      bodies,
      position: { x: sample.x, z: sample.z },
      soundOrigin: Vector3.TransformCoordinates(
        new Vector3(kind === "portal" ? 0 : side * 19, 0, 0), root.computeWorldMatrix(true),
      ),
      vignette,
      distanceAlong,
      message: ENCOUNTER_MESSAGES[kind],
      intrusion: ENCOUNTER_INTRUSIONS[kind],
      triggered: false,
      intrusionTriggered: false,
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

function groundLandmark(
  parent: TransformNode,
  material: ShaderMaterial,
  kind: EncounterKind,
  side: number,
  ordinal: number,
): void {
  const shadow = new Footprints();
  switch (kind) {
    case "backrooms":
      shadow.spot(side * 15.5, -0.5, 10, 19, 0.75);
      shadow.spot(side * 15.5, 0, 9.4, 18, 0.71, 3.47);
      break;
    case "giants":
      shadow.spot(side * 28, -4.6, 9, 5.8, 0.64);
      shadow.spot(side * 28, -3, 8.2, 3.81, 0.71, 6.62);
      for (const x of [-3.4, 2.6])
        for (const d of [-1, 1]) {
          shadow.spot(side * 28 + x, -3 + 1.22 * d - side * x * 0.16, 1.5, 1.42);
        }
      for (let i = 0; i < 3; i++) shadow.spot(-side * (22 + i * 5), -14 + i * 12, 3, 4.4, i === 2 ? 0.51 : 1);
      for (let i = 0; i < 3; i++) shadow.spot(-side * (22 + i * 5), -13 + i * 12, 2.95, 4.3, 0.61, 7.36);
      break;
    case "stonehenge":
      shadow.spot(side * 24, -1, 11.6, 11.8);
      for (let i = 0; i < 9; i++) {
        const a = (i * 2 * Math.PI) / 9 - side * 0.08;
        shadow.spot(side * 24 + 7.2 * Math.cos(a), 7.2 * Math.sin(a), 2.49, 3.61, 0.79, 3.47);
      }
      break;
    case "pyramid":
      shadow.spot(side * 28, -1, 14, 14);
      break;
    case "sky-garden":
      shadow.spot(side * 25, -2, 12, 9, 0.38);
      shadow.spot(side * 25, 0, 12.5, 10.8, 0.52, 7.36);
      break;
    case "giant-umbrella":
      shadow.spot(side * 24, 0, 11, 10, 0.61, 14);
      shadow.spot(side * 23, 0.1, 2.43, 1.11);
      for (let i = -1; i <= 1; i++) shadow.spot(side * 24 + 4.16 * i, 3.1 + 1.41 * Math.abs(i), 1.56, 2.52, 0.87);
      break;
    case "moai":
      for (let i = 0; i < 4; i++) {
        shadow.spot(side * 23, -14 + i * 9, 5.24, 4.57);
        shadow.spot(side * 23, -14 + i * 9, 3.65, 6.23, 0.61, 6.7);
      }
      break;
    case "wounded-giant":
    case "sun-idol":
    case "first-pair":
      shadow.spot(side * 25, -1, 6, 9);
      shadow.spot(side * 25, -0.5, 5.51, 8.4, 0.53, 8.17);
      break;
    case "portal":
      for (const s of [-1, 1]) shadow.spot(s * 4.75, 0, 1.2, 1.32);
      break;
    case "pool":
      shadow.spot(side * 17, -0.67, 9.8, 13.3);
      break;
    case "playground":
      shadow.spot(side * 15, -0.57, 5.4, 2.8, 0.51);
      for (const u of [-3.24, 3.24])
        for (const z of [-1.59, 1.59]) {
          shadow.spot(side * 15 + 0.82 * u + side * 0.573 * z, 0.82 * z - side * 0.573 * u, 0.75, 0.73);
        }
      shadow.spot(side * 17.85, 4.09, 3.9, 1.81, 0.62);
      break;
    case "houses":
      for (let i = 0; i < 4; i++) shadow.spot(side * (18 + 0.7 * i), -18 + i * 12, 6, 5);
      break;
    case "bus-stop":
      shadow.spot(side * 11.5, -0.44, 4.1, 7.82);
      shadow.spot(side * 11.5, 0, 3.01, 6.41, 0.64, 3.87);
      break;
  }
  const props = vignettePosition(ordinal, side);
  shadow.spot(props.x, props.z, 6.51, 6.24, 0.42, 3.94);
  shadow.spot(props.x, props.z, 6.64, 6.24, 0.8);
  shadow.attach(parent, material);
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
      return pool(parent, materials.scenery, materials.water, side, ordinal);
    case "playground":
      return playground(parent, materials.scenery, side, ordinal);
    case "houses":
      return buildHouses(scene, parent, materials, side, ordinal);
    case "bus-stop":
      return busStop(parent, materials.scenery, materials.glass, side, ordinal);
  }
}

function vignettePosition(ordinal: number, side: number) {
  return new Vector3(-side * (22 + (ordinal % 2) * 3), ordinal % 5 === 4 ? 1.2 : 0, ordinal % 2 === 0 ? 39 : -41);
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
  vignette.position.copyFrom(vignettePosition(ordinal, side));
  vignette.scaling.setAll(0.88);
  vignette.parent = parent;
  const motions = furnish(vignette, materials.scenery, side, ordinal);
  if (baseY) {
    motions.push({ node: vignette, baseY, amplitude: 0.34, speed: 0.113, phase: ordinal * 0.91 });
  }
  return motions;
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
      const baseY = 0.77 + i * 1.42;
      echo.position.set(-side * (13 + i * 4.2), baseY, -31 + i * 22);
      echo.rotation.y = -side * (0.16 + i * 0.2);
      echo.rotation.z = (i - 1) * 0.12;
      echo.scaling.setAll(0.72 + i * 0.18);
      echo.parent = parent;
      if (i === 1) noonDoor(echo, materials.scenery, materials.noon);
      else doorway(echo, materials.scenery, 3.15, 5.6);
      motions.push({ node: echo, baseY, amplitude: 0.18 + i * 0.06, speed: 0.14, phase: ordinal + i });
    }
  } else if (ordinal % 4 === 1) {
    const stair = new TransformNode(`memory.errorStair.${ordinal}`, scene);
    stair.position.set(side * 14, 0.4, -31);
    stair.rotation.y = -side * 0.12;
    stair.parent = parent;
    stairway(stair, materials.scenery, true, side);
    motions.push({ node: stair, baseY: 0.4, amplitude: 0.22, speed: 0.1, phase: ordinal });
  } else if (ordinal % 4 === 2) {
    const lights = new TransformNode(`memory.errorLights.${ordinal}`, scene);
    lights.position.set(-side * 16, 0, -8);
    lights.rotation.y = -side * 0.2;
    lights.parent = parent;
    hangingLights(lights, materials.scenery);
    motions.push({ node: lights, baseY: 0, amplitude: 0.16, speed: 0.08, phase: ordinal });
  } else {
    for (let i = 0; i < 2; i++) {
      const room = new TransformNode(`memory.errorRoom.${ordinal}.${i}`, scene);
      const baseY = 3.4 + i * 3.1;
      room.position.set((i === 0 ? side : -side) * (15 + i * 4), baseY, -19 + i * 35);
      room.rotation.set(i * 0.11, side * (0.3 + i * 0.24), (i === 0 ? -1 : 1) * 0.14);
      room.scaling.setAll(0.78 + i * 0.2);
      room.parent = parent;
      roomFragment(room, materials.scenery);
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

  buildSauropod(scene, dinosaur, materials.scenery);

  const motions: MotionPart[] = [];
  for (let i = 0; i < 3; i++) {
    const figure = new TransformNode(`memory.giants.${ordinal}.figure.${i}`, scene);
    const scale = 0.86 + i * 0.18;
    const baseY = i === 2 ? 1.8 : 0;
    figure.position.set(-side * (22 + i * 5), baseY, -13 + i * 12);
    figure.scaling.setAll(scale);
    figure.parent = parent;
    buildWatcher(scene, figure, materials.scenery, i);
    figure.rotation.y = -side * 0.67;
    if (baseY)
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

  stoneRing(scene, monument, materials.scenery);
  const altar = new Props();
  altar.turn(
    blush,
    [0, 0, 0],
    [
      [0, 1.43],
      [0.35, 1.37],
      [0.51, 1.19],
      [0.59, 0],
    ],
    "y",
    14,
  );
  altar.disc(brass, [0, 0.531, 0], 1.137, 0.079, "y", 14);
  altar.mesh(scene, monument.name + ".altar", materials.scenery).parent = monument;
  return [];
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

  pyramidCourses(scene, monument, materials.scenery, side);

  const cap = new Props();
  cap.turn(
    brass,
    [0, 0, 0],
    [
      [0, 0],
      [0, 1.61],
      [0.12, 1.65],
      [0.21, 1.53],
    ],
    "y",
    4,
  );
  cap.turn(
    blush,
    [0, 0, 0],
    [
      [0.21, 1.53],
      [2.082, 0.01],
    ],
    "y",
    4,
  );
  const tip = cap.mesh(scene, monument.name + ".capstone", materials.scenery);
  tip.parent = monument;
  tip.rotation.y = Math.PI / 4;
  return [{ node: tip, baseY: 16.54, amplitude: 0.29, speed: 0.27, phase: ordinal * 0.7 }];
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

  skyGarden(scene, garden, materials.scenery, materials.water, side);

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

  parasol(scene, umbrella, materials.scenery, side);

  return [];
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

    moai(scene, statue, materials.scenery, side, i);

    if (i === 2)
      motions.push({
        node: statue,
        baseY: 0.72,
        amplitude: 0.38,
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

  const figure = new TransformNode(giant.name + ".figure", scene);
  figure.parent = giant;
  figure.scaling.set(1.632, 1.33, 1.705);
  buildWatcher(scene, figure, materials.scenery, 1, "bound");

  const accents = new Props();
  for (const [index, height] of [8, 10.6, 12.55].entries()) {
    const z = (index - 1) * 0.72;
    const t = side * (-0.18 + index * 0.16);
    const x = Math.cos(t),
      y = Math.sin(t);
    const start = -side * 6.6;
    accents.beam(blush, [-6.25 * x, height - 6.25 * y, z], [6.25 * x, height + 6.25 * y, z], 0.2);
    for (const d of [-1, 1]) {
      const base = start + side;
      accents.triangle(
        blush,
        [start * x - side * x, height + start * y - side * y, z],
        [base * x - 0.65 * d * y, height + base * y + 0.65 * d * x, z],
        [base * x, height + base * y, z + 0.65],
      );
      accents.triangle(
        blush,
        [start * x - side * x, height + start * y - side * y, z],
        [base * x - 0.65 * d * y, height + base * y + 0.65 * d * x, z],
        [base * x, height + base * y, z - 0.65],
      );
    }
  }
  accents.mesh(scene, giant.name + ".accents", materials.scenery).parent = giant;
  return [];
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

  sunDisc(scene, idol, side, materials.scenery);

  return [];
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
  const orchard = broadleaf(scene, materials.scenery, "orchard");
  orchard.name = tree.name + ".crown";
  orchard.scaling.set(2.27, 2.86, 2.469);
  orchard.parent = tree;
  const apples = new Props();
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12,
      x = 5.17 * Math.sin(a),
      z = 5.53 * Math.cos(a),
      y = 10.389 + 1.09 * Math.sin(29 * j);
    apples.soft(blush, x, y, z, 0.78, 0.734, 0.76, 0.79, 10, 6);
    apples.beam(oak, [x, y + 0.28, z], [x - 0.06, y + 0.717, z], 0.058);
    apples.triangle(
      [0.23, 0.47, 0.139],
      [x, y + 0.49, z],
      [x + 0.269, y + 0.64, z - 0.12],
      [x + 0.489, y + 0.562, z + 0.041],
    );
  }
  apples.mesh(scene, tree.name + ".fruit", materials.scenery).parent = tree;
  for (let i = 0; i < 2; i++) {
    const figure = new TransformNode(`memory.firstPair.${ordinal}.figure.${i}`, scene);
    figure.position.set(-side * 2.0, 0, i === 0 ? -4.8 : 4.8);
    figure.rotation.y = side * (i === 0 ? -0.08 : 0.08);
    figure.parent = garden;
    figure.scaling.set(0.78, 0.801, 0.82);
    figure.rotation.y += side * 1.28;
    buildWatcher(scene, figure, materials.scenery, i, i === 0 ? "alabaster" : "violet");
  }

  return [];
}

function buildBackrooms(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  side: -1 | 1,
  ordinal: number,
): MotionPart[] {
  buildCorridor(scene, parent, materials.corridor, side, ordinal);
  return [];
}

function buildPortal(
  scene: Scene,
  parent: TransformNode,
  materials: MemoryMaterials,
  ordinal: number,
): MotionPart[] {
  doorway(parent, materials.scenery, 17, 10.6, false, materials.portal);
  const echo = new TransformNode(`memory.portal.${ordinal}.echo`, scene);
  echo.position.z = 18;
  echo.scaling.set(1,.84,1);
  echo.parent = parent;
  doorway(echo, materials.scenery, 16.6, 10.6);
  return [{ node: echo, baseY: 0.48, amplitude: 0.25, speed: 0.42, phase: ordinal }];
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
    const home = cottage(scene, materials.scenery, "dream");
    home.name = house.name + ".siding";
    home.parent = house;
    home.scaling.set(1.09, 1.21, 1.219);
    home.rotation.y = (side * Math.PI) / 2;
    if (i === 3) {
      motions.push({ node: house, baseY, amplitude: 0.7, speed: 0.3, phase: ordinal * 1.4 });
    }
  }
  return motions;
}

function buildRoadAnomaly(
  scene: Scene,
  parent: TransformNode,
  roadMaterial: ShaderMaterial,
  markMaterial: ShaderMaterial,
  ordinal: number,
): TransformNode {
  const root = new TransformNode(`memory.roadError.${ordinal}`, scene);
  root.parent = parent;

  // Native ground UVs [0,1] lie in the gap before the first painted dash.
  // World-space aggregate matches the road, even while the markings shift.
  const cover = MeshBuilder.CreateGround(`memory.roadError.${ordinal}.cover`, { width: 1.4, height: 15.5 }, scene);
  cover.parent = root;
  cover.position.y = 0.074;
  cover.material = roadMaterial;
  cover.isPickable = false;

  const paint = new Props();
  const line = (x: number, z: number, w: number, h: number, yaw = 0) => {
    const u = Math.sin(yaw) * h * 0.5,
      v = Math.cos(yaw) * h * 0.5;
    const dx = Math.cos(yaw) * w * 0.5,
      dz = Math.sin(yaw) * w * 0.5;
    paint.quad(
      [0.88, 0.836, 0.719],
      [x - u - dx, 0.091, z - v + dz],
      [x + u - dx, 0.091, z + v + dz],
      [x + u + dx, 0.091, z + v - dz],
      [x - u + dx, 0.091, z - v - dz],
    );
  };
  switch (ordinal % 4) {
    case 0:
      for (let i = -4; i <= 4; i++) line(0, i * 1.15, 7.2, 0.42);
      break;
    case 1:
      for (let i = -2; i <= 2; i++) line(i * 0.75, i * 2.8, 0.22, 2.6, i * 0.08);
      break;
    case 2:
      for (const d of [-1, 1]) line(d * 1.5, 0, 0.28, 5, d * 0.62);
      break;
    case 3:
      for (let i = -2; i <= 2; i++) for (const d of [-1, 1]) line(d * 1.15, i * 3, 0.18, 2.2);
      break;
  }
  paint.mesh(scene, root.name + ".paint", markMaterial).parent = root;
  return root;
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

}

function createMaterials({ scene, daylight }: RenderContext): MemoryMaterials {
  const portal = panes(scene, daylight, true);
  const glass = panes(scene, daylight);
  return {
    portal,
    noon: otherSide(scene, daylight),
    corridor: corridorMaterial(scene, daylight),
    water: waterSurface(scene, daylight),
    scenery: exterior(scene, daylight, "memory.mat.scenery", true),
    soil: soilSurface(scene, daylight),
    contact: contactMaterial(scene, daylight),
    glass,
  };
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
