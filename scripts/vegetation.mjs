// Repeatable vegetation budgets. Run with node scripts/vegetation.mjs.
// Add --bench for seven warmed runs of the same four map jumps.
// Reports mesh geometry before camera culling and CPU time in NullEngine.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { createServer } from "vite";

const server = await createServer({
  configFile: false, appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
const [
  { Scene }, { Daylight }, { createPhysicsWorld }, { leafSurface, grassSurface },
  { broadleaf, pine, grassPatch }, { Fengjie }, { buildWoods }, { StreamQueue }, { streamTiles }, { crownPixels }, { brambles, meadowGrass, vergePlants },
  { forestShapes }, { woodlandLevels }, { meadowLevels }, { forestBelt, canopyField }, { forestCover },
] = await Promise.all([
  "babylon", "render/daylight", "physics/world", "world/terrain",
  "world/foliage", "world/fengjie/land", "world/fengjie/woods", "world/streamQueue", "world/fengjie/stream", "world/fengjie/crowns", "world/vegetation",
  "world/fengjie/grove", "world/woodland", "world/meadow", "world/fengjie/forestBelt", "render/forest",
].map(name => server.ssrLoadModule("/src/" + name + ".ts"))).finally(() => server.close());

const engine = new NullEngine(), scene = new Scene(engine);
scene.useRightHandedSystem = true;
const daylight = new Daylight();
const leaves = leafSurface(scene, daylight);
const phys = await createPhysicsWorld();
const map = new Fengjie(JSON.parse(await readFile("public/fengjie.json", "utf8")));

const faces = m => m.getTotalIndices() / 3;
const blades = grassSurface(scene, daylight);
const prototypes = [
  broadleaf(scene, leaves), broadleaf(scene, leaves, "shrub"),
  pine(scene, leaves), grassPatch(scene, blades), brambles(scene, leaves),
  broadleaf(scene, leaves, "sapling"), meadowGrass(scene, blades),
];
console.table(prototypes.map(m => ({
  mesh: m.name, vertices: m.getTotalVertices(), triangles: faces(m),
  distant: m.getLODLevels().reduce((n, lod) => n + (lod.mesh ? faces(lod.mesh) : 0), 0),
})));

const budgets = [1300, 550, 800, 820, 230, 550, 180];
for (const [i, mesh] of prototypes.entries()) {
  assert.ok(faces(mesh) <= budgets[i], mesh.name + " exceeds the triangle budget");
  assert.ok(mesh.getBoundingInfo().boundingBox.minimum.y < 0, mesh.name + " missing its root");
  for (const {mesh: small} of mesh.getLODLevels()) {
    if (small) assert.ok(faces(small) <= faces(mesh)/3, mesh.name + " missing distance savings");
  }
}

// Ignore the empty corners of a spray, using the same alpha test as the shader.
const { pixels, size } = crownPixels();
function leafAt(uv, a, b, c, u, v) {
  if (uv[a] < 0) return true;
  const x = uv[a]*(1-u-v) + uv[b]*u + uv[c]*v;
  const y = uv[a+1]*(1-u-v) + uv[b+1]*u + uv[c+1]*v;
  return pixels[4*(Math.floor(y*size)*size + Math.floor(x*size))+3] > 255*.535;
}

// Estimate visible canopy from above. Sample every 4 m on undeveloped
// slopes and rasterize the actual indexed triangles, counting overlapping
// layers once and excluding geometry buried in the hill or below 2 m.
function cover(tiles, at) {
  const radius = 280, step = 4, side = 2*radius/step+1;
  const reach = Math.min(radius, daylight.quality.range.forest);
  const floor = new Float32Array(side*side).fill(Infinity);
  const x0 = at.x-radius, z0 = at.z-radius;
  let samples = 0, hits = 0, nearby = 0, closeHits = 0;
  for (let i=0; i<side; i++) for (let j=0; j<side; j++) {
    const x = x0+i*step, z = z0+j*step;
    const d2 = (x-at.x)**2+(z-at.z)**2;
    if (d2 > reach**2) continue;
    if (map.shore(x,z)<18 || map.nearTown(x,z) || map.reserved(x,z,6) || map.nearest(x,z,35)) continue;
    const y = map.ground(x,z);
    if (Math.hypot(map.ground(x+step,z)-y, map.ground(x,z+step)-y) < .15*step) continue;
    floor[i+j*side] = y+2;
    if (d2 <= (radius/2)**2) nearby++;
    samples++;
  }
  for (const mesh of tiles) {
    const p = mesh.getVerticesData("position"), idx = mesh.getIndices();
    const uv = mesh.getVerticesData("uv2");
    const dx = mesh.position.x-x0, dz = mesh.position.z-z0;
    for (let k=0; k<p.length; k+=3) {
      const x = p[k]+mesh.position.x, z = p[k+2]+mesh.position.z;
      const road = map.nearest(x,z,12);
      assert.ok(!road || road.distance >= road.road.half, "forest encroaches on a lane");
      assert.ok(map.shore(x,z) >= 0, "forest crosses the shoreline");
    }
    for (let k=0; k<idx.length; k+=3) {
      const a = idx[k]*3, b = idx[k+1]*3, c = idx[k+2]*3;
      const x = p[a]+dx, z = p[a+2]+dz;
      const ux = p[b]-p[a], uz = p[b+2]-p[a+2], vx = p[c]-p[a], vz = p[c+2]-p[a+2];
      const det = ux*vz-uz*vx;
      if (Math.abs(det)<1e-6) continue;
      const left = Math.max(0,Math.ceil((x+Math.min(0,ux,vx))/step));
      const right = Math.min(side-1,Math.floor((x+Math.max(0,ux,vx))/step));
      const top = Math.max(0,Math.ceil((z+Math.min(0,uz,vz))/step));
      const bottom = Math.min(side-1,Math.floor((z+Math.max(0,uz,vz))/step));
      for (let i=left; i<=right; i++) for (let j=top; j<=bottom; j++) {
        const key = i+j*side;
        if (floor[key] === Infinity) continue;
        const u = ((i*step-x)*vz - (j*step-z)*vx)/det;
        const v = ((j*step-z)*ux - (i*step-x)*uz)/det;
        if (u<0 || v<0 || u+v>1) continue;
        if (p[a+1]*(1-u-v) + p[b+1]*u + p[c+1]*v < floor[key]) continue;
        if (!leafAt(uv,idx[k]*2,idx[k+1]*2,idx[k+2]*2,u,v)) continue;
        floor[key] = Infinity;
        if ((i*step-radius)**2+(j*step-radius)**2 <= (radius/2)**2) closeHits++;
        hits++;
      }
    }
  }
  const percent = (n,total) => total ? +(100*n/total).toFixed(1) : null;
  return {
    samples, hits, canopy: percent(hits,samples), near: percent(closeHits,nearby),
    mid: percent(hits-closeHits,samples-nearby),
  };
}

// Dropping a whole tile layer must leave the original positions,
// normals, colours, atlas coordinates and triangle order untouched.
for (let tier=0;tier<3;tier++) {
  const levels = forestShapes(tier);
  for (const [species,variants] of levels[0].entries()) {
    for (const [style,near] of variants.entries()) {
      for (const [lod,shapes] of levels.entries()) {
        const tree = shapes[species][style];
        assert.deepEqual(near.vertices.slice(0,tree.vertices.length),tree.vertices);
        assert.deepEqual(near.indices.slice(0,tree.indices.length),tree.indices);
        assert.ok(tree.vertices.every(v=>v[11]<=2-lod));
        assert.ok(near.vertices.slice(tree.vertices.length).every(v=>v[11]>2-lod));
        for (let i=0;i<tree.indices.length;i+=3) {
          const [a,b,c] = tree.indices.slice(i,i+3).map(k=>tree.vertices[k][11]);
          assert.ok(a===b && b===c, "mixed fade weights inside a branch");
        }
      }
    }
  }
}

// A plant embedded in its predecessor must match the incoming body of
// the next LOD exactly. Switching settings must not leak new prototypes.
{
  const settings = daylight.quality;
  const oak = broadleaf(scene,leaves,"tree",settings);
  const brush = brambles(scene,leaves), fir = pine(scene,leaves), meadow = meadowGrass(scene,blades);
  woodlandLevels(fir,brush,leaves,settings);
  meadowLevels(meadow,blades,settings,"meadow");
  const { flowers, tufts } = vergePlants(scene,leaves,blades,settings);
  const plants = [oak,brush,fir,meadow,flowers,tufts];
  const select = preset=>{
    settings.preset=preset;
    scene.onBeforeRenderObservable.notifyObservers(scene);
    return plants.map(base=>base.getLODLevels().filter(level=>level.mesh)
      .sort((a,b)=>a.distanceOrScreenCoverage-b.distanceOrScreenCoverage).map(level=>level.mesh));
  };
  const high = select("quality");
  const count = scene.meshes.length;
  for (const stages of high) {
    assert.equal(stages.length,3);
    for (let k=0;k<stages.length-1;k++) {
      const near = stages[k], far = stages[k+1];
      const weights = near.getVerticesData("uv2");
      const start = weights.findIndex((n,i)=>n>0 && i%2===0)/2;
      assert.ok(start>0 && weights[0]===-weights[start*2]);
      const size = near.getTotalVertices()-start;
      assert.ok(size>0 && size<=far.getTotalVertices());
      for (const [kind,stride] of [["position",3],["normal",3],["color",4],["uv",2]]) {
        const a = near.getVerticesData(kind), b = far.getVerticesData(kind);
        if (a || b) assert.deepEqual(a.slice(start*stride),b.slice(0,size*stride),near.name+" "+kind);
      }
    }
  }
  for (let cycle=0;cycle<3;cycle++) {
    assert.deepEqual(select("performance").map(list=>list.length),[1,1,1,1,1,0]);
    assert.deepEqual(select("balanced").map(list=>list.length),[1,3,3,3,1,3]);
    assert.deepEqual(select("quality"),high);
    assert.equal(scene.meshes.length,count);
  }
  select("balanced");
  for (const plant of plants) plant.dispose();
}

// Keep drawing the large ring until the fog has closed over it.
// A mid-transition reversal must resume at the current visible radius.
{
  const ranges = new Daylight().quality;
  ranges.viewDistance = "far";
  ranges.advance(0);
  const far = ranges.range;
  ranges.viewDistance = "near";
  const near = ranges.range;
  ranges.advance(.69);
  assert.equal(ranges.streamRange,far);
  const mid = {...ranges.visibleRange};
  for (const key of Object.keys(far)) assert.equal(mid[key],(near[key]+far[key])/2);
  ranges.viewDistance = "far";
  ranges.advance(0);
  assert.deepEqual(ranges.visibleRange,mid);
  ranges.advance(2);
  assert.deepEqual(ranges.visibleRange,far);
  ranges.viewDistance = "near";
  ranges.advance(2);
  assert.equal(ranges.streamRange,near);
  for (const key of Object.keys(far)) {
    ranges.viewDistance = "far";
    ranges.advance(.3);
    assert.ok(ranges.streamRange[key]>ranges.visibleRange[key]);
  }
  ranges.viewDistance = "auto";
  ranges.pressure = 1;
  ranges.advance(2);
  assert.equal(ranges.streamRange,near);
}

const queue = new StreamQueue();
const forest = buildWoods({ scene, daylight }, phys, map, queue.layer(), { add() {} });
const places = [[182, .12], [189, .72], [201, .56], [172, .3]];
// A faded tree must leave gaps open for trees farther down the slope.
// Blending the sky and writing depth inside one unsorted batch used to
// leave white silhouettes on the ridge at road 120, station 4120.
const checkForestDepth = mesh => {
  assert.equal(mesh.material.needAlphaBlendingForMesh(mesh),false,mesh.name + " blends unsorted crowns");
  assert.equal(mesh.material.disableDepthWrite,false,mesh.name + " cannot occlude other trees");
};

// UV and UV3 store the root and height on every vertex in a plant. Keep
// the sequence for each tile to catch holes when its LOD changes.
const anchors = new Map();
const sample = ([id, fraction], measured = false) => {
  const road = map.roads[id], at = road.at(road.length * fraction);
  const start = performance.now();
  forest.update(at);
  queue.run(at, undefined, Infinity, Infinity);
  // Drain all jobs for a position immediately. This measures total tile
  // construction plus contact installation, not a frame in the game.
  const ms = +(performance.now() - start).toFixed(1);
  const tiles = scene.meshes.filter(m => m.name === "fengjie.grove" && m.isEnabled());
  const origins = new Set();
  let plants = 0, vertices = 0, triangles = 0;
  for (const mesh of tiles) {
    const key = mesh.position.x + "/" + mesh.position.z;
    assert.ok(!origins.has(key), "more than one mesh per forest tile");
    origins.add(key);
    vertices += mesh.getTotalVertices();
    triangles += faces(mesh);
    assert.equal(mesh.material.name, "fengjie.leaves");
    checkForestDepth(mesh);
    const p = mesh.getVerticesData("position"), uv = mesh.getVerticesData("uv");
    assert.equal(uv.length, 2 * mesh.getTotalVertices());
    const branch = mesh.getVerticesData("uv2");
    assert.equal(branch.length, uv.length);
    assert.ok(branch.every(t => t === -1 || (t >= 0 && t <= 1)), "invalid crown coordinates");
    assert.ok(p.every(Number.isFinite) && uv.every(Number.isFinite));
    assert.ok(mesh.getVerticesData("color").every(Number.isFinite));
    assert.ok(mesh.getVerticesData("normal").every(Number.isFinite));
    const roots = mesh.getVerticesData("uv3");
    assert.equal(roots.length,uv.length);
    assert.ok(roots.every(Number.isFinite));
    const planted = [];
    let rooted = true;
    for (let i=0; i<uv.length; i+=2) {
      if (!i || uv[i] !== uv[i-2] || uv[i+1] !== uv[i-1] ||
          roots[i] !== roots[i-2] || roots[i+1] !== roots[i-1]) {
        assert.ok(rooted, "unanchored crown");
        assert.ok(uv[i+1] > 0, "zero height in wind shader");
        planted.push(roots[i],uv[i],roots[i+1],uv[i+1]);
        rooted = false;
      }
      if (p[i*1.5+1] < uv[i]) rooted = true;
    }
    assert.ok(rooted, "unanchored crown");
    plants += planted.length/4;
    if (anchors.has(key)) assert.deepEqual(planted, anchors.get(key), key + " changed plants between LODs");
    else anchors.set(key, planted);
    for (const i of mesh.getIndices()) assert.ok(i < mesh.getTotalVertices(), "invalid forest index");
  }
  assert.ok(triangles > 0 && tiles.length <= forest.loaded);
  return { road: road.name || id, meshes: tiles.length, plants, vertices, triangles, trunks: phys.world.colliders.len(), ms,
    ...(measured ? cover(tiles,at) : {}) };
};
const results = places.map(place => sample(place,true));
console.table(results);
// The Qing Shui junction is deliberately within the town mask. Only
// three of the four stops include undeveloped hillside samples.
const hills = results.filter(r => r.samples);
assert.equal(hills.length,3);
for (const r of hills) {
  assert.ok(r.samples > 8000, "missing hillside samples");
  assert.ok(r.near >= 70 && r.mid >= 70, "thin coverage on " + r.road);
}
const totalFaces = results.reduce((sum, r) => sum + r.triangles, 0);
assert.ok(totalFaces <= 250000, "four-route forest triangle budget exceeded");
if (process.argv.includes("--bench")) {
  const total = () => places.map(place => sample(place)).reduce((sum, next) => sum + next.ms, 0);
  const runs = Array.from({ length: 7 }, total).sort((a, b) => a-b);
  console.log("Forest load, four jumps combined, median of seven runs:", runs[3].toFixed(1), "ms");
}
const stable = ({ms, ...counts}) => counts;
assert.deepEqual(stable(sample(places[0],true)), stable(results[0]));
const trunkPositions = () => {
  const trunks = [];
  phys.world.forEachCollider(body => {
    const {x,y,z} = body.translation();
    trunks.push([x,y,z].join("/"));
  });
  return trunks.sort();
};
const expected = trunkPositions();
assert.ok(expected.length > 0);
const quality = daylight.quality;
const ranges = {
  near: { skyline: 350, forest: 265, ridge: 1800 },
  medium: { skyline: 526, forest: 389, ridge: 3000 },
  far: { skyline: 648, forest: 520, ridge: 3850 },
};
// Exercise both spatial queries at a fixed point. Empty skyline cells
// avoid adding building collisions to the real forest colliders.
const [roadId, fraction] = places[0], route = map.roads[roadId];
const parked = route.at(route.length*fraction);
const skyline = streamTiles(phys, queue.layer(), 180, quality, "skyline", () => undefined);
function atRest(distance, measured = false) {
  assert.deepEqual(quality.range, ranges[distance]);
  daylight.update(0);
  skyline.update(parked);
  const next = sample(places[0], measured);
  assert.equal(queue.pending, 0);
  assert.deepEqual(trunkPositions(), expected, "view setting moved tree colliders");
  const cells = { skyline: skyline.loaded, forest: forest.loaded, meshes: next.meshes };
  return { next, cells };
}
function assertWider(shorter, longer) {
  for (const key of Object.keys(shorter)) {
    assert.ok(shorter[key] < longer[key], key + " range unchanged while parked");
  }
}

assert.equal(quality.viewDistance, "auto");
const auto = {};
for (const [preset, distance] of [["performance","near"], ["quality","far"], ["balanced","medium"]]) {
  quality.preset = preset;
  const { next, cells } = atRest(distance,true);
  auto[distance] = cells;
  assert.ok(next.near >= 70 && next.mid >= 70, "thin coverage on " + preset);
  if (preset === "performance") assert.ok(next.triangles < results[0].triangles);
  if (preset === "quality") assert.ok(next.triangles > results[0].triangles);
}
assertWider(auto.near, auto.medium);
assertWider(auto.medium, auto.far);

// Only the distance changes. A movement- or tier-only early exit in
// streaming would strand these three requests on the same set of cells.
const manual = {};
for (const distance of ["near","medium","far"]) {
  quality.viewDistance = distance;
  manual[distance] = atRest(distance).cells;
}
assert.deepEqual(manual, auto, "same view distance should stream the same cells in either mode");
console.table(manual);

// Simulate pressure with a manual horizon pinned. Only the automatic
// horizon should respond, and model geometry stays at the selected tier.
quality.preset = "quality";
assert.deepEqual(atRest("far").cells, manual.far);
quality.pressure = 2;
assert.equal(quality.tier, 2);
assert.equal(quality.rangeTier, 0);
assert.deepEqual(atRest("far").cells, manual.far);
quality.viewDistance = "auto";
assert.deepEqual(atRest("near").cells, auto.near);
quality.pressure = 0;
assert.deepEqual(atRest("far").cells, manual.far);
quality.preset = "balanced";
assert.deepEqual(atRest("medium").cells, auto.medium);
skyline.dispose();

// Visit the south approach, then force a full eviction and return.
const entry = [182, 272/map.roads[182].length];
const windbreak = stable(sample(entry,true));
const nearBridge = trunkPositions();
let inland = 0;
phys.world.forEachCollider(body => {
  const {x,z} = body.translation();
  const edge = map.nearest(x,z,34.9);
  if (!edge) return;
  assert.ok(edge.distance >= 26.9, "bridge approach windbreak encroaches on the road");
  assert.ok((x-edge.x)*Math.cos(edge.yaw) - (z-edge.z)*Math.sin(edge.yaw) < 0,
    "bridge approach windbreak blocks the river");
  inland++;
});
assert.ok(inland >= 16, "missing the windbreak along the south approach");
sample(places[1]);
assert.deepEqual(stable(sample(entry,true)), windbreak);
assert.deepEqual(trunkPositions(), nearBridge);

// The cut slopes beside a straight bridge face water, not a city block.
// "measured" includes the shoreline and lane checks on every vertex.
for (const id of [185,175]) {
  const bridge = map.roads[id];
  for (const side of [0,1]) {
    sample([id, side], true);
    const trees = [0,0];
    phys.world.forEachCollider(body => {
      const {x,z} = body.translation();
      const spot = map.nearest(x,z,40);
      if (spot?.road !== bridge) return;
      assert.ok(spot.distance > bridge.half + 8, "tree inside bridge shoulder");
      trees[Number((x-spot.x)*Math.cos(spot.yaw) - (z-spot.z)*Math.sin(spot.yaw)>0)]++;
    });
    console.log(bridge.name, side, "bank trees", trees);
    assert.ok(trees.every(n => n >= 3), "bare bridge cutting");
  }
}
// The smallest chips have no physical collider. Check what the driver
// sees, including the toe of each stone buried under the terrain.
quality.preset = "quality";
quality.viewDistance = "far";
let stoneCount = 0;
for (const point of [[175,0],[175,1],[120,.52],[182,.12]]) {
  sample(point,true);
  for (const mesh of scene.meshes.filter(m=>m.name==="fengjie.scree" && m.isEnabled())) {
    const p = mesh.getVerticesData("position");
    assert.ok(p.every(Number.isFinite));
    const world = mesh.computeWorldMatrix(true).getTranslation();
    for (let k=0;k<p.length;k+=3) {
      if (p[k+1]<-.62) continue;
      const x = world.x+p[k], z = world.z+p[k+2];
      assert.ok(map.allows(x,z,.4,.5),"limestone on road at "+x+","+z);
      assert.ok(map.shore(x,z)>-3,"stone in deep water");
      stoneCount++;
    }
  }
}
assert.ok(stoneCount>1000);

const crowns = forestCover(scene);
const belt = forestBelt({scene,daylight,landscape:{crowns}},map);
const canopy = scene.getMeshByName("fengjie.canopy");
checkForestDepth(canopy);
const lines = new Map();
const field = canopyField(map);
let shared = 0;
for (const [u,v] of [[-32,-54],[-33,-54],[-33,-55],[112,-96],[0,0],[-32,-54]]) {
  const cx = u*48, cz = v*48;
  belt.follow(cx,cz);
  assert.ok(canopy.isVisible && canopy.getTotalIndices()>0);
  assert.equal(canopy.getTotalIndices(),canopy.subMeshes[0].indexCount);
  const count = field.fill(cx,cz);
  assert.ok(count>0 && 16*count<=field.matrices.length);
  assert.equal(count,canopy.thinInstanceCount);
  const {matrices:p,factors:color} = field;
  for (let j=0;j<count;j++) {
    const i = j*16, k = j*4;
    const x = p[i+12], z = p[i+14], h = map.elevation(x,z);
    const id = x+","+z;
    const r = Math.hypot(p[i],p[i+2]);
    assert.ok(map.allows(x,z,r,2.9),"distant trees on a carriageway");
    assert.ok(map.shore(x,z)>r+1.9,"floating canopy");
    assert.ok(p[i+13]<h+.025 && p[i+13]>8 && p[i+5]>0,"detached crown base");
    assert.ok(color[k+3]===538 || color[k+3]===1171,"unexpected forest range");
    const sample = [p[i],p[i+2],p[i+5],p[i+13],color[k],color[k+1],color[k+2],color[k+3]];
    if (lines.has(id)) {
      assert.deepEqual(lines.get(id),sample,"moving forest on snap");
      shared++;
    } else lines.set(id,sample);
  }
  quality.preset = "balanced";
  belt.follow(cx,cz);
  assert.ok(!canopy.isVisible);
  quality.preset = "quality";
  belt.follow(cx,cz);
  assert.ok(canopy.isVisible);
}
assert.ok(shared>20000);
console.log(stoneCount,"stone vertices clear of roads,",shared,"stable distant tree crowns");
belt.dispose();
crowns.dispose();
forest.dispose();
assert.equal(phys.world.colliders.len(), 0);
assert.ok(!scene.meshes.some(m => ["fengjie.grove","fengjie.scree","fengjie.canopy"].includes(m.name)));
scene.dispose();
engine.dispose();
phys.dispose();
