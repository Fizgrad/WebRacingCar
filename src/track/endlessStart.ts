import { SceneryBodies, part } from "../physics/scenery";
import type { PhysicsWorld } from "../physics/world";
import { ShaderMaterial, TransformNode } from "../babylon";
import { exterior } from "../render/exterior";
import type { RenderContext } from "../render/scene";
import { SceneryMesh, type Tint } from "../world/sceneryMesh";
import type { SceneryExclusion } from "../world/sceneryExclusion";

export interface EndlessStartArea {
  /** Protected clearing used by the procedural scenery system. */
  sceneryExclusion: SceneryExclusion;
  dispose(): void;
}

/**
 * Build a minimalist rally start gantry and grid.
 *
 * Only the uprights and wire fencing are solid, never the grid paint.
 */
export function buildEndlessStartArea(
  ctx: RenderContext,
  phys: PhysicsWorld,
  parent: TransformNode,
  center: { x: number; z: number },
  yaw: number,
): EndlessStartArea {
  const { scene, daylight } = ctx;
  const root = new TransformNode("endless.start.root", scene);
  root.position.set(center.x, 0, center.z);
  root.rotation.y = yaw;
  root.parent = parent;

  const bodies = new SceneryBodies(phys);
  const frameMat = exterior(scene, daylight, "endless.start.steel");
  const shadowMat = trussProjection(ctx);
  const fence = new TransformNode("endless.start.fence", scene);
  fence.parent = parent;
  const forwardX = Math.sin(yaw);
  const forwardZ = Math.cos(yaw);
  function post(x: number, z: number, w: number, h: number, d: number) {
    bodies.box(center.x + x * forwardZ + z * forwardX, h / 2, center.z - x * forwardX + z * forwardZ, w, h, d, yaw);
  }
  const frame = new SceneryMesh();
  const shadow = new SceneryMesh();
  const steel: Tint = [0.31, 0.33, 0.39];
  const dark: Tint = [0.095, 0.097, 0.134];
  const silver: Tint = [0.68, 0.675, 0.67];
  const ivory: Tint = [0.83, 0.79, 0.705];
  const coral: Tint = [0.96, 0.217, 0.14];
  const concrete: Tint = [0.493, 0.46, 0.47];

  // Trussed steel columns on weighted feet. Lights sit forward of the
  // cross-bracing, leaving the road and the horizon unobstructed.
  for (const s of [-1, 1]) {
    const x = 5.12 * s;
    post(x, 0, .8, 5.4, 1.04);
    post(x, 0, 1.04, .31, 1.75);
    frame.box(concrete, x, 0.155, 0, 1.04, 0.31, 1.75);
    frame.box(steel, x, 0.335, 0, 0.89, 0.053, 1.27);
    for (const z of [-0.42, 0.42]) {
      for (const d of [-0.31, 0.31]) {
        frame.box(steel, x + d, 2.868, z, 0.095, 5.01, 0.095);
        frame.box(dark, x + d, 0.515, z, 0.155, 0.31, 0.155);
      }
      for (let i = 0; i < 8; i++) {
        const d = i % 2 ? 0.30 : -0.30;
        const y = 0.37 + i * 0.621;
        frame.beam(silver, [x + d, y, z], [x - d, y + 0.62, z], 0.052);
        frame.beam(steel, [x - 0.30, y, z], [x + 0.30, y, z], 0.049);
      }
      frame.box(steel, s * 2.73, 5.35, z, 5.46, 0.102, 0.092);
      frame.box(steel, s * 2.73, 4.48, z, 5.46, 0.102, 0.092);
      // The upper crosspiece is shared; each side extends from the centre.
      for (let i = 0; i < 7; i++) {
        const y = i % 2 ? 4.49 : 5.35;
        frame.beam(silver, [s * 0.69 * i, y, z], [s * 0.69 * (i + 1), 9.84 - y, z], 0.064);
      }
    }
    frame.box(dark, x, 1.383, 0, 0.78, 1.99, 1.04);
    for (let i = 0; i < 4; i++) {
      const y = 0.68 + 0.448 * i;
      frame.beam(i === 3 ? ivory : coral, [x - 0.37, y - 0.155, -0.531], [x + 0.37, y + 0.155, -0.531], 0.196, 0.023);
    }
    frame.beam(steel, [x, 4.9, -0.41], [x, 4.9, 0.41], 0.089);
    frame.box(coral, s * 3.699, 0.099, -4.76, 0.067, 0.004, 7.84);
    // Only one face of each girder projects to keep the shadow even.
    const bar = (u: number, v: number, x2: number, y2: number, width: number) => {
      const w = width / Math.hypot(x2 - u, y2 - v);
      const nx = (y2 - v) * w, ny = (u - x2) * w;
      shadow.quad(dark, [u, v, 0], [x2, y2, 0], [x2 + nx, y2 + ny, 0], [u + nx, v + ny, 0]);
    };
    bar(x - 0.36, 0, x - 0.36, 2.39, 0.78);
    for (const dx of [-0.32, 0.32]) bar(x + dx, 2.39, x + dx, 5.36, 0.122);
    for (const y of [4.48, 5.35]) bar(0, y, s * 5.46, y, 0.146);
    for (let i = 0; i < 7; i++) {
      const y = i % 2 ? 4.49 : 5.35;
      bar(s * 0.69 * i, y, s * 0.69 * (i + 1), 9.84 - y, 0.091);
    }
    for (const dx of [-0.27, 0.27]) {
      for (const y of [0.512, 2.18]) frame.box(silver, x + dx, y, -0.566, 0.059, 0.059, 0.057);
    }
    // Timber posts and two wire runs establish the scale of the paddock.
    const wood: Tint = [0.483, 0.376, 0.274];
    const offset = s > 0 ? 7.81 : 10.25;
    const fenceX = offset * s;
    const spacing = 3.87;
    const panel = new SceneryMesh();
    panel.box(wood, 0, .63, 0, .137, 1.26, .156);
    panel.box(silver, 0, 1.246, 0, .141, .043, .161);
    panel.box(ivory, 0, 1.07, 0, .142, .146, .161);
    for (const y of [.48, .976]) {
      const o = -.079 * s;
      panel.beam(steel, [o, y, 0], [o, y - .052, spacing * .5], .021);
      panel.beam(steel, [o, y - .052, spacing * .5], [o, y, spacing], .021);
    }
    const section = panel.mesh(scene, "fence.panel", frameMat);
    section.isVisible = false;
    section.parent = fence;
    const projection = new SceneryMesh();
    projection.quad(dark, [-.08, 0, 0], [.08, 0, 0], [.08, 1.26, 0], [-.08, 1.26, 0]);
    const shade = projection.mesh(scene, "fence.shadow", shadowMat);
    shade.isVisible = false;
    shade.parent = fence;
    for (let j = 0; j < 17; j++) {
      const z = (j - 3) * spacing;
      const board = section.createInstance("endless.fence");
      const cast = shade.createInstance("endless.fence.shadow");
      for (const node of [board, cast]) {
        node.parent = fence;
        node.position.set(center.x + fenceX * forwardZ + z * forwardX, 0, center.z - fenceX * forwardX + z * forwardZ);
        node.rotation.y = yaw;
        node.freezeWorldMatrix();
      }
      bodies.prop(board, [part(17, .14, 1.26, .15), part(4, .045, .54, spacing - .17, .71, -.079 * s, spacing / 2)], { shade: cast });
    }
    // A fixed end post anchors the last run.
    const end = 14 * spacing;
    frame.box(wood, fenceX, .63, end, .137, 1.26, .156);
    post(fenceX, end, .14, 1.26, .16);
  }
  frame.box(dark, 0, 4.914, -0.516, 4.034, 0.876, 0.327);
  frame.box(steel, 0, 5.374, -0.648, 4.114, 0.068, 0.49);
  frame.box(silver, 0, 4.505, -0.704, 4.063, 0.037, 0.064);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.748;
    const lens: Tint = i === 0 ? [1, 0.68, 0.21] : i < 0 ? [1, 0.091, 0.098] : [0.232, 0.986, 0.597];
    frame.box(steel, x, 4.951, -0.697, 0.615, 0.615, 0.047);
    frame.box(dark, x, 4.951, -0.73, 0.572, 0.572, 0.025);
    frame.box(dark, x, 5.248, -0.814, 0.65, 0.039, 0.249);
    for (let j = 0; j < 20; j++) {
      const a = j * Math.PI / 10, b = (j + 1) * Math.PI / 10;
      frame.triangle(lens,
        [x + 0.227 * Math.sin(a), 4.947 + 0.227 * Math.cos(a), -0.757],
        [x + 0.227 * Math.sin(b), 4.947 + 0.227 * Math.cos(b), -0.757],
        [x, 4.947, -0.794], 0.7, 2.9);
    }
  }
  for (let row = 0; row < 2; row++) {
    const z = 0.48 * row;
    for (let col = 0; col < 16; col++) {
      const x = (col - 8) * 0.47;
      frame.quad((col + row) % 2 ? ivory : dark,
        [x, 0.099, z], [x, 0.099, z + 0.48], [x + 0.47, 0.099, z + 0.48], [x + 0.47, 0.099, z]);
    }
  }
  frame.mesh(scene, "endless.start.structure", frameMat).parent = root;
  shadow.quad(dark, [-2, 4.48, -0.66], [2, 4.48, -0.66], [2, 5.35, -0.66], [-2, 5.35, -0.66]);
  shadow.mesh(scene, "endless.start.projection", shadowMat).parent = root;

  // Shift the clearing slightly forward so the spawn, gantry and first
  // acceleration zone all remain free of generated props.
  const sceneryExclusion: SceneryExclusion = {
    x: center.x + forwardX * 16,
    z: center.z + forwardZ * 16,
    radius: 76,
  };

  return {
    sceneryExclusion,
    dispose(): void {
      bodies.dispose();
      fence.dispose();
      root.dispose(false, false);
      frameMat.dispose();
      shadowMat.dispose();
    },
  };
}

/** Flatten a small proxy truss along the current sun. Limit the reach on
 * low-sun chapters so the projection stays in the starting strip. */
function trussProjection({ scene, daylight }: RenderContext) {
  const mat = new ShaderMaterial("endless.start.shadow", scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      #ifdef INSTANCES
        attribute vec4 world0, world1, world2, world3;
      #else
        uniform mat4 world;
      #endif
      uniform mat4 viewProjection;
      uniform vec3 sunDir, cameraPosition;
      varying float fade;
      void main() {
        #ifdef INSTANCES
          mat4 model = mat4(world0, world1, world2, world3);
        #else
          mat4 model = world;
        #endif
        vec3 p = (model*vec4(position,1.)).xyz;
        p.xz -= sunDir.xz * p.y / (.49+sunDir.y);
        p.y = .074;
        fade = 1.-smoothstep(55.,175.,length(cameraPosition-p));
        gl_Position = viewProjection*vec4(p,1.);
      }`,
    fragmentSource: `
      precision highp float;
      varying float fade;
      void main() {
        gl_FragColor = vec4(.029,.026,.046,.28*fade);
      }`,
  }, { attributes: ["position"], uniforms: ["world", "viewProjection", "cameraPosition"], needAlphaBlending: true });
  mat.setVector3("sunDir", daylight.sun);
  mat.backFaceCulling = false;
  mat.zOffset = -2;
  return mat;
}
