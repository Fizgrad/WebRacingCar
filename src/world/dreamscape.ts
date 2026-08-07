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

  // Misprinted scenery fragments: room corners with detached walls,
  // staircases whose middle steps slipped sideways, and ceiling lights
  // hanging in open air. They follow the same deterministic horizon ring as
  // the gates, so their wrongness is stable rather than flickering randomly.
  for (let i = 0; i < 6; i++) {
    const fragment = makeMisprintCluster(scene, frame, portal, stair, eyePupil, i);
    const angle = (i / 6) * Math.PI * 2 + 0.28 + random() * 0.34;
    const distance = 78 + random() * 118;
    const baseY = 3 + random() * 17;
    fragment.position.set(
      Math.cos(angle) * distance,
      baseY,
      Math.sin(angle) * distance,
    );
    fragment.rotation.y = -angle + (random() - 0.5) * 0.8;
    fragment.scaling.setAll(0.78 + random() * 0.62);
    fragment.parent = root;
    animated.push({
      node: fragment,
      baseY,
      phase: random() * Math.PI * 2,
      amplitude: 0.25 + random() * 0.65,
      speed: 0.06 + random() * 0.08,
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

function makeMisprintCluster(
  scene: Scene,
  frameMaterial: StandardMaterial,
  lightMaterial: StandardMaterial,
  fillMaterial: StandardMaterial,
  darkMaterial: StandardMaterial,
  index: number,
): TransformNode {
  const root = new TransformNode(`dream.misprint.${index}`, scene);

  if (index % 3 === 0) {
    addDreamBox(scene, root, `dream.misprint.room.floor.${index}`, 9, 0.3, 7, 0, 0, 0, fillMaterial);
    addDreamBox(scene, root, `dream.misprint.room.back.${index}`, 9, 5.3, 0.28, 0, 2.8, 3.35, frameMaterial);
    const side = addDreamBox(scene, root, `dream.misprint.room.side.${index}`, 0.28, 5.3, 7, -4.35, 3.7, 0, frameMaterial);
    side.rotation.z = 0.13;
    addDreamBox(scene, root, `dream.misprint.room.window.${index}`, 2.4, 2.0, 0.05, 1.8, 3.0, 3.18, lightMaterial);
    const duplicate = addDreamBox(scene, root, `dream.misprint.room.duplicate.${index}`, 4.8, 0.32, 3.4, 4.7, 6.3, -1.2, fillMaterial);
    duplicate.rotation.z = -0.22;
    duplicate.rotation.y = 0.31;
  } else if (index % 3 === 1) {
    for (let stepIndex = 0; stepIndex < 10; stepIndex++) {
      const slipped = stepIndex >= 4 && stepIndex <= 6;
      const step = addDreamBox(
        scene,
        root,
        `dream.misprint.stair.${index}.${stepIndex}`,
        4.7,
        0.38,
        1.35,
        slipped ? 2.8 : stepIndex > 6 ? -1.1 : 0,
        stepIndex * 0.58,
        stepIndex * 1.22,
        stepIndex === 5 ? lightMaterial : fillMaterial,
      );
      step.rotation.y = stepIndex === 6 ? 0.72 : 0;
      step.rotation.z = stepIndex === 4 ? 0.14 : 0;
    }
    addDreamBox(scene, root, `dream.misprint.stair.top.${index}`, 0.38, 6.2, 0.42, -2.1, 8.7, 11.3, frameMaterial);
    addDreamBox(scene, root, `dream.misprint.stair.top2.${index}`, 0.38, 6.2, 0.42, 2.1, 8.7, 11.3, frameMaterial);
    addDreamBox(scene, root, `dream.misprint.stair.header.${index}`, 4.6, 0.38, 0.42, 0, 11.6, 11.3, frameMaterial);
  } else {
    addDreamBox(scene, root, `dream.misprint.lamp.beam.${index}`, 14.5, 0.35, 0.42, 0, 9.2, 0, darkMaterial);
    for (let lampIndex = -1; lampIndex <= 1; lampIndex++) {
      const poleHeight = 4.2 + (lampIndex + 1) * 1.35;
      const pole = addDreamBox(
        scene,
        root,
        `dream.misprint.lamp.pole.${index}.${lampIndex}`,
        0.26,
        poleHeight,
        0.26,
        lampIndex * 4.6,
        9.0 - poleHeight / 2,
        lampIndex * 0.8,
        darkMaterial,
      );
      pole.rotation.z = lampIndex * 0.08;
      const light = addDreamBox(
        scene,
        root,
        `dream.misprint.lamp.light.${index}.${lampIndex}`,
        2.8,
        0.18,
        0.72,
        lampIndex * 4.6,
        6.8 - poleHeight,
        lampIndex * 0.8,
        lightMaterial,
      );
      light.rotation.y = lampIndex * 0.25;
    }
    for (let echoIndex = 0; echoIndex < 4; echoIndex++) {
      const echo = addDreamBox(
        scene,
        root,
        `dream.misprint.lamp.echo.${index}.${echoIndex}`,
        1.1,
        1.1,
        0.18,
        -5.4 + echoIndex * 3.6,
        1.2 + echoIndex * 0.7,
        3.6 + echoIndex * 1.5,
        echoIndex % 2 === 0 ? fillMaterial : frameMaterial,
      );
      echo.rotation.z = echoIndex * 0.17;
    }
  }

  return root;
}

function addDreamBox(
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
  mesh.parent = parent;
  return mesh;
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
