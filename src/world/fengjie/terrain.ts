import { Mesh, VertexData } from "../../babylon";
import type { Vec2 } from "../../track/spline";
import { ROAD } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import { waterSurface } from "../terrain";
import { SceneryMesh } from "../sceneryMesh";
import { planted } from "./west";
import { ease, type Fengjie } from "./land";
import { canopyShade } from "./canopy";

const STEP = 3, SNAP = 48, NEAR = 144;
// Keep the cell count a power of two. The height field addresses grid
// edges in normalized coordinates. At 1/48 a vertical wheel ray could
// fall through a shared vertex because of floating-point rounding.
const PATCH = 32 * STEP;

interface Level {
  first: number;
  end: number;
  unit: number;
  stride: number;
  keys: Int32Array;
  height: Float32Array;
  paving: Float32Array;
}

/** One mesh with concentric grids. Collapse alternate outer vertices onto
 * the next coarser edge so no slit opens between resolutions on a slope. */
function terrainGrid() {
  const vertices: number[] = [], indices: number[] = [];
  const neighbours: number[] = [], spans: number[] = [];
  const levels: Level[] = [];
  let inner = 0;
  // Every spacing divides SNAP, so even the far crest stays fixed in
  // world space as the car moves. The old 96 m grid shifted half a cell.
  for (const [step, radius] of [[STEP, NEAR], [6, 240], [12, 384], [24, 768]]) {
    const first = vertices.length / 3;
    const span = 2 * radius / step + 1;
    const index: number[] = [];
    const align = (v: number) => Math.floor(v / (2 * step)) * 2 * step;
    for (let z = -radius; z <= radius; z += step) {
      for (let x = -radius; x <= radius; x += step) {
        if (Math.max(Math.abs(x), Math.abs(z)) < inner) {
          index.push(-1);
          continue;
        }
        const i = index.length;
        index.push(vertices.length / 3);
        vertices.push(Math.abs(z) === radius ? align(x) : x, 0, Math.abs(x) === radius ? align(z) : z);
        if (z === -radius || x === -radius || (x > -inner && x <= inner && z > -inner && z <= inner)) continue;
        indices.push(index[i - span - 1], index[i - 1], index[i - span], index[i - span], index[i - 1], index[i]);
      }
    }
    for (let i = 0; i < index.length; i++) {
      const v = index[i];
      if (v < 0) continue;
      const col = i % span, row = Math.floor(i / span);
      const at = (x: number, z: number) => {
        const n = index[i + x + span * z];
        return col + x < 0 || col + x >= span || !(n >= 0) ? v : n;
      };
      // At twice this spacing the odd vertices lie on an edge or on
      // the opposite diagonal of the parent triangle. Record its ends.
      // Rim vertices already share their parent's X and Z. Averaging
      // *again* in the shader would lift just one of the two coincident
      // vertices, opening triangular holes on steep slopes.
      const rim = !col || !row || col === span - 1 || row === span - 1;
      const x = rim ? 0 : col % 2, z = rim ? 0 : row % 2;
      neighbours.push(at(-1, 0), at(1, 0), at(0, -1), at(0, 1), at(-x, z), at(x, -z));
      // Include the camera boom and half a snap in the margin on both
      // sides. The coarser ring cannot start morphing a shared edge.
      spans.push(Math.max(inner + 36, radius - 76), radius - 36);
    }
    // A rolling grid retains the overlap after the centre moves. Its stride
    // covers the whole ring, so live samples never evict one another.
    const unit = Math.min(step, SNAP);
    const stride = 2 ** Math.ceil(Math.log2(2 * radius / unit + 1));
    levels.push({
      first, end: vertices.length / 3, unit, stride,
      keys: new Int32Array(stride * stride).fill(-2147483648),
      height: new Float32Array(stride * stride),
      paving: new Float32Array(stride * stride),
    });
    inner = radius;
  }

  const positions = Float32Array.from(vertices);
  const uvs = new Float32Array(positions.length / 3 * 2);
  const normals = new Float32Array(positions.length);
  const ranges = Float32Array.from(spans);
  const adjacent = Uint32Array.from(neighbours);

  function sample(x: number, z: number, level: Level, map: Fengjie) {
    const { unit, stride, keys, height, paving } = level;
    const key = x + z * 32768, mask = stride - 1;
    const slot = (x / unit & mask) + (z / unit & mask) * stride;
    if (keys[slot] !== key) {
      const street = map.nearest(x, z, 38, "land");
      keys[slot] = key;
      height[slot] = map.ground(x, z, street);
      const apron = street && street.road.zone !== "hill" && street.road.zone !== "bridge"
        ? (planted(x, z, 8) ? 1 - ease(.4, 4.9, street.distance - street.road.half)
          : 1 - ease(8, 27, street.distance - street.road.half)) : 0;
      paving[slot] = Math.max(apron, map.plaza(x, z), map.courtyard(x, z));
    }
    return slot;
  }

  // Predict the next snapped grid, filling only the rolling sample cache.
  // A bad prediction can never move either the visible mesh or its collider.
  let nextX = Infinity, nextZ = Infinity, ring = 0, cursor = 0;
  function prefetch(cx: number, cz: number, dx: number, dz: number, v: Vec2, map: Fengjie) {
    const tx = Math.abs(v.x) > .5 ? (Math.sign(v.x)*SNAP/2 - dx) / v.x : Infinity;
    const tz = Math.abs(v.z) > .5 ? (Math.sign(v.z)*SNAP/2 - dz) / v.z : Infinity;
    if (Math.min(tx, tz) > 1.45) return;
    const x = cx + (tx <= tz + .2 ? Math.sign(v.x)*SNAP : 0);
    const z = cz + (tz <= tx + .2 ? Math.sign(v.z)*SNAP : 0);
    if (x !== nextX || z !== nextZ) {
      nextX = x;
      nextZ = z;
      ring = cursor = 0;
    }
    if (ring >= levels.length) return;
    const until = performance.now() + .78;
    while (ring < levels.length) {
      const level = levels[ring];
      for (; cursor < level.end; cursor++) {
        if (!(cursor & 63) && performance.now() >= until) return;
        sample(positions[cursor*3] + x, positions[cursor*3+2] + z, level, map);
      }
      ring++;
    }
  }

  function update(cx: number, cz: number, map: Fengjie) {
    for (const level of levels) {
      for (let i = level.first; i < level.end; i++) {
        const x = positions[i * 3] + cx, z = positions[i * 3 + 2] + cz;
        const slot = sample(x, z, level, map);
        positions[i * 3 + 1] = level.height[slot];
        uvs[i * 2] = level.paving[slot];
      }
    }
    // Central differences give the same normal on both triangles at a
    // shared vertex. UV.y holds a visual height delta only beyond 68 m.
    for (let i = 0, k = 0; i < positions.length; i += 3, k += 6) {
      const a = adjacent[k] * 3, b = adjacent[k + 1] * 3;
      const c = adjacent[k + 2] * 3, d = adjacent[k + 3] * 3;
      normals[i] = (positions[a + 1] - positions[b + 1]) / Math.max(1, positions[b] - positions[a]);
      normals[i + 1] = 1;
      normals[i + 2] = (positions[c + 1] - positions[d + 1]) / Math.max(1, positions[d + 2] - positions[c + 2]);
      const l = adjacent[k + 4] * 3, r = adjacent[k + 5] * 3;
      uvs[k / 3 + 1] = (positions[l + 1] + positions[r + 1]) * .5 - positions[i + 1];
    }
  }
  return { positions, indices, uvs, normals, ranges, update, prefetch };
}

export function buildTerrain(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie) {
  const { scene, landscape, daylight } = ctx;
  const { world, rapier } = phys;
  const { positions, indices, uvs, normals, ranges, update, prefetch } = terrainGrid();
  const mesh = new Mesh("fengjie.terrain", scene);
  const shade = canopyShade(mesh, daylight, positions.length / 3, NEAR, STEP);
  mesh.material = landscape.ground;
  landscape.ground.setFloat("mapped", 1);
  landscape.ground.backFaceCulling = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const water = waterSurface(scene, daylight, true);
  const sheet = new SceneryMesh();
  sheet.quad([0, 0, 0], [-828, 0, -828], [-828, 0, 828], [828, 0, 828], [828, 0, -828]);
  const river = sheet.mesh(scene, "fengjie.yangtze", water);

  // The uniform inner grid uses the same diagonal as Rapier's height
  // field. No need to rebuild a triangle BVH on every snap.
  const cells = 2 * PATCH / STEP;
  const scale = { x: PATCH * 2, y: 1, z: PATCH * 2 };
  const heights = new Float32Array((cells + 1) ** 2);
  const stride = 2 * NEAR / STEP + 1, inset = (NEAR - PATCH) / STEP;
  const body = world.createRigidBody(rapier.RigidBodyDesc.fixed());
  let collider: ReturnType<typeof world.createCollider> | undefined;

  function follow(x: number, z: number, velocity?: Vec2) {
    const cx = Math.round(x / SNAP) * SNAP, cz = Math.round(z / SNAP) * SNAP;
    if (collider && mesh.position.x === cx && mesh.position.z === cz) {
      if (velocity) prefetch(cx, cz, x-cx, z-cz, velocity, map);
      return;
    }
    mesh.position.set(cx, 0, cz);
    river.position.copyFrom(mesh.position);
    update(cx, cz, map);
    if (!collider) {
      const data = new VertexData();
      data.positions = positions;
      data.indices = indices;
      data.uvs = uvs;
      data.uvs2 = ranges;
      data.normals = normals;
      data.applyToMesh(mesh, true);
    } else {
      mesh.updateVerticesData("position", positions);
      mesh.updateVerticesData("uv", uvs);
      mesh.updateVerticesData("normal", normals);
      world.removeCollider(collider, false);
    }
    // Rapier stores a column of Z samples for each X, while the render
    // grid holds a row of X samples for each Z.
    for (let dx = 0, i = 0; dx <= cells; ++dx) {
      for (let dz = 0; dz <= cells; ++dz) {
        const vertex = (dz + inset) * stride + dx + inset;
        heights[i++] = positions[vertex * 3 + 1];
      }
    }
    const street = map.nearest(x, z, 90);
    body.userData = street && street.road.zone !== "hill" ? "paving" : "meadow";
    collider = world.createCollider(rapier.ColliderDesc.heightfield(cells, cells, heights, scale)
      .setCollisionGroups(ROAD).setTranslation(cx, 0, cz), body);
    world.updateSceneQueries();
  }
  return {
    follow, shade,
    dispose() {
      world.removeRigidBody(body);
      mesh.dispose();
      river.dispose();
      water.dispose();
      landscape.ground.setFloat("mapped", 0);
    },
  };
}
