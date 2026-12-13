import {
  Color3,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
} from "../babylon";
import type { RenderContext } from "./scene";
import { buildHorizon } from "./horizon";
import { buildRanges } from "./ranges";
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

export function buildSky(ctx: RenderContext): DreamSky {
  const { scene } = ctx;
  const root = new TransformNode("sky.root", scene);
  const horizon = buildHorizon(ctx);
  horizon.mesh.parent = root;
  const ranges = buildRanges(scene, ctx.daylight);
  ranges.mesh.parent = root;
  const lavender = crystal("sky.lavender", scene, palette.lavender);
  const pink = crystal("sky.pink", scene, palette.pink);
  const cream = crystal("sky.cream", scene, palette.cream);
  const materials = [horizon.material, ranges.material, lavender, pink, cream];

  const seed = mulberry32(0x9e37);
  const floaters: Floater[] = [];

  // Slow diamonds drift between the cloud layers. Their sharp silhouettes
  // make the otherwise friendly pastel landscape feel subtly impossible.
  for (let i = 0; i < 13; i++) {
    const shard = MeshBuilder.CreatePolyhedron(
      `sky.memory.${i}`,
      { type: i % 2 === 0 ? 1 : 2, size: 1.7 + seed() * 3.2 },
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
    shard.scaling.set(0.61, 1.14, 0.66);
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
      applyMood(pink, chapter.current.shardA, chapter.next.shardA, chapter.mix);
      applyMood(lavender, chapter.current.shardB, chapter.next.shardB, chapter.mix);
      applyMood(cream, chapter.current.cloud, chapter.next.cloud, chapter.mix);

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
  material.emissiveColor.copyFrom(material.diffuseColor).scaleInPlace(0.18);
}

function crystal(name: string, scene: Scene, color: Color3): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = color.clone();
  material.emissiveColor = color.scale(.18);
  material.specularColor = new Color3(.87,.72,.78);
  material.specularPower = 44;
  material.alpha = .76;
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
