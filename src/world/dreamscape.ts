import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
} from "../babylon";
import { palette } from "../render/palette";

interface AnimatedLandmark {
  node: TransformNode;
  baseY: number;
  phase: number;
  amplitude: number;
  speed: number;
}

export interface Dreamscape {
  root: TransformNode;
  update(elapsedSeconds: number, focus: { x: number; z: number }): void;
  dispose(): void;
}

/**
 * Impossible horizon landmarks shared by every game mode. They are visual
 * only and stay high above the road: no colliders, gameplay changes, or
 * texture assets. Following the player makes them suitable for endless mode.
 */
export function buildDreamscape(scene: Scene): Dreamscape {
  const root = new TransformNode("dreamscape.root", scene);
  const frame = flatMat("dream.frame", scene, palette.cream, 0.42);
  const portal = flatMat("dream.portal", scene, palette.pink, 1);
  const stair = flatMat("dream.stair", scene, palette.lavender, 0.34);
  const eyeWhite = flatMat("dream.eye.white", scene, palette.cloud, 0.55);
  const eyeIris = flatMat("dream.eye.iris", scene, palette.cyan, 0.8);
  const eyePupil = flatMat("dream.eye.pupil", scene, palette.mauve, 0.8);
  portal.alpha = 0.12;
  portal.backFaceCulling = false;
  const materials = [frame, portal, stair, eyeWhite, eyeIris, eyePupil];

  const random = mulberry32(0xd00dcafe);
  const animated: AnimatedLandmark[] = [];

  // Doorways suspended above empty fields are the primary dreamcore motif.
  for (let i = 0; i < 8; i++) {
    const gate = makeGate(scene, frame, portal, i);
    const angle = (i / 8) * Math.PI * 2 + random() * 0.45;
    const distance = 86 + random() * 165;
    const baseY = 14 + random() * 31;
    gate.position.set(
      Math.cos(angle) * distance,
      baseY,
      Math.sin(angle) * distance,
    );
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
    for (let stepIndex = 0; stepIndex < 11; stepIndex++) {
      const step = MeshBuilder.CreateBox(
        `dream.step.${i}.${stepIndex}`,
        { width: 5.2, height: 0.42, depth: 1.55 },
        scene,
      );
      step.position.set(0, stepIndex * 0.64, stepIndex * 1.45);
      step.material = stair;
      step.isPickable = false;
      step.parent = group;
    }
    animated.push({
      node: group,
      baseY,
      phase: i * 2.1,
      amplitude: 0.6,
      speed: 0.08,
    });
  }

  // One distant watching shape: geometric enough to stay playful, but just
  // recognizable enough to make the landscape feel aware of the player.
  const eye = makeEye(scene, eyeWhite, eyeIris, eyePupil);
  eye.position.set(-128, 58, 168);
  eye.rotation.y = Math.atan2(128, -168);
  eye.parent = root;
  animated.push({ node: eye, baseY: 58, phase: 1.7, amplitude: 3.2, speed: 0.1 });

  return {
    root,
    update(elapsedSeconds, focus): void {
      root.position.x = focus.x;
      root.position.z = focus.z;
      for (const item of animated) {
        item.node.position.y =
          item.baseY + Math.sin(elapsedSeconds * item.speed + item.phase) * item.amplitude;
      }
    },
    dispose(): void {
      root.dispose(false, false);
      for (const material of materials) material.dispose();
    },
  };
}

function makeGate(
  scene: Scene,
  frameMaterial: StandardMaterial,
  portalMaterial: StandardMaterial,
  index: number,
): TransformNode {
  const gate = new TransformNode(`dream.gate.${index}`, scene);
  const add = (
    name: string,
    size: { width: number; height: number; depth: number },
    position: { x: number; y: number; z: number },
    material: StandardMaterial,
  ): Mesh => {
    const mesh = MeshBuilder.CreateBox(name, size, scene);
    mesh.position.set(position.x, position.y, position.z);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.parent = gate;
    return mesh;
  };

  add(`dream.gate.left.${index}`, { width: 0.42, height: 7.8, depth: 0.52 }, { x: -2.15, y: 0, z: 0 }, frameMaterial);
  add(`dream.gate.right.${index}`, { width: 0.42, height: 7.8, depth: 0.52 }, { x: 2.15, y: 0, z: 0 }, frameMaterial);
  add(`dream.gate.top.${index}`, { width: 4.72, height: 0.42, depth: 0.52 }, { x: 0, y: 3.69, z: 0 }, frameMaterial);
  add(`dream.gate.light.${index}`, { width: 3.88, height: 7.32, depth: 0.05 }, { x: 0, y: -0.2, z: 0 }, portalMaterial);
  return gate;
}

function makeEye(
  scene: Scene,
  whiteMaterial: StandardMaterial,
  irisMaterial: StandardMaterial,
  pupilMaterial: StandardMaterial,
): TransformNode {
  const root = new TransformNode("dream.eye", scene);
  const white = MeshBuilder.CreateSphere("dream.eye.whiteMesh", { diameter: 11, segments: 8 }, scene);
  white.scaling.set(1.55, 0.58, 0.32);
  white.material = whiteMaterial;
  white.isPickable = false;
  white.parent = root;

  const iris = MeshBuilder.CreateSphere("dream.eye.irisMesh", { diameter: 3.6, segments: 8 }, scene);
  iris.scaling.z = 0.22;
  iris.position.z = -2.08;
  iris.material = irisMaterial;
  iris.isPickable = false;
  iris.parent = root;

  const pupil = MeshBuilder.CreateSphere("dream.eye.pupilMesh", { diameter: 1.45, segments: 8 }, scene);
  pupil.scaling.z = 0.18;
  pupil.position.z = -2.47;
  pupil.material = pupilMaterial;
  pupil.isPickable = false;
  pupil.parent = root;
  return root;
}

function flatMat(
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

function mulberry32(a: number): () => number {
  let s = a >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
