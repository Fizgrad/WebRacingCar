// Return from the roundabout via the hillside streets and the eastern
// woodland edge, pass under Qingshui Bridge and climb up the west ramp.
// The sign denotes direction along an edge of the shipped road graph.
export function westCircuit(map, approach = false) {
  // The optional one-way route has long straights and dense shop fronts.
  // It ends before the first roundabout instead of wrapping back to road 0.
  const edges = approach
    ? [0, 2, 4, 7, 9, 12, 15, 18, 21, 23, 26, 30, 31, 196, 197, 198, 33, 217, 218, 219, 220]
    : [197, 198, 33, 217, 218, 219, 220, 194, 195, 192, 37, 115, 117, -209, -200, -34, -199, -203, -202];
  const top = approach ? 48 : 27;
  const path = [];
  let length = 0;
  for (const id of edges) {
    const road = map.roads[Math.abs(id)];
    length += road.length;
    const n = Math.ceil(road.length);
    for (let i = 0; i < n; i++) {
      const s = i * road.length / n;
      const { x, z } = road.at(id < 0 ? road.length - s : s);
      path.push({ x, z, id, speed: road.half > 7 ? top : road.half > 4 ? 17 : 12 });
    }
  }
  const count = path.length;
  const start = map.roads[edges[0]];
  const finish = approach ? count - 22 : count + 9;
  const update = pathDriver(path, { circuit: !approach, fast: approach });
  return { update, count, length, start, finish, edges };
}

export function heading(body) {
  const r = body.rotation();
  return Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
}

/** Follow one-metre samples with target speeds in m/s and ordinary controls. */
export function pathDriver(path, { circuit, fast }) {
  const count = path.length;
  const index = i => circuit ? (i + count) % count : Math.max(0, Math.min(count - 1, i));
  const point = i => path[index(i)];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const bearing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  const corners = path.map((p, i) => {
    if (distance(point(i - 1), p) > 1.6) throw Error("Broken circuit at " + p.id);
    const a = bearing(point(i - 5), p) - bearing(p, point(i + 5));
    const curvature = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / 5;
    return Math.min(p.speed, Math.max(4.5, Math.sqrt((fast ? 5 : 4.1) / curvature)));
  });
  // v² = u² + 2 a s. Look far enough ahead to decelerate for the next bend.
  const braking = fast ? 6 : 4.25, lookahead = fast ? 189 : 100;
  const speeds = corners.map((v, i) => {
    for (let j = -5; j <= lookahead; j++) {
      const target = corners[index(i + j)];
      v = Math.min(v, Math.sqrt(target * target + 2 * braking * Math.max(0, j - 1)));
    }
    return v;
  });
  let progress = 0;
  function update(car, input) {
    const p = car.body.translation(), yaw = heading(car.body);
    let gap = distance(p, point(progress));
    const end = progress + 14;
    for (let i = progress + 1; i <= end; i++) {
      const d = distance(p, point(i));
      if (d < gap) {
        gap = d;
        progress = i;
      }
    }
    const speed = car.speedKmh() / 3.6;
    const look = point(progress + Math.round(Math.max(6, speed * .48)));
    const error = speeds[index(progress)] - speed;
    input.throttle = Math.min(.88, Math.max(0, error * .29));
    input.brake = Math.min(1, Math.max(0, -error * .24));
    input.steer = Math.max(-1, Math.min(1, -Math.sin(bearing(p, look) - yaw) * 1.95));
    return { progress, gap, id: point(progress).id, speed };
  }
  return update;
}

function report(name, ms) {
  const a = ms.sort((a, b) => a - b);
  const stats = [.5, .95, .99, 1].map(q => a[Math.ceil(q * a.length) - 1].toFixed(2));
  const mean = (a.reduce((s, value) => s + value, 0) / a.length).toFixed(2);
  console.log(name, "ms  mean / p50 / p95 / p99 / max", [mean, ...stats].join(" / "));
}

export async function benchmark({ county, createVehicle, ctx, phys, car, onRoad, approach }) {
  const { update, finish, length, start } = westCircuit(county.map, approach);
  const initial = onRoad(start, 9, start.at(9).yaw);
  county.reset(initial.position);
  const vehicle = createVehicle(ctx, phys, initial, car);
  const input = { throttle: 0, brake: 0, steer: 0, handbrake: false, reset: false };
  const physics = [], stream = [];
  let speed = 0, gap = 0, pending = 0, done = false;
  try {
    for (let i = 0; i < 60 * 300; i++) {
      const state = update(vehicle, input);
      gap = Math.max(state.gap, gap);
      speed = Math.max(state.speed, speed);
      if (gap > 5 || vehicle.damage) throw Error("Left road at " + state.progress + " on " + state.id);
      if (state.progress >= finish) {
        done = true;
        break;
      }
      const begin = performance.now();
      phys.step(1 / 60, fixed => vehicle.update(fixed, input));
      vehicle.syncRender();
      const at = performance.now();
      county.follow(vehicle.body.translation(), i / 60, vehicle.body.linvel());
      stream.push(performance.now() - at);
      physics.push(at - begin);
      pending = Math.max(pending, county.stream.pending);
      if (i % 180 === 0) await new Promise(resolve => setImmediate(resolve));
    }
    if (!done) throw Error("Failed to finish the route within 300 s");
    console.log("NullEngine, no GPU or DOM.", Math.round(length), "m road network in", (physics.length / 60).toFixed(1),
      "s, max", (speed * 3.6).toFixed(1), "km/h, peak queue", pending, "jobs");
    report("Physics + sync", physics);
    report("Streaming", stream);
  } finally {
    vehicle.dispose();
  }
}
