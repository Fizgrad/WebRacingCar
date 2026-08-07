import {
  Color3,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
} from "../babylon";
import { palette } from "./palette";
import { sampleMemoryChapter, type Rgb } from "./memoryAtmosphere";

interface Floater {
  node: TransformNode;
  baseY: number;
  phase: number;
  amplitude: number;
  speed: number;
}

export interface DreamSky {
  root: TransformNode;
  update(elapsedSeconds: number, focus: { x: number; z: number }, mood?: number): void;
  dispose(): void;
}

/**
 * A texture-free dreamcore sky made only from low-poly primitives. The root
 * follows the player on X/Z like a conventional sky dome, so the sun and the
 * impossible floating shapes remain on the horizon during an endless run.
 */
export function buildSky(scene: Scene): DreamSky {
  const root = new TransformNode("sky.root", scene);
  const cloud = unlitMat("sky.cloud", scene, palette.cloud);
  const cloudBlush = unlitMat("sky.cloudBlush", scene, palette.cloudBlush);
  const sunMat = unlitMat("sky.sun", scene, palette.sun);
  const lavender = unlitMat("sky.lavender", scene, palette.lavender);
  const pink = unlitMat("sky.pink", scene, palette.pink);
  const cream = unlitMat("sky.cream", scene, palette.cream);
  cloud.alpha = 0.88;
  cloudBlush.alpha = 0.62;
  const materials = [cloud, cloudBlush, sunMat, lavender, pink, cream];

  // An oversized, perfectly round sun is intentionally too close and too
  // large. It reads as a memory of a sunset rather than a physical light.
  const sun = MeshBuilder.CreateSphere(
    "sky.sun.disc",
    { diameter: 108, segments: 12 },
    scene,
  );
  sun.position.set(245, 142, 460);
  sun.material = sunMat;
  sun.isPickable = false;
  sun.applyFog = false;
  sun.parent = root;

  const seed = mulberry32(0x9e37);
  const floaters: Floater[] = [];

  // Two cloud bands: cream clouds overhead and a blush bank near the horizon.
  for (let i = 0; i < 44; i++) {
    const isHorizon = i >= 28;
    const cluster = makeCluster(scene, isHorizon ? cloudBlush : cloud, seed);
    const angle = seed() * Math.PI * 2;
    const distance = isHorizon ? 330 + seed() * 280 : 180 + seed() * 480;
    const baseY = isHorizon ? 48 + seed() * 34 : 88 + seed() * 105;
    cluster.position.set(
      Math.cos(angle) * distance,
      baseY,
      Math.sin(angle) * distance,
    );
    cluster.rotation.y = seed() * Math.PI * 2;
    cluster.parent = root;
    floaters.push({
      node: cluster,
      baseY,
      phase: seed() * Math.PI * 2,
      amplitude: 0.8 + seed() * 2.2,
      speed: 0.035 + seed() * 0.06,
    });
  }

  // Slow diamonds drift between the cloud layers. Their sharp silhouettes
  // make the otherwise friendly pastel landscape feel subtly impossible.
  for (let i = 0; i < 13; i++) {
    const shard = MeshBuilder.CreatePolyhedron(
      `sky.memory.${i}`,
      { type: i % 2 === 0 ? 1 : 2, size: 2.5 + seed() * 5.5 },
      scene,
    );
    const angle = seed() * Math.PI * 2;
    const distance = 105 + seed() * 260;
    const baseY = 25 + seed() * 74;
    shard.position.set(
      Math.cos(angle) * distance,
      baseY,
      Math.sin(angle) * distance,
    );
    shard.rotation.set(seed() * Math.PI, seed() * Math.PI, seed() * Math.PI);
    shard.material = i % 3 === 0 ? pink : i % 3 === 1 ? lavender : cream;
    shard.isPickable = false;
    shard.parent = root;
    floaters.push({
      node: shard,
      baseY,
      phase: seed() * Math.PI * 2,
      amplitude: 2 + seed() * 4,
      speed: 0.08 + seed() * 0.11,
    });
  }

  return {
    root,
    update(elapsedSeconds, focus, mood = 0): void {
      root.position.x = focus.x;
      root.position.z = focus.z;
      const chapter = sampleMemoryChapter(mood);
      applyMood(cloud, chapter.current.cloud, chapter.next.cloud, chapter.mix);
      applyMood(cloudBlush, chapter.current.cloudBlush, chapter.next.cloudBlush, chapter.mix);
      applyMood(sunMat, chapter.current.sun, chapter.next.sun, chapter.mix);
      applyMood(pink, chapter.current.shardA, chapter.next.shardA, chapter.mix);
      applyMood(lavender, chapter.current.shardB, chapter.next.shardB, chapter.mix);
      applyMood(cream, chapter.current.cloud, chapter.next.cloud, chapter.mix);

      const moodAngle = mood * Math.PI * 0.5;
      sun.position.x = 245 - Math.sin(moodAngle) * 72;
      sun.position.y = 142 + Math.cos(moodAngle) * 14;
      sun.scaling.setAll(1 + Math.sin(elapsedSeconds * 0.09) * 0.012);
      for (const floater of floaters) {
        floater.node.position.y =
          floater.baseY + Math.sin(elapsedSeconds * floater.speed + floater.phase) * floater.amplitude;
        floater.node.rotation.y += 0.00035;
      }
    },
    dispose(): void {
      root.dispose(false, false);
      for (const material of materials) material.dispose();
    },
  };
}

function applyMood(
  material: StandardMaterial,
  from: Rgb,
  to: Rgb,
  mix: number,
): void {
  material.diffuseColor.set(
    from[0] + (to[0] - from[0]) * mix,
    from[1] + (to[1] - from[1]) * mix,
    from[2] + (to[2] - from[2]) * mix,
  );
  material.emissiveColor.copyFrom(material.diffuseColor);
}

function makeCluster(
  scene: Scene,
  material: StandardMaterial,
  random: () => number,
): TransformNode {
  const cluster = new TransformNode("cloud", scene);
  const puffCount = 3 + Math.floor(random() * 3);
  const baseSize = 11 + random() * 15;
  for (let i = 0; i < puffCount; i++) {
    const puff = MeshBuilder.CreateSphere(
      "cloud.puff",
      { diameter: baseSize * (0.7 + random() * 0.7), segments: 5 },
      scene,
    );
    puff.position.set(
      (random() - 0.5) * baseSize * 1.45,
      (random() - 0.5) * baseSize * 0.25,
      (random() - 0.5) * baseSize * 1.45,
    );
    puff.scaling.y = 0.48;
    puff.material = material;
    puff.isPickable = false;
    puff.applyFog = false;
    puff.receiveShadows = false;
    puff.parent = cluster;
  }
  return cluster;
}

function unlitMat(name: string, scene: Scene, color: Color3): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = color;
  material.emissiveColor = color;
  material.specularColor = new Color3(0, 0, 0);
  material.disableLighting = true;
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
