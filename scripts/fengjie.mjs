// Exercise the shipped map and the production vehicle without a browser.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { Ray } from "@babylonjs/core/Culling/ray.core.js";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";

const data = JSON.parse(await readFile(new URL("../public/fengjie.json", import.meta.url), "utf8"));
const server = await createServer({
  configFile: false, appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
const [
  { clipBanks }, { buildCourses }, { TrialRun, crossingFraction, bestSplits, formatTime },
  { FrameHistory }, { StreamQueue }, { DrivingResolution }, { RenderQuality }, { FollowCamera },
  { Scene, Vector3, Quaternion, FreeCamera, ShaderMaterial }, { createPhysicsWorld }, { WHEEL_QUERY, CAMERA_QUERY },
  { Daylight }, { createLandscape }, { grassPatch }, { grassSurface },
  { aggregatePixels }, { soilPixels }, { shoals },
  { buildFengjie, onRoad, onMap, crossing, roadStarts, atPlace, namedStart }, { createVehicle }, { CARS }, { planMarkings },
  { Building }, { homeHeight, shopHouse, houseOutline },
  { cullStaticScenery }, { apartmentLots, insideHome, openSpace }, { available, move }, { shopFronts }, { shippingLane },
] = await Promise.all([
  "game/minimap", "game/courses", "game/race",
  "game/performance", "world/streamQueue", "render/resolution", "render/quality", "game/camera",
  "babylon", "physics/world", "physics/scenery",
  "render/daylight", "render/landscape", "world/foliage", "world/terrain",
  "render/aggregate", "render/soil", "render/river",
  "world/fengjie/world", "vehicle/vehicle", "vehicle/cars", "world/fengjie/junctions",
  "world/county/signs", "world/county/residences",
  "render/visibility", "world/fengjie/housing", "world/county/street", "world/county/frontage", "world/fengjie/channel",
].map(name => server.ssrLoadModule("/src/" + name + ".ts"))).finally(() => server.close());

const engine = new NullEngine(), scene = new Scene(engine);
scene.useRightHandedSystem = true;
const phys = await createPhysicsWorld();
const { world, rapier } = phys;
const daylight = new Daylight();
const ctx = {
  scene, engine, daylight,
  landscape: createLandscape(scene, daylight),
  grass: grassPatch(scene, grassSurface(scene, daylight)),
};
const counts = () => [scene.meshes.length, scene.materials.length, scene.transformNodes.length,
  world.bodies.len(), world.colliders.len()];
const baseline = counts();
const county = buildFengjie(ctx, phys, data);
const { map, spawn } = county;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const gas = { throttle: 1, brake: 0, steer: 0, handbrake: false, reset: false };

function verifyGraph() {
  const nodes = new Map();
  const endpoint = ({ x, y, z }) => {
    const key = x + "/" + z;
    if (!nodes.has(key)) nodes.set(key, { y, links: [] });
    const node = nodes.get(key);
    assert.equal(node.y, y, "junction height mismatch at " + key);
    return node;
  };
  let distance = 0, steep = 0, peak = 0;
  for (const road of map.roads) {
    assert.ok(road.length > 16);
    const a = endpoint(road.points[0]), b = endpoint(road.points.at(-1));
    a.links.push(b);
    b.links.push(a);
    distance += road.length;
    let prev, lastGrade;
    const limit = { hill: .133, city: .119, bank: .086, bridge: road.viaduct ? .072 : 0, roundabout: 0 }[road.zone];
    for (const p of road.points) {
      assert.ok(Number.isFinite(p.s) && p.y > 0);
      if (prev) {
        const length = p.s - prev.s;
        const grade = (p.y - prev.y) / length;
        assert.ok(length > 0 && Math.abs(grade) <= limit, "grade on road " + road.id);
        if (lastGrade !== undefined) assert.ok(Math.abs(grade - lastGrade) < .036, "abrupt change of grade");
        if (Math.abs(grade) > .08) steep += length;
        peak = Math.max(peak, Math.abs(grade));
        lastGrade = grade;
      }
      prev = p;
    }
  }
  const street = map.places.find(p => p.kind === "countyHall").access.road;
  assert.equal(street.name, "县政路");
  for (const end of [street.points[0],street.points.at(-1)]) {
    assert.ok(endpoint(end).links.length >= 3, "broken county hall access");
  }
  const reached = new Set([endpoint(map.bridge.points[0])]);
  for (const node of reached) for (const other of node.links) reached.add(other);
  assert.equal(reached.size, nodes.size, "disconnected street");
  const junctions = Array.from(nodes.values()).filter(n => n.links.length >= 3);
  assert.ok(junctions.length >= 100 && distance >= 130000);
  assert.ok(steep > 20000 && peak > .12, "missing mountain climbs");
  assert.ok(map.shore(spawn.position.x, spawn.position.z) < -35);
  assert.ok(map.shore(0, 0) > 0);
  const riverBridges = map.roads.filter(r => r.zone === "bridge" && !r.crossing && !r.viaduct);
  assert.equal(riverBridges.length, 3);
  // Decorative piers have no Rapier collider. Probe the rendered structure
  // along the centre line, from above the car down to the asphalt.
  for (const road of riverBridges) {
    const structure = scene.getMeshByName("fengjie." + road.name);
    for (let s = 0; s < road.length; s += 2) {
      const { x, y, z } = road.at(s);
      const ray = new Ray(new Vector3(x, y + 3, z), Vector3.Down(), 3 - .06);
      assert.ok(!ray.intersectsMesh(structure, true).hit, road.name + " protrusion at " + s + " m");
    }
  }
  assert.deepEqual(map.overpasses.map(r => r.name).sort(), ["政通桥", "清水桥"].sort());
  assert.equal(map.deadEnds.size, 9);
  const north = map.bridge.at(150);
  const approach = map.nearest(north.x, north.z);
  assert.match(map.warning(approach, north.yaw + Math.PI, 52), /150 m/);
  assert.equal(map.warning(approach, north.yaw, 52), "");
  for (const end of map.deadEnds) {
    const spot = map.nearest(end.x, end.z);
    assert.match(map.warning(spot, spot.yaw + (spot.s < 1 ? Math.PI : 0), 0), spot.road === map.toll ? /收费站关闭/ : /道路尽头/);
  }
  for (const ring of map.banks) assert.deepEqual(ring.slice(0, 2), ring.slice(-2));
  console.log(map.roads.length, "links,", junctions.length, "junctions,", (distance / 1000).toFixed(2), "km");
  console.log((steep / 1000).toFixed(2), "km above 8% grade, peak", (peak * 100).toFixed(2) + "%");
}

const down = (p, mask, above = 3) => world.castRay(new rapier.Ray(
  { x: p.x, y: p.y + above, z: p.z }, { x: 0, y: -1, z: 0 },
), above + 2, true, undefined, mask);

// Build the permanent road meshes before streaming in the terrain patch.
// A missing triangle cannot be masked by a hit on the soil underneath.
function verifySurfaces() {
  world.updateSceneQueries();
  let rays = 0, highestError = 0;
  for (const road of map.roads) {
    for (let s = 0; s < road.length; s += 5) {
      const p = road.at(s);
      assert.ok(gap(p, map.nearest(p.x, p.z, 2)) < .001);
      if (road.zone !== "bridge") assert.ok(map.shore(p.x, p.z) > road.half, "road in water " + road.id);
      for (const t of [0, -1, 1]) {
        const q = { x: p.x + t * Math.cos(p.yaw), y: p.y, z: p.z - t * Math.sin(p.yaw) };
        const hit = down(q, WHEEL_QUERY);
        assert.ok(hit, "gap on road " + road.id + " at " + s);
        const delta = Math.abs(hit.timeOfImpact - (3 - .06));
        highestError = Math.max(highestError, delta);
        assert.ok(delta < .05, "surface mismatch on road " + road.id + " at " + s);
        rays++;
      }
    }
  }
  // Beyond the split, the two original ribbons leave a gap. The fitted
  // junction must support wheels across that gap up to the rounded verge.
  const main = map.roads[120], spur = map.roads[172];
  for (let d = 16; d <= 21; d += .25) {
    const a = main.at(main.length-d), b = spur.at(d);
    const hit = down({ x:(a.x+b.x)/2, y:a.y, z:(a.z+b.z)/2 }, WHEEL_QUERY);
    assert.ok(hit && Math.abs(hit.timeOfImpact-2.94)<.01, "gap in hill fork at " + d);
    rays++;
  }
  console.log(rays, "wheel rays, maximum height difference", highestError.toFixed(3), "m");
}

// Cover the GPU height morph at a steep roadside, including both extremes
// of the camera offset within a moving grid cell.
function verifyTerrainSeams() {
  county.reset({ x: -1497, z: -2479 });
  const mesh = scene.getMeshByName("fengjie.terrain");
  const xyz = mesh.getVerticesData("position"), uv = mesh.getVerticesData("uv");
  const ranges = mesh.getVerticesData("uv2");
  for (const offset of [-34, 0, 34]) {
    const heights = new Map();
    let shared = 0;
    for (let i = 0, j = 0; i < xyz.length; i += 3, j += 2) {
      const x = xyz[i], z = xyz[i+2], key = x + 4096 * z;
      const d = Math.max(Math.abs(x - offset), Math.abs(z + offset));
      const t = Math.max(0, Math.min(1, (d - ranges[j]) / (ranges[j+1] - ranges[j])));
      const y = xyz[i+1] + uv[j+1] * t*t*(3 - 2*t);
      if (heights.has(key)) {
        assert.ok(Math.abs(heights.get(key) - y) < .001, "open terrain seam at " + x + ", " + z);
        shared++;
      }
      heights.set(key, y);
    }
    assert.ok(shared > 500);
  }
  console.log("Mountain LOD rings meet at every shared vertex");
}

// Cross actual 48 m snap lines in both directions. Evaluate both versions
// at the exact boundary so a gradual morph is not mistaken for a jump.
function verifyGridSnaps() {
  const mesh = scene.getMeshByName("fengjie.terrain");
  let total = 0, margins = 0, hollows = 0, crests = 0;
  for (const [x,z,dx,dz] of [[-1562,-2616,0,1],[-120,-3278,1,0],
    [5352,-4584,1,1],[24,-72,1,1]]) {
    const samples = new Map();
    for (const side of [-.01,.01]) {
      const centre = {x:x+dx*side,z:z+dz*side};
      county.follow(centre,0);
      assert.ok(gap(daylight.terrainFocus,centre)<.001);
      const xyz = mesh.getVerticesData("position"), n = mesh.getVerticesData("normal");
      const uv = mesh.getVerticesData("uv"), cut = mesh.getVerticesData("uv3");
      const soils = mesh.getVerticesData("uv4");
      assert.equal(soils.length,uv.length);
      const limits = mesh.getVerticesData("uv2"), parent = mesh.getVerticesData("parentSurface");
      for (let k=0,j=0;k<xyz.length;k+=3,j+=2) {
        const u = mesh.position.x+xyz[k], v = mesh.position.z+xyz[k+2];
        const key = u+32768*v;
        const range = Math.max(Math.abs(u-x),Math.abs(v-z));
        const t = Math.max(0,Math.min(1,(range-limits[j])/(limits[j+1]-limits[j])));
        const f = t*t*(3-2*t);
        const height = xyz[k+1]+f*uv[j+1]-(1-f)*cut[j]-f*cut[j+1];
        const nx = (1-f)*n[k]+f*parent[k], nz = (1-f)*n[k+2]+f*parent[k+1];
        const paving = (1-f)*uv[j]+f*parent[k+2];
        const edge = soils[j], hollow = soils[j+1];
        const prev = samples.get(key);
        if (prev) {
          assert.ok(Math.abs(height-prev.height)<.0001,"height popped at "+u+","+v);
          assert.ok(Math.hypot(nx-prev.nx,nz-prev.nz)<.0001,"slope popped at "+u+","+v);
          assert.ok(Math.abs(paving-prev.paving)<.0001,"paving popped at "+u+","+v);
          if (range<120) {
            assert.equal(edge,prev.edge,"shoulder shifted on terrain snap");
            assert.equal(hollow,prev.hollow,"soil moisture shifted on terrain snap");
            assert.ok(Math.abs(hollow)<=1);
            if (hollow>.1) hollows++;
            if (hollow<-.1) crests++;
            if (Math.abs(edge)<2) {
              const street = map.nearest(u,v,38,"land");
              const other = street && map.nearest(u,v,15,"land",street);
              const deck = map.nearest(u,v,14,"deck");
              assert.ok([street,other,deck].some(s=>s && Math.abs(s.distance-s.road.half-edge)<.001),
                "gravel off shoulder");
              margins++;
            }
          }
          total++;
        } else if (side<0) samples.set(key,{ height,nx,nz,paving,edge,hollow });
      }
    }
  }
  assert.ok(total>50000);
  assert.ok(margins && hollows && crests, "missing shoulder, hollow or crest coverage");
  // The nearest centreline belongs to the narrower approach, but the
  // wider deck still covers this vertex at the Kuimen and Meixi abutments.
  for (const [x,z,id] of [[2241,339,91],[5778,-4743,175]]) {
    county.follow({x,z},0);
    const street = map.nearest(x,z,38,"land");
    const bridge = map.nearest(x,z,14,"land",street);
    assert.equal(bridge.road.id,id);
    assert.ok(street.distance>street.road.half && bridge.distance<bridge.road.half);
    const xyz = mesh.getVerticesData("position");
    const k = xyz.findIndex((u,i)=>i%3===0 && u+mesh.position.x===x && xyz[i+2]+mesh.position.z===z);
    assert.ok(k>=0);
    assert.ok(mesh.getVerticesData("uv4")[k/3*2]<=bridge.distance-bridge.road.half+.001,
      "exposed shoulder at bridge "+id);
  }
  console.log(total,"stable terrain heights, gradients and paving at four grid crossings");
}

// Change both the stream centre and the player's range. The near edge
// must remain welded, and shared vertices must keep their lighting too.
function verifyForestRidges() {
  const mesh = scene.getMeshByName("fengjie.ridges");
  const trees = scene.getMeshByName("fengjie.treeline");
  const ground = scene.getMeshByName("fengjie.terrain");
  assert.ok(mesh.material.hasTexture(ctx.landscape.crowns) && ctx.landscape.ground.hasTexture(ctx.landscape.crowns));
  assert.ok(trees.material.hasTexture(ctx.landscape.crowns));
  const quality = daylight.quality, saved = quality.viewDistance;
  const key = (x,z) => x+32768*z;
  const reference = new Map(), counts = [];
  let shared = 0;
  const start = {x:-6228,z:-385};
  for (const [distance,delta] of [["near",0],["medium",0],["far",0],["far",48],["far",384]]) {
    quality.viewDistance = distance;
    county.reset({x:start.x,z:start.z+delta});
    const triangles = mesh.getTotalIndices()/3;
    assert.ok(trees.isVisible && trees.position.equals(mesh.position));
    assert.ok(triangles+trees.getTotalIndices()/3 <= 52000 && mesh.subMeshes[0].indexCount===triangles*3);
    assert.equal(trees.subMeshes[0].indexCount,trees.getTotalIndices());
    if (!delta) counts.push(triangles);
    assert.ok(mesh.position.equals(ground.position));
    const p = mesh.getVerticesData("position"), n = mesh.getVerticesData("normal");
    const slopes = mesh.getVerticesData("color");
    const heights = new Map();
    const v = ground.getVerticesData("position"), normal = ground.getVerticesData("normal");
    const rim = new Map();
    const radius = v[v.length-3];
    for (let i=0;i<v.length;i+=3) {
      if (Math.max(Math.abs(v[i]),Math.abs(v[i+2]))===radius) rim.set(key(v[i],v[i+2]),i);
    }
    let joined = 0;
    for (let i=0;i<p.length;i+=3) {
      const u = p[i], w = p[i+2];
      assert.ok(Math.max(Math.abs(u),Math.abs(w))>=radius);
      const j = rim.get(key(u,w));
      if (j !== undefined) {
        assert.equal(p[i+1],v[j+1],"ridge seam height");
        assert.ok(Math.abs(n[i]-normal[j])<.00001 && Math.abs(n[i+2]-normal[j+2])<.00001,"ridge seam lighting");
        joined++;
      }
      const id = key(mesh.position.x+u,mesh.position.z+w);
      heights.set(key(u,w),p[i+1]);
      const s = i/3*4;
      const prev = reference.get(id);
      if (prev) {
        assert.ok(prev[0]===p[i+1] && prev[1]===n[i] && prev[2]===n[i+2], "moving ridge " + id);
        for (let h=0;h<4;h++) assert.equal(prev[h+3],slopes[s+h],"moving ridge lighting " + id);
        shared++;
      } else reference.set(id,[p[i+1],n[i],n[i+2],...slopes.subarray(s,s+4)]);
    }
    const line = trees.getVerticesData("position");
    for (let i=0;i<trees.getTotalIndices()/6;i++) {
      for (const j of [12*i,12*i+3]) {
        assert.equal(heights.get(key(line[j],line[j+2])),line[j+1],"detached ridge canopy");
        assert.ok(line[j+7]>line[j+1] && line[j+7]-line[j+1]<10, "invalid canopy height");
      }
    }
    assert.ok(joined===rim.size && joined>=64, "incomplete mountain seam");
  }
  assert.ok(counts[0]<counts[1] && counts[1]<counts[2] && shared>10000);
  quality.viewDistance = saved;
  county.reset(start);
  console.log(shared,"matching mountain samples, triangles per distance:",counts.join("/"));
}

// Terrain casts must agree with both halves of the visible grid. Testing
// just the interiors misses cracks on the shared diagonals and vertices.
function verifyTerrainContact() {
  const mesh = scene.getMeshByName("fengjie.terrain");
  const direction = { x: 0, y: -1, z: 0 };
  let total = 0, worst = 0;
  for (const [x, z] of [[-1497, -2479], [-1346, -606], [3251, 2537], [4055, -5181], [620, -390]]) {
    county.reset({ x, z });
    const pos = mesh.getVerticesData("position");
    let field;
    world.forEachCollider(c => {
      if (c.shapeType() === rapier.ShapeType.HeightField) field = c;
    });
    assert.ok(field);
    const grid = new Map();
    for (let i = 0; i < pos.length; i += 3) grid.set(pos[i] + pos[i+2] * 4096, pos[i+1]);
    const elevation = (x, z) => grid.get(x + 4096 * z);
    const check = (dx, dz, y) => {
      const origin = { x: mesh.position.x + dx, y: y + 3, z: mesh.position.z + dz };
      const hit = field.castRay(new rapier.Ray(origin, direction), 5, true);
      assert.ok(hit >= 0, "wheel missed grid at " + dx + ", " + dz);
      worst = Math.max(worst, Math.abs(3 - hit));
      total++;
    };
    for (let a = -96; a < 96; a += 3) for (let b = -96; b < 96; b += 3) {
      const nw = elevation(a, b), se = elevation(a+3, b+3);
      const diagonal = elevation(a+3, b) + elevation(a, b+3);
      check(a+1, b+1, (nw + diagonal) / 3);
      check(a+2, b+2, (se + diagonal) / 3);
      check(a+1.5, b+1.5, diagonal / 2);
      if (a > -96 && b > -96) check(a, b, nw);
    }
  }
  assert.ok(worst < .001);
  console.log(total, "terrain rays, maximum error", (worst*1000).toFixed(3), "mm");
}

function verifyHillStart() {
  const { road, s } = map.nearest(3251, 2537, 5);
  const p = road.at(s);
  assert.equal(road.name, "甘钦线");
  assert.ok(road.at(s + 25).y - road.at(s - 25).y > 6.4);
  county.reset(p);
  const idle = { ...gas, throttle: 0 };
  for (const car of CARS) {
    const vehicle = createVehicle(ctx, phys, onRoad(road, s, p.yaw), car);
    const tick = input => phys.step(1 / 60, dt => vehicle.update(dt, input));
    for (const sign of [1,-1]) {
      const start = onRoad(road, s, p.yaw + (sign === 1 ? 0 : Math.PI));
      vehicle.reset(start.position, start.yaw);
      for (let i = 0; i < 180; ++i) tick(idle);
      assert.ok(gap(start.position, vehicle.body.translation()) < .02, car.label + " rolled at spawn");
      assert.equal(vehicle.groundedWheels, 15);
      // A laden light truck will not reach 53 km/h in three seconds uphill.
      const target = car.id === "motorcycle" ? 43 : car.profile ? 36 : 53;
      const ticks = car.profile ? 720 : 180;
      for (let i = 0; i < ticks && vehicle.speedKmh() < target; ++i) tick(gas);
      assert.ok(vehicle.speedKmh() >= target, car.label + " could not pull away on a grade");
      const from = vehicle.body.translation();
      assert.ok(sign * (from.y - start.position.y) > .8, car.label + " did not follow the grade");
      for (let i = 0; i < 150 && vehicle.speedKmh() > .36; ++i) tick({ ...idle, brake: 1 });
      const stop = vehicle.body.translation();
      // Include 13% downhill gravity for the longer-stopping retro coupe.
      const maxStop = car.id === "retro-wedge" && sign < 0 ? 14 : 12;
      assert.ok(gap(stop, from) < maxStop && vehicle.speedKmh() < .4, car.label + " grade braking");
      for (let i = 0; i < 180; ++i) tick(idle);
      assert.ok(gap(stop, vehicle.body.translation()) < .02, car.label + " rolled after braking");
      assert.equal(vehicle.damage, 0);
    }
    vehicle.dispose();
  }
  console.log("All cars spawned, pulled away, stopped and held both ways on Ganqin Road");
}

function verifyDrive() {
  for (const car of CARS) {
    county.reset(spawn.position);
    const vehicle = createVehicle(ctx, phys, spawn, car);
    let remaining = Infinity;
    const limit = car.profile ? 60 * 55 : 1050;
    for (let tick = 0; tick < limit && remaining > 15; ++tick) {
      phys.step(1 / 60, dt => vehicle.update(dt, gas));
      const pos = vehicle.body.translation();
      const spot = map.nearest(pos.x, pos.z, 50);
      assert.equal(spot?.road.id, map.bridge.id);
      assert.ok(Math.abs(spot.distance - 2.25) < .6, "drift on the bridge");
      assert.ok(Math.abs(pos.y - spot.y - .52) < .22);
      if (tick > 30) assert.equal(vehicle.groundedWheels, 15);
      if (tick % 2 === 0) county.follow(pos, tick / 60);
      remaining = spot.s;
    }
    const minimum = car.profile ? car.gears.at(-1) * .62 : 190;
    assert.ok(remaining <= 15 && vehicle.speedKmh() > minimum, car.label + " blocked before the north bank");
    assert.equal(vehicle.damage, 0);
    vehicle.dispose();
  }
  console.log("All cars crossed the main span under power");
}

// Follow one-metre samples with normal throttle and steering. No
// constraint or position update after spawning.
function driveTurn(name, start, route, target = 5.1) {
  county.reset(start.position);
  const vehicle = createVehicle(ctx, phys, start, CARS[0]);
  const end = route.length - 8;
  let progress = 0;
  for (let tick = 0; tick < Math.max(1500, route.length * 16) && progress < end; tick++) {
    const p = vehicle.body.translation(), r = vehicle.body.rotation();
    const yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
    const limit = Math.min(end, progress + 13);
    for (let i = progress + 1; i <= limit; ++i) {
      if (gap(p, route[i]) < gap(p, route[progress])) progress = i;
    }
    const look = route[progress + 6];
    const delta = Math.atan2(look.x - p.x, look.z - p.z) - yaw;
    const error = target - vehicle.speedKmh() / 3.6;
    const input = {
      ...gas, throttle: Math.min(.42, Math.max(0, error * .28)),
      brake: Math.min(1, Math.max(0, -error * .24)),
      steer: Math.max(-1, Math.min(1, -Math.sin(delta) * 1.95)),
    };
    phys.step(1 / 60, dt => vehicle.update(dt, input));
    if (tick % 3 === 0) county.follow(p, tick / 60);
    if (tick > 30) assert.equal(vehicle.groundedWheels, 15, name);
    const contact = map.nearest(p.x, p.z, 3, p.y);
    assert.ok(contact && Math.abs(contact.y + .55 - p.y) < .55, "missed turn onto " + name + " at " + progress);
  }
  assert.equal(progress, end, name);
  assert.equal(vehicle.damage, 0, name);
  vehicle.dispose();
}

function verifyMeixiTurn() {
  const bridge = map.roads[175], road = map.roads[176];
  const join = bridge.at(bridge.length);
  assert.equal(join.y,72);
  assert.equal(bridge.half,6.5);
  // The river is offset from the deck midpoint. Sample both red ribs
  // at the springings, quarter points and crown in bridge-local metres.
  const structure = scene.getMeshByName("fengjie.梅溪河大桥");
  const far = structure.getLODLevels().find(l=>l.mesh)?.mesh;
  assert.ok(far && far.getTotalIndices()<structure.getTotalIndices(), "missing Meixi arch LOD");
  for (const mesh of [structure,far]) {
    const xyz = mesh.getVerticesData("position"), paint = mesh.getVerticesData("color");
    const levels = [-61.3,-17.3,-3.7,-17.3,-61.3];
    const ribs = levels.map(()=>new Set());
    for (let i=0;i<xyz.length/3;i++) {
      const x = xyz[3*i], y = xyz[3*i+1], s = xyz[3*i+2]+bridge.length/2;
      if (Math.abs(x)<bridge.half-.1) assert.ok(y<.06, "Meixi structure above asphalt");
      if (s>86 && s<361) assert.ok(structure.position.y+y>0, "pier in the Meixi channel");
      if (Math.abs(x)<2 || paint[4*i]<=2*Math.max(paint[4*i+1],paint[4*i+2])) continue;
      const j = Math.round((s-79.5)/72);
      if (j>=0 && j<levels.length && Math.abs(s-79.5-j*72)<4 && Math.abs(y-levels[j])<2) {
        ribs[j].add(Math.sign(x));
      }
    }
    ribs.forEach((sides,i)=>assert.equal(sides.size,2,"missing Meixi arch rib at " + (79.5+i*72)));
  }
  const at = d => d < 0 ? bridge.at(bridge.length + d) : road.at(d);
  assert.ok(gap(join, at(0)) < .001 && Math.abs(join.y - at(0).y) < .001);
  // The heading used to change by 109 degrees at a single vertex.
  const turn = (a, b) => Math.atan2(Math.sin(b.yaw-a.yaw), Math.cos(b.yaw-a.yaw));
  assert.ok(turn(join, at(34)) < -Math.PI/2, "missing bend onto Wuda Road");
  for (let d = 0; d <= 34; d++) {
    const angle = turn(at(d-1), at(d));
    assert.ok(angle > -.26 && angle < .04, "abrupt or reversed Meixi turn at " + d);
  }

  // Count asphalt intersections, including any duplicate junction disc.
  // Keep the probes off shared triangle edges and check tyre height too.
  const faces = [];
  for (const mesh of scene.meshes) {
    if (mesh.name !== "fengjie.street" || gap(mesh.position, join) > 300) continue;
    const xyz = mesh.getVerticesData("position"), indices = mesh.getIndices();
    const vertex = i => Vector3.FromArray(xyz, 3 * indices[i]).addInPlace(mesh.position);
    for (let i = 0; i < indices.length; i += 3) {
      const a = vertex(i);
      if (gap(a, join) < 48) faces.push([a, vertex(i+1), vertex(i+2)]);
    }
  }
  world.updateSceneQueries();
  for (const s of [79.5,223.5,367.5]) {
    const p = bridge.at(s);
    for (const w of [-7.6,7.6]) {
      const q = { x:p.x+w*Math.cos(p.yaw), y:p.y, z:p.z-w*Math.sin(p.yaw) };
      const hit = down(q,WHEEL_QUERY);
      assert.ok(hit && Math.abs(hit.timeOfImpact-2.797)<.01, "missing Meixi footway at " + s);
    }
  }
  const probe = (d, yaw) => {
    const p = at(d);
    for (const w of [-4.61, -1.73, 1.73, 4.61]) {
      const q = new Vector3(p.x + w*Math.cos(yaw), p.y, p.z - w*Math.sin(yaw));
      // With Babylon's default tolerance the adjacent triangle can
      // also be counted when a probe passes close to a shared edge.
      const ray = new Ray(q.add(Vector3.Up()), Vector3.Down(), 2, 0);
      const hits = faces.filter(face => ray.intersectsTriangle(...face));
      assert.equal(hits.length, 1, "Meixi asphalt gap or overlap at " + d + ", " + w);
      const hit = down(q, WHEEL_QUERY);
      assert.ok(hit && Math.abs(hit.timeOfImpact-2.94) < .08, "Meixi wheel contact at " + d + ", " + w);
    }
  };
  // Test within 2 cm of each side of the joint on the same tangent.
  for (const d of [-.02, .02]) probe(d, join.yaw);
  for (let d = -6.23; d < 30; d += .5) probe(d, at(d).yaw);
  const path = Array.from({ length: 111 }, (_, i) => at(i-42));
  driveTurn("Meixi to Wuda", onRoad(bridge, bridge.length-42, join.yaw), path, 6);
  driveTurn("Wuda to Meixi", onRoad(road, 68, at(68).yaw + Math.PI), path.reverse(), 6);
  console.log("Meixi bridge seam and both directions through the bend passed");
}

function verifyWestExit() {
  const [one, two, three] = [map.overpasses.find(r => r.name === "清水桥"), ...map.viaducts];
  assert.deepEqual(map.viaducts.map(r => r.name), ["二号桥", "三号桥"]);
  assert.deepEqual(two.viaduct.spans, [32,36,32,32,36,32]);
  assert.equal(two.viaduct.width, 21.85);
  for (const bridge of [two,three]) {
    const length = bridge.viaduct.spans.reduce((a,b) => a+b, 0);
    assert.ok(Math.abs(bridge.length - length) < .1);
    const mid = bridge.at(bridge.length / 2);
    const ground = map.ground(mid.x,mid.z,map.nearest(mid.x,mid.z,20));
    assert.ok(mid.y - ground > 8, bridge.name + " valley filled");
    assert.equal(onMap(map, mid, 1).road, bridge);
    for (let s = .5; s < bridge.length; s += 2) {
      const p = bridge.at(s);
      for (const side of [-1,1]) {
        const x = p.x + side * (bridge.half-.85) * Math.cos(p.yaw);
        const z = p.z - side * (bridge.half-.85) * Math.sin(p.yaw);
        const probe = new rapier.Ray({ x, y:p.y+2.2, z }, { x:0, y:-1, z:0 });
        assert.ok(!world.castRay(probe, 2.16, true, undefined, CAMERA_QUERY), "obstructed " + bridge.name + " at " + s);
      }
    }
  }
  // Continue across both abutments under tyre forces. The map jump uses
  // the same approach as a driver arriving from the Qingshui ramps.
  const line = [one];
  while (line.at(-1) !== three) {
    const last = line.at(-1).points.at(-1);
    const next = map.roads.find(r => r !== one && gap(last,r.points[0]) < .001);
    assert.ok(next && !line.includes(next) && line.length < 7);
    line.push(next);
  }
  line.push(map.roads.find(r => gap(r.points[0],three.points.at(-1)) < .001));
  for (const sign of [1,-1]) {
    const ordered = sign > 0 ? line : [...line].reverse();
    const start = ordered[0];
    const initial = sign > 0 ? 24 : start.length - 27;
    const heading = start.at(initial).yaw + (sign > 0 ? 0 : Math.PI);
    const path = [];
    for (const r of ordered) {
      for (let s = r === start ? initial : sign > 0 ? 0 : r.length;
        s >= 0 && s <= r.length; s += sign) path.push(r.at(s));
    }
    driveTurn("west exit " + sign, onRoad(start, initial, heading), path.slice(0,-25), 16);
  }
  console.log("West exit clearances and two 1 km drives over all three bridges passed");
}

function verifyQingshuiLayout(deck, lower) {
  // Approximate offsets in metres from the underpass, using the 25 m
  // scale bar. Keep some tolerance for the obscured edges of the ramps.
  const origin = deck.at(deck.crossing);
  const east = map.roads[206], west = map.roads[202];
  assert.ok(Math.abs(deck.at(0).x - deck.at(deck.length).x) < 6, "skewed Qingshui deck");
  assert.ok(Math.abs(Math.max(...east.points.map(p => p.x)) - origin.x - 55) < 3, "east ramp too narrow");
  assert.ok(Math.abs(Math.min(...west.points.map(p => p.z)) - origin.z + 87) < 3, "west loop misplaced");
  const fork = map.roads.filter(r => gap(r.points[0],east.points[0]) < .01 ||
    gap(r.points.at(-1),east.points[0]) < .01);
  assert.deepEqual(fork.map(r => r.id), [204,205,206], "shortcut through the planted bank");

  // The outer lane of Shicheng First Road shares asphalt with both
  // slip roads. A diverging grade here creates a step under one wheel.
  const street = map.roads[34];
  for (let s = 0; s < street.length; s += .5) {
    const p = street.at(s), w = street.half - .8;
    const hit = down({ x: p.x+w*Math.cos(p.yaw), y: p.y, z: p.z-w*Math.sin(p.yaw) }, WHEEL_QUERY, 2);
    assert.ok(hit && Math.abs(hit.timeOfImpact - 1.94) < .12, "uneven Qingshui fork at " + s);
  }

  // The girders are visual geometry. Check their clearance at both lane
  // edges as well as the centre, including the rising eastern approach.
  const mesh = scene.getMeshByName("fengjie." + deck.name);
  let minimum = Infinity;
  for (let s = lower.s - 16; s <= lower.s + 16; s += .5) {
    const p = lower.road.at(s);
    for (const w of [-lower.road.half, 0, lower.road.half]) {
      const start = new Vector3(p.x+w*Math.cos(p.yaw), p.y+.06, p.z-w*Math.sin(p.yaw));
      const hit = new Ray(start, Vector3.Up(), 12).intersectsMesh(mesh, false);
      if (hit.hit) minimum = Math.min(minimum,hit.distance);
    }
  }
  assert.ok(Number.isFinite(minimum) && minimum > 6.4, "Qingshui clearance " + minimum);
}

function verifyQingshuiMarkings(paint) {
  // The first right exit serves traffic heading towards the bridge.
  // The next one serves drivers coming back from the bridge.
  for (const [before, after, west, east, forwardExit] of [
    [31,196,201,204,true], [196,197,202,205,false],
  ]) {
    const a = map.roads[before], b = map.roads[after];
    const p = a.points.at(-1);
    assert.equal(gap(p,b.points[0]),0);
    const forward = paint.get(a).end, reverse = paint.get(b).start;
    assert.ok(forward.seam && reverse.seam, "missing continuous Qingshui carriageway");
    assert.deepEqual(forward.seam,reverse.seam,"unequal Qingshui cross-sections");
    const crossed = new Set();
    for (const [arm, road, exit] of [[forward,a,forwardExit],[reverse,b,!forwardExit]]) {
      assert.equal(arm.inset,0);
      assert.ok(arm.merge > 0 && arm.merge < road.length/2, "invalid merge length");
      assert.equal(arm.paint,exit ? 5 : 1, "only the right exit gets a branch arrow");
      assert.equal(arm.fork,exit);
      // A narrow ramp starts inside the trunk. The edge can be clear
      // for several metres before the branch actually crosses it.
      for (let d = 0; d < Math.min(35,road.length/2); d += .25) {
        const s = road === a ? road.length-d : d;
        const q = road.at(s);
        for (const sign of [-1,1]) {
          const w = sign * (road.half-.22);
          const x = q.x+w*Math.cos(q.yaw), z = q.z-w*Math.sin(q.yaw);
          const other = map.nearest(x,z,12,q.y,{road,s});
          if (!other || other.distance > other.road.half || Math.abs(other.y-q.y)>1) continue;
          if (other.road.id !== (sign < 0 ? west : east)) continue;
          crossed.add(other.road.id);
          assert.ok(d < arm.merge, "solid edge across ramp " + other.road.id + " at " + d);
        }
      }
    }
    assert.deepEqual(crossed,new Set([west,east]),"both ramps must cross their respective edges");
    const {nx,nz} = forward.seam;
    for (const [id,side] of [[west,-1],[east,1]]) {
      const ramp = map.roads[id];
      assert.equal(gap(p,ramp.points[0]),0);
      const q = ramp.at(12);
      assert.ok(side*((q.x-p.x)*nx+(q.z-p.z)*nz)>0, "ramp on wrong side " + id);
      assert.equal(ramp.oneWay,forwardExit ? -side : side, "reversed Qingshui ramp " + id);
      if (ramp.oneWay < 0) assert.equal(paint.get(ramp).start.paint,25,"yield and merge ahead on " + id);
    }
  }
  assert.equal(map.roads[207].oneWay,-1);
  assert.equal(map.roads[208].oneWay,1);

  // Along Shicheng First Road the western T allows both turns. At the
  // eastern fork only the approach from under the bridge can take 207.
  const plan = id => paint.get(map.roads[id]);
  assert.equal(plan(35).start.paint,3);
  assert.equal(plan(199).start.paint,5);
  assert.equal(plan(203).end.paint,30);
  assert.equal(plan(199).end.paint,3);
  assert.ok(plan(199).end.fork);
  for (const arm of [plan(34).start,plan(34).end,plan(200).start,
    plan(203).start,plan(206).start,plan(206).end]) {
    assert.equal(arm.paint,1,"through lane must not yield or suggest a U-turn");
  }
  for (const id of [201,202,204,205,207,208]) {
    const road = map.roads[id], reverse = road.oneWay < 0;
    const arm = reverse ? plan(id).start : plan(id).end;
    assert.equal(arm.paint,25,"single merge arrow and yield bars on ramp " + id);
    // Check both ends of the paint. On short ramp 208 the arrow tail
    // comes close to 207 while the yield bars have to clear road 34.
    for (const [distance, width] of [[.75,road.half-.24],[14.32,.19]]) {
      const offset = arm.inset + distance;
      const s = reverse ? offset : road.length-offset, p = road.at(s);
      for (const w of [-width,0,width]) {
        const x = p.x+w*Math.cos(p.yaw), z = p.z-w*Math.sin(p.yaw);
        const other = map.nearest(x,z,12,p.y,{road,s});
        assert.ok(!other || other.distance > other.road.half, "clipped marking on ramp " + id);
      }
    }
  }
}

function verifyMarkings() {
  const paint = planMarkings(map);
  assert.equal(paint.get(map.roads[171]).end.paint, 5, "straight and uphill exits");
  assert.equal(paint.get(map.roads[120]).end.paint, 1, "main road continues");
  assert.equal(paint.get(map.roads[172]).start.paint, 24, "uphill spur must yield");
  verifyQingshuiMarkings(paint);
  const approaches = [...paint.values()].flatMap(({ start, end }) => [start, end]);
  for (const deck of [...map.overpasses, ...map.viaducts]) {
    const { start, end } = paint.get(deck);
    assert.equal(start.paint + end.paint, 0, "crosswalk on a through deck");
    assert.ok(start.inset < 0 && end.inset < 0);
  }
  assert.equal(approaches.filter(a => a.paint >> 3 === 2).length, 11, "missing yield line at roundabout");
  assert.ok(approaches.filter(a => a.paint >> 3 === 1).length > 250);
  const byNode = new Map();
  for (const [road, { start, end }] of paint) {
    const room = road.length - Math.max(0, start.inset) - Math.max(0, end.inset);
    const space = start.paint && end.paint ? room/2 : room;
    const shared = room < 19 && [start,end].every(a => a.paint >= 8 && a.paint < 24);
    for (const a of [start, end]) {
      const { paint: code } = a;
      const p = a === start ? road.points[0] : road.points.at(-1);
      const id = p.x + "/" + p.z;
      if (!byNode.has(id)) byNode.set(id,[]);
      const outgoing = road.oneWay === (a === start ? 1 : -1);
      byNode.get(id).push({ road, code, outgoing });
      if (outgoing) assert.equal(code,0,"wrong-way paint on ramp " + road.id);
      else if (road.oneWay) assert.equal(code >> 3,3,"missing yield on ramp " + road.id);
      if (code & 7) assert.ok(space >= 14.8, "clipped arrow on " + road.name);
      if (code >> 3 === 3) assert.ok(space >= 4.65, "clipped yield marking on " + road.name);
      if (code < 8 || code >= 24) continue;
      assert.ok(space >= 5.25 && road.zone !== "hill", "unexpected crossing on " + road.name);
      // A cap based only on the turning angle used to put the outer
      // stripes of shallow Y junctions across the other branch.
      for (const d of [.54,2.17,3.8]) {
        const t = a.inset+d+(shared ? room/2-2.17 : 0);
        const s = a === start ? t : road.length-t;
        const centre = road.at(s), lo = road.at(s-2), hi = road.at(s+2);
        const yaw = Math.atan2(hi.x-lo.x,hi.z-lo.z);
        for (const w of [.48-road.half,0,road.half-.48]) {
          const x = centre.x+w*Math.cos(yaw), z = centre.z-w*Math.sin(yaw);
          const other = map.nearest(x,z,12,centre.y,{road,s});
          if (other && Math.abs(other.y-centre.y)<3) {
            assert.ok(other.distance >= other.road.half-.1, "overlapping zebra on road " + road.id);
          }
        }
      }
    }
  }
  for (const arms of byNode.values()) if (arms.length > 2) {
    for (const { road, code, outgoing } of arms) {
      if (road.zone !== "roundabout" && !outgoing) assert.ok(code, "unmarked approach on road " + road.id);
    }
  }
  assert.ok(paint.get(map.bridge).end.fork);
  assert.equal(paint.get(map.bridge).end.paint & 7, 6, "two divergent routes at the south bridgehead");
  // At Yueya Street the southbound branch is on the eastbound driver's right.
  const tee = map.roads.filter(r => r.name === "夔州路" &&
    [r.points[0], r.points.at(-1)].some(p => gap(p, { x: 567.3, z: -359 }) < .1));
  assert.equal(tee.length, 2);
  assert.equal(paint.get(tee.find(r => r.points[0].x < 560)).end.paint & 7, 5);
  assert.equal(paint.get(tee.find(r => r.points[0].x > 560)).start.paint & 7, 3);
  console.log(approaches.filter(a => a.paint).length, "marked approaches,",
    approaches.filter(a => a.paint & 7).length, "with direction arrows. Crossing clearance checked");
}

function verifyStructures() {
  const deck = map.overpasses.find(r => r.name === "政通桥");
  const p = deck.at(deck.length/2);
  assert.equal(deck.arch, 150);
  assert.ok(Math.abs(deck.length - 273.2) < .1);
  assert.equal(crossing(map, p), "deck");
  const bottom = onMap(map, p, 8, "land");
  const top = onMap(map, p, 8, "deck");
  assert.equal(top.road, deck);
  assert.equal(bottom.road.name, "海成路");
  assert.ok(top.arrival.position.y - bottom.arrival.position.y > 25);
  for (const { arrival, road } of [top, bottom]) {
    const { x, y, z } = county.arrive(arrival).position;
    const pavement = map.elevation(x, z, y);
    assert.ok(Math.abs(y - pavement - .55) < .03, "wrong floor for wheel or shadow");
    assert.equal(map.nearest(x, z, 80, y).road, road, "wrong recovery level");
    assert.ok(Math.abs(down({ x,y,z }, WHEEL_QUERY, 1).timeOfImpact - 1.49) < .05);
  }
  for (const sign of [-1,1]) {
    const s = sign > 0 ? 15 : deck.length - 15;
    const start = onRoad(deck, s, p.yaw + (sign < 0 ? Math.PI : 0));
    driveTurn("ZhengTong deck", start, Array.from({ length: 252 }, (_, k) => deck.at(s + sign*k)));
  }
  const arms = map.roads.filter(r => r.zone !== "bridge" && gap(r.points[0], p) < .5);
  assert.deepEqual(arms.map(r => r.name).sort(), ["海成路","海成路","海成支路","少陵支路"].sort());
  for (const exit of arms.slice(1)) {
    const start = onRoad(arms[0], 50, arms[0].at(50).yaw + Math.PI);
    const route = Array.from({ length: 109 }, (_, k) => k < 50 ? arms[0].at(50-k) : exit.at(k-50));
    driveTurn("under the arch to " + exit.name, start, route);
  }
  const west = map.overpasses.find(r => r.name === "清水桥");
  const cross = west.at(west.crossing);
  const local = map.nearest(cross.x, cross.z, 1, "land");
  assert.equal(local.road.name, "诗城一路");
  verifyQingshuiLayout(west, local);
  assert.ok(Math.abs(cross.y - local.y - 9) < .01);
  assert.equal(crossing(map, cross), "deck");
  for (const level of ["deck", "land"]) {
    const { arrival, road } = onMap(map, cross, 2, level);
    const { x, y, z } = county.arrive(arrival).position;
    assert.equal(road, level === "deck" ? west : local.road);
    assert.equal(map.nearest(x, z, 80, y).road, road);
    assert.ok(Math.abs(map.elevation(x, z, y) + .55 - y) < .03);
    assert.ok(Math.abs(down({ x,y,z }, WHEEL_QUERY, 1).timeOfImpact - 1.49) < .05);
  }
  for (const r of [west, local.road, ...map.roads.filter(r => r.name === "清水桥匝道")]) {
    for (const sign of [-1,1]) {
      const s = sign > 0 ? 8 : r.length - 8;
      const p = r.at(s), heading = p.yaw + (sign < 0 ? Math.PI : 0);
      const start = onRoad(r, s, heading);
      if (r.oneWay) {
        assert.ok(gap(start.position,p)<.001, "off-centre spawn on ramp " + r.id);
        assert.ok(Math.cos(start.yaw-p.yaw)*r.oneWay>.999, "wrong-way spawn on ramp " + r.id);
        // Deliberately stress the physical ribbon in both directions after
        // checking that normal gameplay always spawns in the legal direction.
        start.yaw = heading;
      }
      driveTurn(r.name + " " + r.id + "/" + sign, start,
        Array.from({ length: Math.floor(r.length) - 8 }, (_, k) => r.at(s + sign*k)));
    }
  }
  assert.equal(map.islands.length, 3);
  for (const island of map.islands) {
    const ring = map.roads.filter(r => r.zone === "roundabout" && r.name === island.name);
    assert.equal(ring.length, island.name === "明良街转盘" ? 3 : 4);
    assert.equal(onMap(map, island, 4).road.zone, "roundabout");
    assert.ok(down(island, CAMERA_QUERY, 2), "island has no raised kerb");
    const model = scene.meshes.find(m => m.name === "fengjie.island" && gap(m.position,island)<.01);
    const far = model.getLODLevels().find(l => l.mesh)?.mesh;
    assert.ok(far && far.getTotalIndices() < model.getTotalIndices()*.5, "missing garden LOD");
    // Test the whole carriageway, including the inner line and the
    // outside shoulder beneath each of the four Renhe walkways.
    const ray = new rapier.Ray({ x: 0, y: island.y+.06, z: 0 }, { x: 0, y: 1, z: 0 });
    for (let i=0; i<192; i++) {
      const a = i*Math.PI/96;
      for (const r of [.96,5.95,10.95]) {
        ray.origin.x = island.x+(island.radius+r)*Math.sin(a);
        ray.origin.z = island.z+(island.radius+r)*Math.cos(a);
        const hit = world.castRay(ray,8,true,undefined,CAMERA_QUERY);
        if (hit) {
          assert.ok(hit.timeOfImpact>5.5, "obstructed ring lane on "+island.name);
          assert.equal(island.name,"人和街转盘","unexpected footbridge coverage");
        }
      }
    }
    const lap = [];
    const entries = [];
    for (const r of ring) {
      if (island.name === "人和街转盘") {
        const mid = r.at(r.length/2);
        ray.origin.x = mid.x;
        ray.origin.z = mid.z;
        assert.ok(world.castRay(ray,8,true,undefined,CAMERA_QUERY), "missing walkway above arc "+r.id);
      }
      for (let s = 0; s < r.length; ++s) lap.push(r.at(s));
      const arms = map.roads.filter(a => a.zone !== "roundabout" &&
        Math.min(gap(a.points[0], r.points[0]), gap(a.points.at(-1), r.points[0])) < .01);
      assert.equal(arms.length, 1, "ring lacks a connected approach");
      const [road] = arms;
      const fromStart = gap(road.points[0], r.points[0]) < .01;
      const path = Array.from({ length: Math.min(36, Math.floor(road.length - 7)) },
        (_, i) => road.at(fromStart ? i : road.length - i));
      const q = path.at(-1);
      const start = onRoad(road, q.s, q.yaw + (fromStart ? Math.PI : 0));
      entries.push({ path, start });
    }
    driveTurn(island.name, onRoad(ring[0], 9, ring[0].at(9).yaw), lap.slice(9).concat(lap.slice(0,17)));
    for (const [i, r] of ring.entries()) {
      const { path, start } = entries[i];
      const arc = Array.from({ length: Math.ceil(r.length) }, (_, j) => r.at(j));
      const exit = entries[(i+1) % entries.length].path;
      driveTurn(island.name + " exit " + (i+1), start, [...path].reverse().concat(arc,exit));
    }
  }
  assert.equal(roadStarts(map).length, 18);
  for (const [name, id, s] of [
    ["盘山公路",120,3988.55],["清水桥西口",31,249.48],["滨江路白马段",67,1425],
  ]) {
    const {position, yaw} = namedStart(map,name).arrival;
    const spot = map.nearest(position.x,position.z);
    assert.equal(spot.road.id,id);
    assert.ok(Math.abs(spot.s-s)<1 && Math.cos(yaw-spot.yaw)>.99, name + " approach");
  }
  for (const [name, approach] of [["梅溪河大桥", "武大线"], ["九流子大桥", "甘钦线"]]) {
    const {position, yaw} = namedStart(map, name).arrival;
    const {road, s, yaw: heading} = map.nearest(position.x, position.z);
    assert.equal(road.name, approach);
    const remaining = Math.cos(heading-yaw) > 0 ? road.length-s : s;
    assert.ok(Math.abs(remaining-49) < .1, "must face " + name);
  }
  const scenery = namedStart(map, "奉利路 · 南岸江景").arrival;
  const bank = map.nearest(scenery.position.x, scenery.position.z, 12);
  assert.equal(bank.road.name, "奉利路");
  assert.ok(Math.cos(bank.yaw - scenery.yaw) < -.99, "must face Kuimen Bridge");
  assert.deepEqual(namedStart(map, "夔门长江大桥").arrival, spawn);
  for (const { arrival } of roadStarts(map)) {
    assert.equal(county.arrive(arrival), arrival);
    assert.ok(!down(arrival.position, CAMERA_QUERY, 1), "blocked landmark start");
  }
  console.log("Both bridge levels, exits, ramps, recovery and three full roundabout laps passed");
}

function verifyToll() {
  const r = map.toll;
  const { position, yaw } = namedStart(map, r.name).arrival;
  const start = map.nearest(position.x,position.z);
  assert.equal(start.road, r);
  assert.equal(map.warning(start,yaw,12), "收费站关闭");
  assert.equal(map.warning(start,yaw+Math.PI,12), "");
  const end = r.at(r.length);
  county.reset(position);
  assert.ok(scene.getMeshByName("fengjie.toll"));
  const dx = Math.sin(end.yaw), dz = Math.cos(end.yaw);
  // The full width of each bay has a drivable stop line and the same
  // continuous physical barrier, including the two outside ETC lanes.
  for (let u = -20; u <= 20; ++u) {
    const p = { x:end.x+u*dz, y:end.y+.53, z:end.z-u*dx };
    const hit = world.castRay(new rapier.Ray(p,{ x:dx,y:0,z:dz }), 8, true, undefined, CAMERA_QUERY);
    assert.ok(hit && Math.abs(hit.timeOfImpact-3.72)<.02, "toll closure at " + u);
    assert.ok(Math.abs(down(p,WHEEL_QUERY).timeOfImpact-3.47)<.02, "unlevel plaza at " + u);
    const pick = onMap(map, { x:p.x+13*dx,z:p.z+13*dz }, 1);
    assert.equal(pick.reason, "收费站关闭");
    assert.ok(gap(pick.arrival.position,end)>19);
  }
  for (const road of map.roads.slice(0,2)) {
    for (let s = 0; s <= 42; s+=2) {
      const p = road.at(s);
      for (const side of [-1,0,1]) {
        const u = side*(road.half-.9);
        assert.ok(!down({ x:p.x+u*Math.cos(p.yaw), y:p.y, z:p.z-u*Math.sin(p.yaw) }, CAMERA_QUERY, 2),
          road.name + " obstructed by toll plaza at " + s);
      }
    }
  }
  console.log("Seven closed toll lanes, map recovery and both open approaches passed");
}

function verifyTurns() {
  const bridge = map.bridge;
  for (const [north, name] of [[true, "诗城路"], [true, "滨江路"], [false, "奉利路"], [false, "甘钦线"]]) {
    const junction = bridge.at(north ? 0 : bridge.length);
    const road = map.roads.find(r => r.name === name &&
      Math.min(gap(junction, r.at(0)), gap(junction, r.at(r.length))) < .01);
    assert.ok(road, "missing exit " + name);
    const forward = gap(junction, road.at(0)) < .01;
    const start = onRoad(bridge, north ? 45 : bridge.length - 45, north ? Math.PI : 0);
    const route = [];
    for (let m = 45; m >= 0; m--) route.push(bridge.at(north ? m : bridge.length - m));
    for (let m = 1; m <= 56; m++) route.push(road.at(forward ? m : road.length - m));
    driveTurn(name, start, route);
  }
  console.log("Both turns at both ends of Kuimen Bridge are driveable");

  // The tight bend on the south bank once lifted the inner wheels.
  // Exercise it downhill and uphill, starting on the appropriate side.
  const bend = map.nearest(4334, 2877, 5);
  assert.equal(bend?.road.zone, "hill");
  for (const direction of [1, -1]) {
    const route = Array.from({ length: 102 }, (_, i) => bend.road.at(bend.s + (i - 46) * direction));
    const start = onRoad(bend.road, route[0].s, route[0].yaw + (direction < 0 ? Math.PI : 0));
    driveTurn("south bank hairpin", start, route);
  }
  console.log("South bank hairpin is driveable both ways");
}

function verifyTravel() {
  for (const p of map.places) assert.deepEqual(namedStart(map, p.name).arrival, atPlace(map, p));
  for (const p of roadStarts(map)) assert.deepEqual(namedStart(map, p.name).arrival, p.arrival);
  assert.equal(namedStart(map, "清水桥").level, "deck");
  assert.equal(namedStart(map, " 清水桥下 ").level, "land");
  assert.equal(namedStart(map, "政通桥上").level, "deck");
  assert.equal(namedStart(map, "0,123,0"), undefined);
  assert.equal(namedStart(map, null), undefined);
  const locations = [
    [620, -390], [690, 235], [-340, -1550], [-3690, -603], [2680, 95],
    [1750, -425], [5510, -4630], [8400, -2550], [1000, -220], [-6420, -520],
    [334, -318], [-6359, -483], [537, 349], [1544, 993], [1980, -55],
  ];
  for (const [x, z] of locations) {
    const p = map.nearest(x, z);
    assert.ok(p.distance < 130);
    const { position, yaw } = onRoad(p.road, p.s, p.yaw);
    county.reset(position);
    assert.ok(Math.cos(onRoad(p.road, p.s, yaw + Math.PI).yaw - yaw) < -.99, "lost reverse heading");
    for (const road of map.roads) {
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i], b = road.points[i + 1];
        if (gap(a, p) > 145) continue;
        for (let s = a.s; s < b.s; s += 3) {
          const q = road.at(s);
          for (const offset of [-1.5, 0, 1.5]) {
            const test = { x: q.x + offset * Math.cos(q.yaw), y: q.y, z: q.z - offset * Math.sin(q.yaw) };
            assert.ok(!down(test, CAMERA_QUERY, 2), "blocked road " + road.id + " at " + s);
            assert.ok(down(test, WHEEL_QUERY), "missing road " + road.id);
          }
          if (gap(q, p) > 46 || road.zone === "bridge") continue;
          for (const offset of [road.half - .6, .6 - road.half]) {
            const edge = { x: q.x + offset * Math.cos(q.yaw), y: q.y, z: q.z - offset * Math.sin(q.yaw) };
            const hit = down(edge, WHEEL_QUERY);
            assert.ok(hit && Math.abs(hit.timeOfImpact - 2.94) < .16, "uneven shoulder on road " + road.id);
          }
        }
      }
    }
  }
  console.log(locations.length, "map jumps with clear roads and shoulders");
}

function verifyRespawn() {
  const pick = (x, z) => onMap(map, { x, z }, 6);
  assert.equal(pick(8600, -7450), undefined);
  assert.equal(pick(2200, -200).reason, "水边");
  assert.equal(pick(-1438, -2433).reason, "陡坡");
  const bridge = onMap(map, spawn.position, 6);
  assert.equal(bridge.road, map.bridge);
  assert.equal(bridge.arrival.fallback, undefined);
  const x = map.gate.x - 7, z = map.gate.z + 39;
  const { arrival } = pick(x, z);
  assert.ok(arrival.fallback);
  assert.equal(county.arrive(arrival), arrival, "could not select open ground");
  assert.equal(gap(arrival.position, { x, z }), 0);
  const vehicle = createVehicle(ctx, phys, arrival, CARS[2]);
  for (let t = 0; t < 55; t++) phys.step(1 / 60, dt => vehicle.update(dt, { ...gas, throttle: 0 }));
  assert.equal(vehicle.groundedWheels, 15);
  assert.equal(vehicle.damage, 0);
  vehicle.dispose();
  // A wall at the same location should send the player to the approach
  // road, even though the height field and map marker haven't changed.
  const block = world.createCollider(rapier.ColliderDesc.cuboid(2, 1, 2)
    .setTranslation(x, arrival.position.y, z));
  assert.equal(county.arrive(arrival), arrival.fallback, "spawned inside an obstacle");
  world.removeCollider(block, false);
  console.log("Map selection respects dry land, slopes, obstacles and bridge decks");
}

function verifyRails() {
  const origin = { x: -1497.24, z: -2479.29 };
  const p = map.nearest(origin.x, origin.z, 10);
  const yaw = Math.atan2(origin.x - p.x, origin.z - p.z);
  const start = {
    position: spawn.position.clone().set(p.x + 1.6 * Math.sin(yaw), p.y + .55, p.z + 1.6 * Math.cos(yaw)), yaw,
  };
  const panels = () => scene.meshes.filter(m => m.name === "guard.panel" && m.isEnabled());
  const broken = () => scene.meshes.filter(m => m.name === "guard.broken");
  const neutral = { ...gas, throttle: 0 };
  for (const speed of [8, 60]) {
    county.reset(p);
    settleAt(p);
    const n = panels().length;
    const target = panels().find(m => gap(m.position, origin) < .1);
    assert.ok(target, "missing outside guardrail on the mountain road");
    const vehicle = createVehicle(ctx, phys, start, CARS[0]);
    const tick = () => phys.step(1 / 60, dt => vehicle.update(dt, neutral));
    for (let i = 0; i < 30; i++) tick();
    vehicle.body.setLinvel({ x: Math.sin(start.yaw) * speed / 3.6, y: 0, z: Math.cos(start.yaw) * speed / 3.6 }, true);
    let contact = false;
    for (let i = 0; i < 100; i++) {
      tick();
      if (vehicle.takeImpact()?.loose) contact = true;
    }
    assert.ok(contact, "car did not touch the rail");
    if (speed === 8) {
      assert.ok(vehicle.speedKmh() < 1 && gap(target.position, origin) < .1);
      assert.equal(panels().length, n, "light contact tore a rail loose");
    } else {
      assert.ok(!target.isEnabled());
      assert.equal(broken().length, 2, "adjacent panels should remain anchored");
      assert.ok(broken().every(m => gap(m.position, origin) > .15));
    }
    vehicle.dispose();
    county.follow(spawn.position, 5);
    county.follow(p, 10);
    settleAt(p);
    assert.equal(panels().length, speed === 8 ? n : n - 1, "rail state lost when streaming");
    county.reset(p);
    assert.equal(panels().length, n);
    assert.equal(broken().length, 0);
  }
  console.log("Guardrails stop a light impact, break on hard impact and recover on reset");
}

// Visit from opposite sides of the county. The same seed must rebuild the
// same visible blocks, independent of the order in which they were loaded.
function verifyHouses() {
  const inspect = (g, outline = false) => {
    const m = g.mesh(scene, "house-test", ctx.landscape.road);
    const positions = m.getVerticesData("position"), uv = m.getVerticesData("uv");
    assert.ok(positions.every(Number.isFinite) && uv.every(Number.isFinite));
    assert.equal(uv.length, 2 * m.getTotalVertices());
    const u = uv.filter((_, i) => i%2 === 0);
    assert.ok(u.some(v => v < -11), "lost window grid");
    if (!outline) assert.ok(u.filter(v => v > 0).length >= 8, "lost shop signs");
    const top = m.getBoundingInfo().boundingBox.maximum.y;
    const triangles = m.getTotalIndices()/3;
    m.dispose();
    return { top, triangles };
  };
  for (const quarter of ["lane", "avenue", "river", "baima"]) {
    for (let id = 0; id < 16; ++id) {
      const close = inspect(shopHouse(quarter,id,true,0));
      const medium = inspect(shopHouse(quarter,id,true,1));
      const high = inspect(shopHouse(quarter,id,true,2));
      assert.ok(close.triangles < medium.triangles && medium.triangles < high.triangles);
      assert.ok(Math.abs(close.top-medium.top)<.01 && Math.abs(close.top-high.top)<.01);
      const mid = inspect(shopHouse(quarter,id,false));
      const outline = new Building();
      houseOutline(outline,quarter,id);
      const far = inspect(outline,true);
      assert.ok(Math.abs(far.top-homeHeight(quarter,id)) < .01, "distant roof changed floors");
      assert.ok(Math.abs(mid.top-close.top) < .01, "roof jumped at shop LOD");
      if (quarter==="baima") assert.ok(close.top>9 && close.top<16, "oversized Baima shop house");
      assert.ok(far.triangles <= (quarter==="baima" ? 14 : 10) && mid.triangles < close.triangles,
        "expensive distant house");
    }
  }
  // Even a completely flat, buildable main road needs openings. Leave at
  // least one of the four bays free on each side, and keep shops contiguous.
  const road = { name:"夔州路", at: z => ({x:0,z,yaw:0}) };
  const block = { road, center:road.at(28), origin:0, span:56, half:8, riverside:false };
  let retail = 0;
  for (let i=0;i<64;i++) {
    const shops = shopFronts(block,i,500236,()=>true,{allows:()=>true});
    for (const side of [-1,1]) {
      const bins = shops.filter(p=>p.side===side).map(p=>p.bin);
      if (!bins.length) continue;
      assert.ok(bins.length===2 || bins.length===3);
      assert.equal(Math.max(...bins)-Math.min(...bins),bins.length-1);
      retail += bins.length;
    }
  }
  assert.ok(retail>128 && retail<384, "unexpected retail coverage");
  // Compare one square kilometre of the old town with the west bank.
  // Expand each footprint by two metres on all sides, including at seams.
  const sample = (size, left, top) => {
    const homes = [], expanded = [], groups = new Map();
    const clear = { allows: () => true };
    for (let i=Math.floor(left/size);i*size<left+1000;i++) for (let j=Math.floor(top/size);j*size<top+1000;j++) {
      for (const home of apartmentLots(map,i,j,size)) {
        const { x,z,w,d,yaw,estate } = home;
        if (x<left || x>=left+1000 || z<top || z>=top+1000) continue;
        assert.ok(!openSpace(x,z) && insideHome(map,x,z));
        for (const dx of [-w/2,w/2]) for (const dz of [-d/2,d/2]) {
          const corner = move(home,dx,dz);
          assert.ok(!openSpace(corner.x,corner.z), "apartment corner in a park or school");
          assert.ok(insideHome(map,corner.x,corner.z), "footprint crosses a compound boundary");
        }
        const p = map.nearest(x,z,225,"land");
        const angle = p.yaw-yaw;
        const reach = (w*Math.abs(Math.cos(angle))+d*Math.abs(Math.sin(angle)))/2;
        assert.ok(p.distance-p.road.half-reach>=18, "apartment too close to a shopfront");
        const setback = { ...home, w:w+4, d:d+4 };
        assert.ok(available(setback,clear,expanded), "insufficient clearance between homes");
        expanded.push(setback);
        if (!groups.has(estate)) groups.set(estate,[]);
        groups.get(estate).push(home);
        homes.push(home);
      }
    }
    let clustered = 0;
    for (const row of groups.values()) {
      const [first] = row;
      const storeys = row.map(p=>p.floors);
      assert.ok(Math.max(...storeys)-Math.min(...storeys)<=3);
      assert.ok(row.every(p=>p.style===first.style && p.tall===first.tall && Math.abs(Math.sin(p.yaw-first.yaw))<1e-6));
      if (row.length>=3) clustered += row.length;
    }
    assert.ok(clustered > .65*homes.length, "too many isolated residences");
    return homes.sort((a,b)=>a.x-b.x || a.z-b.z);
  };
  const blocks = sample(180,-700,-650), west = sample(180,-4350,-1100);
  assert.deepEqual(sample(144,-700,-650),blocks, "layout changed between forest and skyline tiles");
  const area = blocks.reduce((total,p)=>total+p.w*p.d,0);
  assert.ok(area>75000 && area<115000, "unexpected old town coverage");
  assert.ok(blocks.filter(p=>!p.tall && p.w>=28).length>.7*blocks.length);
  assert.ok(west.filter(p=>p.tall).length>.6*west.length);
  // Sample the upper and lower roads independently of the zoning predicate.
  // The village can occupy either terrace, never the quay below Binjiang.
  const east = [];
  for (let i=11;i<34;i++) for (let j=-21;j< -4;j++) {
    for (const h of apartmentLots(map,i,j,180)) {
      if (h.x<2100 || h.z> -785) continue;
      const { road } = map.nearest(h.x,h.z,225,"land");
      if (!["滨江路","夔州东路"].includes(road.name)) continue;
      assert.ok(!h.tall && h.floors>=2 && h.floors<=4 && h.w<=18, "urban block on the Baima hillside");
      assert.ok(insideHome(map,h.x,h.z) && h.footing<7.5, "bad hillside foundation");
      east.push(h);
    }
  }
  assert.ok(east.length>80 && east.filter(h=>h.floors<=3).length>.85*east.length);
  console.log(east.length,"low-rise houses along Baima");
  console.log("64 shop houses across all presets, homes per km² in Yongan",blocks.length,
    "covering",Math.round(area),"m², in Zhuyi",west.length);
}

function settleAt(p) {
  // Only contacts and the immediate view must be ready in the first frame.
  // Drain the same production queue before comparing the entire view.
  let turns = 0;
  while (county.stream.pending) {
    const before = county.stream.pending;
    county.follow(p, ++turns / 60);
    const drained = before - county.stream.pending;
    assert.ok(drained >= 1 && drained <= 4, "stream queue stalled or unbounded");
    assert.ok(turns < 450);
  }
  world.updateSceneQueries();
}

async function verifyStreaming() {
  const village = map.roads[190].at(715);
  const verge = map.roads[182].at(350);
  const estate = map.roads[15].at(65);
  const baima = map.roads[67].at(1450);
  const places = [{ x: 620, z: -390 }, { x: -1497, z: -2479 }, { x: 4350, z: 2855 },
    verge, village, estate, baima, spawn.position];
  const marks = new Map(), sizes = new Map();
  for (let round = 0; round < 3; ++round) {
    for (const p of round === 1 ? [...places].reverse() : places) {
      county.reset(p);
      settleAt(p);
      const visible = scene.meshes.filter(m => m.isEnabled() && m.isVisible &&
        /^(county\.|roadside\.|guard\.panel|fengjie\.(apartments|grove))/.test(m.name));
      assert.ok(!visible.some(m => /^roadside\.(relic|clock|platform)|^county\.(cinema|hall|lost-floor|hotel|mill)/.test(m.name)),
        "legacy roadside set in Fengjie");
      if (p === verge) {
        for (const plant of ["meadow-grass", "sapling", "tree"]) {
          assert.ok(visible.some(m => m.name.startsWith("roadside." + plant + ".proto.")),
            "missing " + plant + " on the open verge at Fengli Road");
        }
      }
      if (p === village) {
        const homes = visible.filter(m => /^roadside\.(kouqian|hefeng)\./.test(m.name));
        assert.ok(homes.length, "no village houses");
        for (const m of homes) {
          const { x, y, z } = m.position;
          const probe = new rapier.Ray({ x, y: y + 12, z }, { x: 0, y: -1, z: 0 });
          assert.ok(world.castRay(probe, 10, true, undefined, CAMERA_QUERY), m.name + " missing roof collider");
        }
      }
      if (p === baima) {
        const shops = visible.filter(m=>m.name.startsWith("county.shop."));
        assert.ok(shops.length && shops.every(m=>m.name.startsWith("county.shop.baima")),
          "high-rise street scene in Baima");
        assert.ok(!visible.some(m=>m.name.startsWith("county.gate.")), "apartment gate in the village");
      }
      if (p === estate) {
        const gates = visible.filter(m=>m.name.startsWith("county.gate.") && gap(p,m.position)<85);
        assert.ok(gates.length, "missing west bank compound entrance");
        for (const gate of gates) {
          const entry = { x:gate.position.x, z:gate.position.z, yaw:gate.rotation.y };
          const solid = (side,depth) => {
            const q = move(entry,side,depth);
            return down({...q,y:map.elevation(q.x,q.z)},CAMERA_QUERY,2);
          };
          for (const x of [-3.7,3.7]) assert.ok(solid(x,0), "missing entrance pier collider");
          for (const x of [-2,0,2]) for (let z=-7;z<=5;z++) assert.ok(!solid(x,z), "blocked entrance");
        }
      }
      if (p === places[0]) {
        assert.ok(visible.some(m => m.name.startsWith("county.shop.avenue")), "no Kuizhou Road storefronts");
        assert.ok(!visible.some(m => /^county\.(shed|ruin)/.test(m.name)));
      }
      const signature = visible.map(m => {
        const xyz = m.getVerticesData("position");
        return [m.name, ...m.position.asArray(), ...m.rotation.asArray(), ...m.scaling.asArray(),
          xyz.length, xyz[0], xyz.at(-1)].join("/");
      }).sort();
      if (round === 0) marks.set(p, signature);
      else assert.deepEqual(signature, marks.get(p), "different scenery on return at x=" + p.x);
      if (round === 1) sizes.set(p, counts());
      if (round === 2) assert.deepEqual(counts(), sizes.get(p), "streaming resources grew at x=" + p.x);
      if (p === spawn.position) {
        assert.ok(!visible.some(m => /^(roadside\.|county\.shop|guard\.panel)/.test(m.name)));
        assert.ok(world.colliders.len() < 60, "distant contacts were not released");
      }
      await new Promise(resolve => setTimeout(resolve, 2));
    }
  }
  console.log("Seeded scenery repeats on return and live resource counts remain stable");
}

function verifyShipping() {
  const lane = shippingLane();
  const piers = [-230,230].map(offset => map.bridge.at(map.bridge.length/2+offset));
  const start = lane.position(0);
  assert.deepEqual(lane.position(lane.length), start, "open shipping circuit");
  // A 36 m radius encloses even the largest hull, including its bow.
  // Two consecutive centres are at most 4 m apart.
  for (let s=0;s<lane.length;s+=4) {
    const p = lane.position(s);
    assert.ok(Number.isFinite(p.yaw) && map.shore(p.x,p.z)<-39, "ship grounding at " + s);
    for (const pier of piers) assert.ok(gap(p,pier)>57, "ship crossing a pier at " + s);
  }
  console.log("Shipping circuit clears the banks and both Kuimen pylons");
}

// Rebuilding a scene must not move any of the cracks. The road tile
// stores signed slopes; a biased mean would tip the distant reflections.
function verifyMaterials() {
  const { size, pixels } = aggregatePixels();
  assert.equal(pixels.length, size*size*4);
  assert.deepEqual(pixels,aggregatePixels().pixels);
  for (const channel of [0,1]) {
    let sum = 0;
    for (let i=channel; i<pixels.length; i+=4) sum += pixels[i];
    assert.ok(Math.abs(sum/(size*size)-128)<1, "biased road normal");
  }
  // Both sides of the road seam sample the same soil atlas. Wrapped
  // slopes must have no preferred direction on distant mip levels.
  const soil = soilPixels();
  assert.equal(soil.pixels.length,4*soil.size**2);
  assert.deepEqual(soil.pixels,soilPixels().pixels);
  const mean = [0,0,0,0];
  for (let i=0;i<soil.pixels.length;i++) mean[i%4]+=soil.pixels[i]/soil.size**2;
  assert.ok(Math.abs(mean[0]-128)<1 && Math.abs(mean[1]-128)<1, "biased soil normal");
  assert.ok(mean[2]>0 && mean[2]<255 && mean[3]>0 && mean[3]<255, "missing relief or minerals");
  const tile = scene.getTextureByName("fengjie.soil");
  assert.ok(tile && ctx.landscape.road.hasTexture(tile) && ctx.landscape.ground.hasTexture(tile));

  // Compare the moving river mask to a cold rebuild at the same position.
  // Include diagonal slides and teleports larger than the entire window.
  const before = scene.textures.length;
  const material = new ShaderMaterial("shoal-test",scene,{});
  const shelf = shoals(scene,material,map);
  const texture = scene.textures.at(-1);
  assert.equal(texture.name,"river.bankDistance");
  let mask;
  const update = texture.update.bind(texture);
  texture.update = bytes => { mask = bytes; update(bytes); };
  const near = map.bridge.at(map.bridge.length*.5);
  const x = Math.round(near.x/48)*48, z = Math.round(near.z/48)*48;
  const sample = (u,v) => shelf(x+u*48,z+v*48);
  for (const [u,v] of [[0,0],[1,0],[2,-1],[-2,2],[0,0]]) {
    sample(u,v);
    const shifted = mask.slice();
    sample(100,-100);
    sample(u,v);
    assert.deepEqual(shifted,mask,"river mask moves when the origin changes");
  }
  assert.ok(mask.includes(0) && mask.includes(255),"test must cover both open water and dry land");
  material.dispose();
  assert.equal(scene.textures.length,before);
  console.log("Stable road grain and shoreline across terrain snaps and teleports");
}

// Exercise the actual street sections and their disposal. Reflections
// must follow the live lamps even when the driver jumps across the map.
function verifyLighting() {
  const { lamps } = ctx.landscape;
  const { quality } = daylight;
  const saved = quality.preset;
  const street = map.roads[50].at(130);
  const targets = scene.customRenderTargets.length, cameras=scene.cameras.length;
  const eye=new FreeCamera("streetTest",new Vector3(street.x,street.y+1.7,street.z),scene);
  scene.activeCamera=eye;
  eye.getViewMatrix(true);
  daylight.weather = "rain";
  quality.preset = "quality";
  daylight.update(3);
  county.reset(street);
  settleAt(street);
  assert.ok(lamps.points[3] > 0, "missing street lighting");
  let last = 0;
  for (let i = 0; i < lamps.points.length && lamps.points[i+3]; i += 4) {
    const [x, y, z, weight] = lamps.points.slice(i,i+4);
    const distance = gap(street, { x, z });
    assert.ok(distance >= last && distance <= 112 && weight <= 1 && Number.isFinite(y));
    last = distance;
  }
  for (const preset of ["quality", "balanced", "quality", "performance"]) {
    quality.preset = preset;
    daylight.update(3);
    lamps.update(street);
    const high = preset === "quality";
    assert.equal(lamps.points.some(Boolean), high, "wet pavement preset");
    for (let frame = 0; frame < 2; frame++) {
      scene.onBeforeRenderObservable.notifyObservers(scene);
      assert.equal(scene.customRenderTargets.length, targets + (high ? 2 : 0), "river and road reflection count");
    }
  }
  quality.preset = "quality";
  for (const weather of ["rain","clear","rain","mist"]) {
    daylight.weather=weather;
    scene.onBeforeRenderObservable.notifyObservers(scene);
    const extra=Number(weather==="rain");
    assert.equal(scene.customRenderTargets.length,targets+1+extra);
    assert.equal(scene.cameras.length,cameras+1+extra);
  }
  eye.dispose();
  assert.equal(scene.cameras.length,cameras);
  county.reset(spawn.position);
  settleAt(spawn.position);
  lamps.update(street);
  assert.ok(!lamps.points.some(Boolean), "a removed street still reflects its lamps");
  quality.preset = saved;
  daylight.weather = "clear";
  daylight.update(0);
  scene.onBeforeRenderObservable.notifyObservers(scene);
  assert.equal(scene.customRenderTargets.length,targets);
  console.log("River reflections switch cleanly and wet street lights unload after travel");
}

// Load scenery along the entire network. A 44 m lookahead stays within
// the 96 m terrain patch even at the 24 m snap boundary.
async function verifyAllRoads() {
  let loaded = 0, sections = 0;
  for (const road of map.roads) {
    // Sweep the car's height across the carriageway, excluding the kerbs.
    const shape = new rapier.Cuboid(road.half - .72, .89, .68);
    for (let s = 0; s < road.length; s += 88) {
      county.follow(road.at(s + 44), loaded * 6);
      world.updateSceneQueries();
      for (let t = s; t < Math.min(s + 88, road.length); t += 1.25) {
        const p = road.at(t);
        const rotation = { x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) };
        const obstacle = world.intersectionWithShape(
          { x: p.x, y: p.y + .96, z: p.z }, rotation, shape, undefined, CAMERA_QUERY,
        );
        assert.ok(!obstacle, "obstructed road " + road.id + " at " + t);
        for (const offset of [0, road.half - .8, .8 - road.half]) {
          const x = p.x + offset * Math.cos(p.yaw), z = p.z - offset * Math.sin(p.yaw);
          const hit = down({ x, y: p.y, z }, WHEEL_QUERY, 2);
          assert.ok(hit && Math.abs(hit.timeOfImpact - 1.94) <= .12, "surface error on " + road.id + " at " + t);
        }
        sections++;
      }
      // Let Babylon release disposed meshes between batches, as it would
      // between animation frames in the browser.
      if (++loaded % 8 === 0) await new Promise(resolve => setTimeout(resolve, 4));
    }
  }
  console.log(loaded, "streamed areas,", sections, "clear cross sections");
}

function verifyPlaces() {
  assert.equal(map.places.length, 18);
  for (const place of map.places) {
    const start = atPlace(map, place);
    county.reset(start.position);
    const { x, z } = start.position;
    assert.ok(map.nearest(x, z, place.access.road.half), place.name + " off the road");
    if (["countyHall","primary","experimental","hotel","yangyang"].includes(place.kind)) {
      const model = scene.getMeshByName("fengjie." + place.kind);
      const far = scene.getMeshByName(model.name + ".far");
      assert.ok(far && far.getTotalIndices()<model.getTotalIndices(), place.name+" missing LOD");
      if (place.kind!=="countyHall") {
        assert.equal(far.material,model.material);
        assert.ok(far.getVerticesData("uv").some((v,i) => i%2===0 && v>0), place.name+" lost its distant sign");
      }
      assert.ok(model.getVerticesData("uv").some((v,i) => i%2===0 && v>0), place.name+" missing sign");
      assert.ok(Number.isFinite(start.viewYaw) && !down(start.position,CAMERA_QUERY,1));
      const camera = new FollowCamera(scene,phys);
      camera.reset(start.viewYaw);
      const q = Quaternion.RotationYawPitchRoll(start.yaw,0,0);
      camera.update(0,start.position,q,{x:0,z:0});
      assert.equal(camera.camera.rotation.y,start.viewYaw);
      for (let i=0;i<60;i++) camera.update(1/60,start.position,q,{x:2,z:0});
      assert.ok(Math.cos(camera.camera.rotation.y-start.yaw)>.999);
      camera.camera.dispose();
    }
    if (place.kind === "gate") {
      const floor = map.elevation(place.x, place.z);
      for (const across of [-2.2, -1.7, -.8, 0, .8, 1.7, 2.2]) {
        const point = { x: place.x + Math.cos(start.yaw)*across, y: floor + 1,
          z: place.z - Math.sin(start.yaw)*across };
        const hit = world.castRay(new rapier.Ray(point, { x: 0, y: 1, z: 0 }), 7, true, undefined, CAMERA_QUERY);
        const expected = 2.48 + Math.sqrt(2.4**2 - across**2);
        assert.ok(hit && Math.abs(hit.timeOfImpact + 1 - expected) < .035, "gate soffit " + across);
      }
    }
    if (place.kind === "school" || place.kind === "station") {
      const site = map.sites.find(s => s.kind === place.kind);
      const mesh = scene.getMeshByName("fengjie." + place.kind);
      const outer = scene.getMeshByName(mesh.name + ".far");
      assert.ok(outer && outer.getTotalIndices() < mesh.getTotalIndices(), "missing entrance LOD");
      const high = mesh.getBoundingInfo().boundingBox.maximum.y;
      assert.equal(outer.getBoundingInfo().boundingBox.maximum.y, high);
      // Check the centre of the main slab and the raised stair tower
      // independently. Both buildings have a low, drive-up canopy.
      const spans = place.kind === "school" ? [[0,5,18.61],[-10.87,0,high]] : [[0,5,high]];
      const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
      for (const [u,v,top] of spans) {
        const ray = new rapier.Ray({ x: site.x+v*s+u*c, y: map.elevation(site.x,site.z)+top+1,
          z: site.z+v*c-u*s }, { x: 0, y: -1, z: 0 });
        const hit = world.castRay(ray, 2, true, undefined, CAMERA_QUERY);
        assert.ok(hit && Math.abs(hit.timeOfImpact-1) < .002, "wrong roof height at " + place.name);
      }
    }
    if (place.kind === "gate" || place.kind === "square") {
      // The car faces across the street. Tree crowns and shop awnings can
      // obscure the view even when the physical camera probe misses them.
      const view = start.position.clone();
      for (const mesh of scene.meshes) {
        if (!mesh.name.startsWith("county.") || !mesh.isVisible || !mesh.isEnabled()) continue;
        mesh.computeWorldMatrix(true);
        const bounds = mesh.getBoundingInfo().boundingBox;
        for (let d = 3; d <= 12; d += .5) {
          view.set(x - d * Math.sin(start.yaw), start.position.y + .68 + .215 * d, z - d * Math.cos(start.yaw));
          assert.ok(!bounds.intersectsPoint(view), mesh.name + " blocking the view at " + place.name);
        }
      }
    }
    const vehicle = createVehicle(ctx, phys, start, CARS[0]);
    const target = place.kind === "square" || place.kind === "gate" ? 60 : 2;
    let distance = 0;
    for (let tick = 0; tick < 680 && distance < target; tick++) {
      const input = { ...gas, throttle: vehicle.speedKmh() < 23 ? .35 : 0 };
      phys.step(1 / 60, dt => vehicle.update(dt, input));
      const p = vehicle.body.translation();
      if (tick % 4 === 0) county.follow(p, tick / 60);
      if (tick > 32) assert.equal(vehicle.groundedWheels, 15, place.name);
      distance = gap(p, start.position);
    }
    assert.ok(distance >= target, place.name + " obstructed");
    assert.equal(vehicle.damage, 0, place.name);
    vehicle.dispose();
  }
  console.log("All landmark arrivals, Kuimen Square and the Laiwei Gate passage are clear");
}

try {
  if (process.argv.includes("--trials")) {
    const { verifyTimeTrials } = await import("./timeTrialDrive.mjs");
    for (const car of process.argv.includes("--all-cars") ? CARS : [CARS[0]]) {
      await verifyTimeTrials({ county, createVehicle, ctx, phys, car, onRoad, buildCourses, TrialRun });
    }
  } else if (process.argv.includes("--bench")) {
    const { benchmark } = await import("./fengjieDrive.mjs");
    await benchmark({ county, createVehicle, ctx, phys, car: CARS[0], onRoad,
      approach: process.argv.includes("--approach") });
  } else {
    const { verifyCompass, verifySystems, verifyCamera, verifyVisibility,
      verifyPackedGeometry } = await import("./fengjieSystems.mjs");
    verifyCompass(clipBanks, data.banks);
    verifySystems({ FrameHistory, StreamQueue, DrivingResolution, RenderQuality });
    verifyCamera({ FollowCamera, scene, phys, Vector3, Quaternion });
    verifyPackedGeometry(scene);
    verifyVisibility({ scene, county, FreeCamera, Vector3, cullStaticScenery });
    const { verifyTiming } = await import("./timing.mjs");
    verifyTiming({ map, buildCourses, TrialRun, crossingFraction, bestSplits, formatTime });
    verifyGraph();
    verifyMaterials();
    verifyShipping();
    verifySurfaces();
    const { verifyJunctions } = await import("./junctions.mjs");
    verifyJunctions({ map, scene });
    verifyMarkings();
    verifyMeixiTurn();
    verifyWestExit();
    verifyStructures();
    verifyToll();
    verifyTerrainSeams();
    verifyGridSnaps();
    verifyForestRidges();
    verifyTerrainContact();
    verifyHillStart();
    verifyDrive();
    verifyTurns();
    verifyTravel();
    verifyPlaces();
    verifyRespawn();
    verifyRails();
    verifyHouses();
    await verifyStreaming();
    if (process.argv.includes("--full")) await verifyAllRoads();
    verifyLighting();
  }
  county.dispose();
  assert.deepEqual(counts(), baseline, "leaked map resources");
} finally {
  scene.dispose();
  engine.dispose();
  phys.dispose();
}
