import type { Mesh, ShaderMaterial, TransformNode } from "../../babylon";
import { Workshop, type Relic } from "./workshop";

/** Draw without replacement, advancing only for sites that fit. Seeded
 * independently of tree density, so a reset doesn't reroll the route. */
export function shuffled<T>(items: readonly T[], random: () => number) {
  const deck: T[] = [];
  let previous: T;
  return () => {
    if (!deck.length) {
      deck.push(...items);
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      const last = deck.length - 1;
      if (deck[last] === previous) [deck[0], deck[last]] = [deck[last], deck[0]];
    }
    previous = deck.pop()!;
    return previous;
  };
}

export function makeRelic(item: Relic, root: TransformNode, material: ShaderMaterial): Mesh {
  const g = new Workshop();
  item.build(g);
  const mesh = g.mesh(root.getScene(), "relic." + item.id, material);
  mesh.parent = root;
  mesh.isVisible = false;
  mesh.addLODLevel(410, null);
  return mesh;
}
