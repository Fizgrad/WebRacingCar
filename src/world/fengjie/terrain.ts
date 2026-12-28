import { Mesh, VertexData } from "../../babylon";
import type { Vec2 } from "../../track/spline";
import { ROAD } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import { shoals } from "../../render/river";
import { waterSurface } from "../terrain";
import { farthestRidge } from "../../render/quality";
import { terrainCover } from "../../render/visibility";
import { planted } from "./west";
import { plazaWidth } from "./toll";
import { ease, type Fengjie } from "./land";
import { baimaBank, courtPaving } from "./housing";
import { canopyShade } from "./canopy";
import { createTurf } from "./turf";
import type { Projection } from "./network";

const STEP = 3, NEAR = 240;
export const SNAP = 48, RIDGE_JOIN = 720;
// Roads begin to sink into the fog at 441 m. Keep the 12 m grid until
// then instead of excavating big notches in the 24 m mountainside.
const ROAD_RING = 552;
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
  cuts: Float32Array;
  verge?: Float32Array;
}

// A terrain triangle can reach across one shoulder and into a lower
// approach, especially between the Qingshui ramps. Keep the ordinary
// 3 m road bed intact. Taper the cut over the diagonal of a grid cell.
function clearance(y: number, step: number, street: Projection, other?: Projection) {
  const edge = street.distance - street.road.half;
  const weight = 1 - ease(step, step * 1.5, edge);
  const limit = Math.min(3, step * Math.max(.15, step / 48));
  const primary = Math.min(limit, Math.max(0, y - street.y)) * weight;
  // Preserve the core of the upper road and the terrain anchoring a deck.
  const secondary = other && other.y < y ? Math.min(limit, y - other.y) *
    (1 - ease(step, step * 1.5, other.distance - other.road.half)) * ease(-step, -step/2, edge) : 0;
  // Extra clearance for interpolation over bends on the coarser rings.
  return Math.max(primary, secondary) + (step === STEP ? 0 : step / 75 * weight);
}

/** One mesh with concentric grids. Collapse alternate outer vertices onto
 * the next coarser edge so no slit opens between resolutions on a slope. */
function terrainGrid(campus?: Vec2, arcade?: Vec2) {
  const vertices: number[] = [], indices: number[] = [];
  const neighbours: number[] = [], spans: number[] = [];
  const levels: Level[] = [];
  let inner = 0;
  // Every spacing divides SNAP, so even the far crest stays fixed in
  // world space as the car moves. The old 96 m grid shifted half a cell.
  for (const [step, radius] of [[STEP, NEAR], [6, 384], [12, ROAD_RING], [SNAP/2, RIDGE_JOIN]]) {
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
      neighbours.push(at(-x, z), at(x, -z));
      // Include the camera boom and half a snap in the margin on both
      // sides. The coarser ring cannot start morphing a shared edge.
      const start = Math.max(PATCH + SNAP/2, inner + 36, radius - 108);
      // Include the final odd row of the 24 m grid in the fully morphed
      // band. A tight three-row outer ring can never cover a full snap.
      spans.push(start, radius - Math.max(36, SNAP/2 + step + 6));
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
      cuts: new Float32Array(stride * stride * 2),
      verge: step === STEP ? new Float32Array(stride * stride) : undefined,
    });
    inner = radius;
  }

  const positions = Float32Array.from(vertices);
  const uvs = new Float32Array(positions.length / 3 * 2);
  const cuts = new Float32Array(uvs.length);
  const soils = new Float32Array(uvs.length);
  const normals = new Float32Array(positions.length);
  const ranges = Float32Array.from(spans);
  const adjacent = Uint32Array.from(neighbours);
  const parentSurface = new Float32Array(positions.length);
  const gradients = new Float32Array(positions.length);

  function sample(x: number, z: number, level: Level, map: Fengjie) {
    const { unit, stride, keys, height, paving } = level;
    const key = x + z * 32768, mask = stride - 1;
    const slot = (x / unit & mask) + (z / unit & mask) * stride;
    if (keys[slot] !== key) {
      const street = map.nearest(x, z, 38, "land");
      keys[slot] = key;
      height[slot] = map.ground(x, z, street);
      if (level.verge) {
        // Include the abutments, but don't mark the valley beneath a
        // high bridge as gravel. The two town flyovers are excluded
        // from the ground survey so check their ramps independently.
        let edge = street && (street.road.zone!=="bridge" || Math.abs(street.y-height[slot])<2)
          ? street.distance-street.road.half : 38;
        if (edge>0 && map.nearTown(x,z)) {
          const deck = map.nearest(x,z,14,"deck");
          if (deck && Math.abs(deck.y-height[slot])<2) edge = Math.min(edge,deck.distance-deck.road.half);
        }
        level.verge[slot] = edge;
      }
      // Only parent vertices contribute to the next LOD. The outer
      // boundary meets the unmodified mountain mesh beyond the roads.
      const parent = unit * 2 < SNAP / 2 && x % (unit * 2) === 0 && z % (unit * 2) === 0;
      const span = parent ? 2 * unit : unit;
      const k = 2 * slot;
      if (unit < SNAP / 2 && street && street.distance < 1.5 * span + 9) {
        const other = street.distance > street.road.half - span ?
          map.nearest(x, z, 1.5 * span + 9, "land", street) : undefined;
        // At a wide bridge meeting a narrower road, the nearer centre
        // line can have the more distant edge. Keep both approaches clear.
        if (level.verge && other && Math.abs(other.y-height[slot])<2) {
          level.verge[slot] = Math.min(level.verge[slot],other.distance-other.road.half);
        }
        level.cuts[k] = clearance(height[slot], unit, street, other);
        level.cuts[k+1] = parent ? clearance(height[slot], unit * 2, street, other) : 0;
      } else {
        level.cuts[k] = level.cuts[k+1] = 0;
      }
      const apron = street && street.road === map.toll
        ? 1 - ease(1, 5, street.distance - plazaWidth(street.road,street.s))
        : street && street.road.zone !== "hill" && street.road.zone !== "bridge"
        ? (planted(x, z, 8) ? 1 - ease(.4, 4.9, street.distance - street.road.half)
          : 1 - ease(8, baimaBank(x,z) ? 17 : 27, street.distance - street.road.half)) : 0;
      // The school faces a rural road, beyond the regular town paving.
      const yard = campus ? 1 - ease(15**2,19**2,(x-campus.x)**2 + (z-campus.z)**2) : 0;
      const shops = arcade ? 1 - ease(21**2,29**2,(x-arcade.x)**2 + (z-arcade.z)**2) : 0;
      const court = apron<1 && map.nearTown(x,z) ? courtPaving(map,x,z) : 0;
      paving[slot] = Math.max(apron, court, yard, shops, map.plaza(x, z), map.courtyard(x, z));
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
    warm(x, z, map, .78);
  }

  // Also run in short slices while the player considers a destination.
  // Only the sample cache changes until the relocation is confirmed.
  function warm(x: number, z: number, map: Fengjie, budget: number) {
    if (x !== nextX || z !== nextZ) {
      nextX = x;
      nextZ = z;
      ring = cursor = 0;
    }
    if (ring >= levels.length) return;
    const until = performance.now() + budget;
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
      const {height,unit} = level;
      const coarse = unit*2;
      const at = (x: number,z: number) => height[sample(x,z,level,map)];
      for (let i = level.first; i < level.end; i++) {
        const k = i*3;
        const x = positions[k] + cx, z = positions[k+2] + cz;
        const slot = sample(x,z,level,map);
        positions[k+1] = height[slot];
        uvs[i*2] = level.paving[slot];
        cuts[i*2] = level.cuts[slot*2];
        cuts[i*2+1] = level.cuts[slot*2+1];
        // Use world neighbours even at the edge of a ring. One-sided
        // differences changed the illumination every time the grid moved.
        const left = at(x-unit,z), right = at(x+unit,z);
        const back = at(x,z-unit), front = at(x,z+unit);
        normals[k] = (left-right)/(2*unit);
        normals[k+1] = 1;
        normals[k+2] = (back-front)/(2*unit);
        if (level.verge) {
          soils[i*2] = level.verge[slot];
          // Signed hollow depth across a 6 m patch. Retain the sign
          // through interpolation so convex shelves dry out first.
          const hollow = left+right+back+front-4*height[slot];
          soils[i*2+1] = hollow/(.85+Math.abs(hollow));
        }
        if (x%coarse===0 && z%coarse===0) {
          gradients[k] = (at(x-coarse,z)-at(x+coarse,z))/(2*coarse);
          gradients[k+1] = (at(x,z-coarse)-at(x,z+coarse))/(2*coarse);
          gradients[k+2] = level.paving[slot];
        }
      }
    }
    // Interpolate elevation, grade, road cut and paving along exactly the
    // same parent edge. Leave wheel heights and the fine normals intact.
    for (let i=0,k=0; i<positions.length; i+=3,k+=2) {
      const l = adjacent[k], r = adjacent[k+1];
      uvs[k+1] = (positions[l*3+1]+positions[r*3+1])*.5-positions[i+1];
      cuts[k+1] = (cuts[l*2+1]+cuts[r*2+1])*.5;
      for (let j=0;j<3;j++) parentSurface[i+j] = (gradients[l*3+j]+gradients[r*3+j])*.5;
      if (Math.max(Math.abs(positions[i]),Math.abs(positions[i+2]))===RIDGE_JOIN) {
        normals[i] = parentSurface[i];
        normals[i+2] = parentSurface[i+1];
      }
    }
  }
  return { positions, indices, uvs, cuts, soils, normals, ranges, parentSurface, update, prefetch, warm };
}

export function buildTerrain(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie) {
  const { scene, landscape, daylight } = ctx;
  const { world, rapier } = phys;
  const campus = map.sites.find(site => site.kind === "school");
  const arcade = map.sites.find(site => site.kind === "yangyang");
  const grid = terrainGrid(campus,arcade);
  const { positions, indices, uvs, cuts, soils, normals, ranges, parentSurface, update, prefetch, warm } = grid;
  const mesh = new Mesh("fengjie.terrain", scene);
  const cover = terrainCover(mesh,NEAR,STEP,positions,cuts);
  const shade = canopyShade(mesh, daylight, landscape.shade, positions.length / 3, NEAR, STEP);
  const turf = createTurf(ctx);
  mesh.material = landscape.ground;
  landscape.ground.setFloat("mapped", 1);
  landscape.ground.backFaceCulling = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const water = waterSurface(scene, daylight, true);
  const updateBanks = shoals(scene, water, map);
  // Match the land's survey grid and diagonal up to the last visible
  // inlet. Short edges also preserve the precision of grazing reflections.
  const outer = Math.ceil((farthestRidge+192)/SNAP);
  const side = 2*outer+1;
  const sheet = new VertexData();
  const surface = sheet.positions = new Float32Array(side*side*3);
  const faces = sheet.indices = new Uint16Array((side-1)**2*6);
  let k = 0;
  for (let j=0;j<side;j++) for (let i=0;i<side;i++) {
    const a = j*side+i;
    surface[3*a] = (i-outer)*SNAP;
    surface[3*a+2] = (j-outer)*SNAP;
    if (i===side-1 || j===side-1) continue;
    faces[k++] = a;
    faces[k++] = a+side;
    faces[k++] = a+1;
    faces[k++] = a+1;
    faces[k++] = a+side;
    faces[k++] = a+side+1;
  }
  const river = new Mesh("fengjie.yangtze",scene);
  sheet.applyToMesh(river);
  river.isPickable = false;
  river.material = water;

  // The uniform inner grid uses the same diagonal as Rapier's height
  // field. No need to rebuild a triangle BVH on every snap.
  const cells = 2 * PATCH / STEP;
  const scale = { x: PATCH * 2, y: 1, z: PATCH * 2 };
  const heights = new Float32Array((cells + 1) ** 2);
  const stride = 2 * NEAR / STEP + 1, inset = (NEAR - PATCH) / STEP;
  const body = world.createRigidBody(rapier.RigidBodyDesc.fixed());
  let collider: ReturnType<typeof world.createCollider> | undefined;

  function follow(x: number, z: number, velocity?: Vec2) {
    daylight.terrainFocus.set(x,0,z);
    water.setFloat("ridgeLimit",daylight.quality.visibleRange.ridge);
    const cx = Math.round(x / SNAP) * SNAP, cz = Math.round(z / SNAP) * SNAP;
    if (collider && mesh.position.x === cx && mesh.position.z === cz) {
      turf.follow(x,z,cx,cz,grid,STEP,NEAR);
      if (velocity) prefetch(cx, cz, x-cx, z-cz, velocity, map);
      return;
    }
    mesh.position.set(cx, 0, cz);
    river.position.copyFrom(mesh.position);
    updateBanks(cx, cz);
    update(cx, cz, map);
    cover?.update(cx,cz,positions,uvs,cuts);
    turf.follow(x,z,cx,cz,grid,STEP,NEAR);
    if (!collider) {
      const data = new VertexData();
      data.positions = positions;
      data.indices = indices;
      data.uvs = uvs;
      data.uvs2 = ranges;
      data.uvs3 = cuts;
      data.uvs4 = soils;
      data.normals = normals;
      data.applyToMesh(mesh, true);
      mesh.setVerticesData("parentSurface",parentSurface,true,3);
    } else {
      mesh.updateVerticesData("position", positions);
      mesh.updateVerticesData("uv", uvs);
      mesh.updateVerticesData("uv3", cuts);
      mesh.updateVerticesData("uv4", soils);
      mesh.updateVerticesData("normal", normals);
      mesh.updateVerticesData("parentSurface",parentSurface);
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
    follow, shade, water,
    prepare(p: Vec2) {
      const x = Math.round(p.x/SNAP)*SNAP, z = Math.round(p.z/SNAP)*SNAP;
      if (x !== mesh.position.x || z !== mesh.position.z) warm(x,z,map,1.6);
    },
    dispose() {
      turf.dispose();
      world.removeRigidBody(body);
      mesh.dispose();
      river.dispose();
      water.dispose();
      landscape.ground.setFloat("mapped", 0);
    },
  };
}
