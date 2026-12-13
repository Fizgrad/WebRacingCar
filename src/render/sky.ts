import { TransformNode } from "../babylon";
import type { RenderContext } from "./scene";
import { buildHorizon } from "./horizon";
import { buildRanges } from "./ranges";

export function buildSky(ctx: RenderContext) {
  const root = new TransformNode("sky.root", ctx.scene);
  const horizon = buildHorizon(ctx);
  horizon.mesh.parent = root;
  const ranges = buildRanges(ctx.scene, ctx.daylight);
  ranges.mesh.parent = root;
  return {
    root,
    setCounty(enabled: boolean) {
      ranges.mesh.setEnabled(!enabled);
    },
    update(focus: { x: number; z: number }) {
      root.position.x = focus.x;
      root.position.z = focus.z;
    },
    dispose() {
      root.dispose(false, false);
      horizon.material.dispose();
      ranges.material.dispose();
    },
  };
}
