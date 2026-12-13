import { TransformNode } from "../babylon";
import { exterior } from "../render/exterior";
import { panes } from "../render/panes";
import type { RenderContext } from "../render/scene";
import { doorway, fragment, stairway } from "./fragments";
import { noonDoor, otherSide } from "./noonDoor";
import { Props, brass, ivory, iron, steel, tau, warm } from "./props";
import type { Vertex } from "./sceneryMesh";

interface AnimatedLandmark {
  node: TransformNode;
  baseY: number;
  phase: number;
  amplitude: number;
  speed: number;
}

export interface Dreamscape {
  root: TransformNode;
  update(elapsedSeconds: number, focus: { x: number; z: number }, menu: boolean): void;
  dispose(): void;
}

/**
 * Impossible horizon landmarks shared by every game mode. They are visual
 * only and stay high above the road: no colliders, gameplay changes, or
 * texture assets. Following the player makes them suitable for endless mode.
 */
export function buildDreamscape({ scene, daylight }: RenderContext): Dreamscape {
  const root = new TransformNode("dreamscape.root", scene);
  const surface = exterior(scene, daylight, "dream.skyline", true);
  const glass = panes(scene, daylight, true);
  const noon = otherSide(scene, daylight);
  const random = mulberry32(0xd00dcafe);
  const animated: AnimatedLandmark[] = [];

  // Always visible above the valley in the car selection view. Its open
  // leaf faces the viewer. The identical entrance reappears by the road.
  const threshold = new TransformNode("dream.noon", scene);
  threshold.parent = root;
  threshold.position.set(65, 10.5, 128);
  threshold.scaling.setAll(2.16);
  threshold.rotation.y = .233;
  noonDoor(threshold, surface, noon);
  animated.push({ node: threshold, baseY: 10.5, phase: .3, amplitude: .82, speed: .084 });

  // Doorways suspended above empty fields are the primary dreamcore motif.
  for (let i = 0; i < 8; i++) {
    const gate = new TransformNode(`dream.gate.${i}`, scene);
    doorway(gate, surface, 3.88, 7.8, false, glass);
    const angle = (i / 8) * Math.PI * 2 + random() * 0.45;
    const distance = 86 + random() * 165;
    const baseY = 14 + random() * 31;
    gate.position.set(Math.cos(angle) * distance, baseY, Math.sin(angle) * distance);
    gate.rotation.y = Math.atan2(-gate.position.x, -gate.position.z);
    gate.scaling.setAll(0.75 + random() * 0.75);
    gate.parent = root;
    animated.push({
      node: gate,
      baseY,
      phase: random() * Math.PI * 2,
      amplitude: 0.7 + random() * 1.8,
      speed: 0.12 + random() * 0.12,
    });
  }

  // Stairways that end in open air. Two are enough to read without turning
  // the sparse landscape into a theme park.
  for (let i = 0; i < 2; i++) {
    const group = new TransformNode(`dream.stairway.${i}`, scene);
    const angle = i * Math.PI + 0.72;
    const distance = 135 + i * 58;
    const baseY = 16 + i * 9;
    group.position.set(Math.cos(angle) * distance, baseY, Math.sin(angle) * distance);
    group.rotation.y = -angle + 0.4;
    group.parent = root;
    stairway(group, surface, false);
    animated.push({
      node: group,
      baseY,
      phase: i * 2.1,
      amplitude: 0.6,
      speed: 0.08,
    });
  }

  // Misprinted scenery fragments: room corners with detached walls,
  // staircases whose middle steps slipped sideways, and ceiling lights
  // hanging in open air. They follow the same deterministic horizon ring as
  // the gates, so their wrongness is stable rather than flickering randomly.
  for (let i = 0; i < 6; i++) {
    const cluster = new TransformNode(`dream.misprint.${i}`, scene);
    fragment(cluster, surface, i % 3, 1);
    const angle = (i / 6) * Math.PI * 2 + 0.28 + random() * 0.34;
    const distance = 78 + random() * 118;
    const baseY = 3 + random() * 17;
    cluster.position.set(Math.cos(angle) * distance, baseY, Math.sin(angle) * distance);
    cluster.rotation.y = -angle + (random() - 0.5) * 0.8;
    cluster.scaling.setAll(0.78 + random() * 0.62);
    cluster.parent = root;
    animated.push({
      node: cluster,
      baseY,
      phase: random() * Math.PI * 2,
      amplitude: 0.25 + random() * 0.65,
      speed: 0.06 + random() * 0.08,
    });
  }

  // A sculpted porcelain eye with a radial enamel iris and metal eyelids.
  const g = new Props();
  const edge = (i: number, d: number): Vertex => {
    const t = (i * Math.PI) / 30;
    return [8.32 * Math.cos(t), d * 3.42 * Math.sin(t), 0.112];
  };
  for (const d of [-1, 1]) {
    const path = Array.from({ length: 31 }, (_, i) => edge(i, d));
    g.pipe(brass, path, 0.192, 8);
    for (let i = 0; i < 30; i++) g.triangle(ivory, edge(i, d), edge(i + 1, d), [0, 0, 1.22], 0.68, 1.06);
  }
  g.disc(iron, [0, 0, 1.312], 2.761, 0.293, "z", 32);
  g.disc(steel, [0, 0, 1.52], 2.54, 0.21, "z", 32);
  g.disc(iron, [0, 0, 1.712], 1.07, 0.272, "z", 24);
  for (let i = 0; i < 52; i++) {
    const a = (tau * i) / 52;
    const ray = (r: number): Vertex => [r * Math.cos(a), r * Math.sin(a), 1.676];
    g.beam(i % 3 ? brass : ivory, ray(1.091), ray(2.382 - 0.283 * Math.cos(i * 4.16)), 0.088);
  }
  g.disc(warm, [-0.782, 0.634, 1.892], 0.328, 0.143, "z");
  const eye = g.mesh(scene, "dream.eye", surface);
  eye.position.set(-128, 58, 168);
  eye.rotation.y = Math.atan2(128, -168);
  eye.parent = root;
  animated.push({ node: eye, baseY: 58, phase: 1.7, amplitude: 3.2, speed: 0.1 });

  return {
    root,
    update(elapsedSeconds, focus, menu): void {
      if (threshold.isEnabled(false) !== menu) threshold.setEnabled(menu);
      root.position.x = focus.x;
      root.position.z = focus.z;
      for (const item of animated) {
        item.node.position.y = item.baseY + Math.sin(elapsedSeconds * item.speed + item.phase) * item.amplitude;
      }
    },
    dispose(): void {
      root.dispose(false, false);
      surface.dispose();
      glass.dispose();
      noon.dispose();
    },
  };
}

function mulberry32(a: number): () => number {
  let s = a >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
