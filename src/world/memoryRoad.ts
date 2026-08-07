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

type EncounterKind = "portal" | "pool" | "playground" | "houses" | "bus-stop";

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
  triggered: boolean;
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
  glass: StandardMaterial;
  roadMark: StandardMaterial;
}

export interface MemoryRoadState {
  intensity: number;
  caption: string | null;
}

export interface MemoryRoadOptions {
  seed: number;
  streaming: boolean;
  closed?: boolean;
}

const ENCOUNTER_KINDS: ReadonlyArray<EncounterKind> = [
  "portal",
  "pool",
  "playground",
  "houses",
  "bus-stop",
];

const ENCOUNTER_MESSAGES: Readonly<Record<EncounterKind, string>> = {
  portal: "前方没有出口 / THERE IS NO EXIT AHEAD",
  pool: "泳池记得那个夏天 / THE POOL REMEMBERS THAT SUMMER",
  playground: "他们已经回家了 / EVERYONE WENT HOME",
  houses: "第四栋房子不是你的 / THE FOURTH HOUSE ISN'T YOURS",
  "bus-stop": "末班车昨天离开 / THE LAST BUS LEFT YESTERDAY",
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
      this.nextEventDistance += 390 + this.random() * 285;
    }

    // Player-drawn roads can be much shorter than the preset/endless roads.
    // Give any usable fixed road one encounter without crowding its spawn.
    if (!this.streaming && !this.fallbackSpawned && this.encounters.length === 0 && total > 105) {
      this.fallbackSpawned = true;
      this.addEncounter(Math.min(total - 32, Math.max(68, total * 0.62)));
    }
  }

  update(carPosition: { x: number; z: number }, elapsedSeconds: number): MemoryRoadState {
    const progress = this.progressAt(carPosition);
    let intensity = 0;
    let caption: string | null = null;

    for (let i = this.encounters.length - 1; i >= 0; i--) {
      const encounter = this.encounters[i];
      const dx = carPosition.x - encounter.position.x;
      const dz = carPosition.z - encounter.position.z;
      const distance = Math.hypot(dx, dz);
      const reach = encounter.kind === "portal" ? 145 : 118;
      const proximity = clamp01(1 - distance / reach);
      const weight = encounter.kind === "portal" ? 1 : 0.78;
      intensity = Math.max(intensity, proximity * proximity * weight);

      if (!encounter.triggered && distance < 62) {
        encounter.triggered = true;
        caption ??= encounter.message;
      }

      animateEncounter(encounter, elapsedSeconds);

      if (
        this.streaming &&
        encounter.triggered &&
        encounter.distanceAlong < progress - 470
      ) {
        encounter.root.dispose(false, false);
        this.encounters.splice(i, 1);
      }
    }

    this.materials.portal.alpha = 0.09 + intensity * 0.17;
    this.materials.glass.alpha = 0.16 + intensity * 0.08;
    return { intensity: clamp01(intensity), caption };
  }

  reset(): void {
    for (const encounter of this.encounters) encounter.triggered = false;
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
      triggered: false,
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
