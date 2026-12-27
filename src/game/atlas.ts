import type { Course } from "./courses";
import type { Network } from "../world/fengjie/network";
import { atPlace, crossing, onMap, roadStarts, type Arrival, type RoadStart } from "../world/fengjie/world";
import type { Vec2 } from "../track/spline";
import { localSlope } from "../world/elevation";
import { carMarker, streetName, type Cartography, type MapPose } from "./minimap";

const labels: [string, number, number, number?][] = [
  ["夔门长江大桥", 1970, -45], ["梅溪河大桥", 5575, -4570], ["宝塔坪", 7950, -3040],
  ["永安", -490, -760], ["鱼复", 1480, -1000], ["夔州", -4830, -760],
  ["长　江", 4060, -1300], ["朱衣河", -2980, 49], ["梅溪河", 6310, -3760],
  ["九流子大桥", 1544, 993, .045],
  ["奉利路", 5200, 1030], ["甘钦线", 3251, 2537], ["夔州西路", -3280, -652, .09], ["夔州路", 620, -388, .14],
  ["诗城路", 745, 195, .14], ["滨江路", 3580, -1850, .11], ["永安路", 714, -161, .34],
];

type Place = Network["places"][number];

/** Pause the drive while choosing a respawn point. A separate confirmation
 * avoids moving the car on an accidental tap or a pan gesture. */
export function createAtlas(
  chart: Cartography,
  current: () => MapPose | undefined,
  pause: () => void,
  travel: (p: Arrival, name: string) => void,
  trials: { courses: Course[]; open: (course?: Course) => void },
) {
  const dialog = document.querySelector<HTMLDialogElement>("#atlas")!;
  const canvas = dialog.querySelector<HTMLCanvasElement>("#plan")!;
  const ctx = canvas.getContext("2d")!;
  const open = document.querySelector<HTMLButtonElement>("#openMap")!;
  const find = dialog.querySelector<HTMLSelectElement>("#findPlace")!;
  const pin = dialog.querySelector<HTMLElement>("#pin")!;
  const go = dialog.querySelector<HTMLButtonElement>("#travel")!;
  const switchLevel = dialog.querySelector<HTMLButtonElement>("#otherLevel")!;
  let alternate: RoadStart | { point: Vec2; level: "land" | "deck" } | undefined;
  const events = new AbortController();
  const options = { signal: events.signal };
  const flags = trials.courses.map(course => {
    const flag = document.createElement("button");
    flag.type = "button";
    flag.className = "racePin";
    flag.title = "计时赛 · " + course.info.name;
    flag.setAttribute("aria-label",flag.title);
    flag.addEventListener("click", () => {
      dialog.close();
      trials.open(course);
    },options);
    canvas.after(flag);
    return { flag, start: course.points[0] };
  });
  let width = 0, height = 0, scale = 1, minScale = 1;
  let cx = 0, cz = 0;
  let selection: Arrival | undefined;
  let selectedPlace: Place | undefined;
  const spots: { x: number; y: number; half: number; place: Place }[] = [];
  const fingers = new Map<number, { x: number; y: number }>();
  const bridges = [...chart.map.overpasses, ...chart.map.viaducts].map(road =>
    ({ name: road.name, ...road.at(road.crossing || road.length / 2) }));
  const streetLabels = chart.map.roads.filter(road => road.name).map(road =>
    ({ name: road.name, length: road.length, ...road.at(road.length / 2) }));
  let moved = false;
  let pending = 0;

  const px = (x: number) => width / 2 + (x - cx) * scale;
  const py = (z: number) => height / 2 + (z - cz) * scale;
  const world = (x: number, y: number): Vec2 => ({ x: cx + (x - width / 2) / scale, z: cz + (y - height / 2) / scale });

  // Apply every wheel or pinch delta, but rasterize the county only once
  // per display frame. Immediate actions supersede a pending gesture.
  function draw() {
    if (pending) cancelAnimationFrame(pending);
    pending = 0;
    const car = current();
    if (!car || !dialog.open) return;
    spots.length = 0;
    ctx.fillStyle = "#292637";
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cz);
    const step = scale < .12 ? 1000 : scale < .45 ? 250 : 100;
    ctx.lineWidth = .6 / scale;
    ctx.strokeStyle = "#fff3de1a";
    ctx.beginPath();
    const from = world(0, 0), to = world(width, height);
    for (let x = Math.ceil(from.x / step) * step; x < to.x; x += step) {
      ctx.moveTo(x, from.z);
      ctx.lineTo(x, to.z);
    }
    for (let z = Math.ceil(from.z / step) * step; z < to.z; z += step) {
      ctx.moveTo(from.x, z);
      ctx.lineTo(to.x, z);
    }
    ctx.stroke();
    chart.paint(ctx, scale, false);
    ctx.restore();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    // Reserve the dots before placing any text. Three attractions in
    // Baotaping are within a single label's width of each other.
    for (const place of chart.map.places) {
      const major = place.kind === "square" || place.name === "夔州古城";
      if (place !== selectedPlace && scale < (major ? .04 : place.kind === "place" ? .2 : .09)) continue;
      const x = px(place.x), y = py(place.z);
      if (x < 0 || y < 0 || x > width || y > height) continue;
      spots.push({ x, y, half: 0, place });
    }
    const occupied: [number, number, number][] = [[px(car.x), py(car.z), 11]];
    if (selection) occupied.push([px(selection.position.x), py(selection.position.z), 13]);
    // Keep the pin above the road, leaving the centreline available
    // for travel. At county scale several starts share a bridgehead.
    const radius = scale < .04 ? 12 : 15;
    const candidates = [[0,-25],[30,-18],[-30,-18],[25,21],[-25,21],[0,30],[0,-43],[-43,0],[43,0]];
    for (const { flag, start } of flags) {
      const sx = px(start.x), sy = py(start.z);
      // Fan out starts which share either bridgehead.
      const offset = !chart.activeTrial && candidates.find(([dx,dy]) => {
        const x = sx+dx, y = sy+dy;
        return x >= 17 && y >= 17 && x < width-17 && y < height-20 && (x < width-64 || y < height-180)
          && !spots.some(p => Math.hypot(p.x-x,p.y-y) < 20)
          && !occupied.some(([u,v,r]) => Math.hypot(u-x,v-y) < r+radius+3);
      });
      if (flag.hidden !== !offset) flag.hidden = !offset;
      if (!offset) continue;
      const x = sx+offset[0], y = sy+offset[1];
      ctx.beginPath();
      ctx.moveTo(sx,sy);
      ctx.lineTo(x,y);
      ctx.strokeStyle = "#1b1a30";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = "#aaf8db";
      ctx.lineWidth = 2;
      ctx.stroke();
      occupied.push([x,y,radius]);
      flag.style.transform = `translate(${Math.round(x-15)}px,${Math.round(y-15)}px) scale(${radius/15})`;
    }
    const labelled = new Set<string>();
    const label = (name: string, x: number, y: number, color: string, size: number) => {
      if (x < 6 || x > width-6 || y < -size || y > height+size || labelled.has(name)) return;
      ctx.font = `600 ${size}px "Noto Sans CJK SC", sans-serif`;
      const half = ctx.measureText(name).width / 2;
      if (Math.abs(x - px(car.x)) < half + 20 && Math.abs(y - py(car.z)) < size + 9) y = py(car.z) - size - 11;
      if (selection && Math.abs(x - px(selection.position.x)) < half + 23) {
        const marker = py(selection.position.z);
        if (Math.abs(y - marker) < size + 12) y = marker + (y > marker ? 1 : -1)*(size + 13);
      }
      if (x - half < 6 || x + half > width - 6 || y < 12 || y > height - 20) return;
      if (x + half > width - 60 && y > height - 170) return;
      if (x - half < 60 && (y < 34 || y > height - 62)) return;
      if (spots.some(p => !p.half && Math.abs(p.x - x) < half + 7 && Math.abs(p.y - y) < size / 2 + 7)) return;
      if (occupied.some(([a,b,w]) => Math.abs(a-x) < w + half + 10 && Math.abs(b-y) < size + 9)) return;
      occupied.push([x, y, half]);
      labelled.add(name);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#241f33eb";
      ctx.strokeText(name, x, y);
      ctx.fillStyle = color;
      ctx.fillText(name, x, y);
      return { x, y, half };
    };
    const size = width > 650 ? 15 : 12;
    const markers = spots.slice();
    markers.sort((a, b) => Number(b.place === selectedPlace) - Number(a.place === selectedPlace));
    for (const { x, y, place } of markers) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.strokeStyle = "#211d30";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#eda4bf";
      ctx.fill();
      const box = label(place.name, x, y + 16, "#ffc8d8", size - 1)
        ?? label(place.name, x, y - 16, "#ffc8d8", size - 1);
      if (box) spots.push({ ...box, place });
    }
    const toll = chart.map.toll;
    if (toll) {
      const p = toll.points.at(-1)!;
      // The Wansheng time-trial flag sits above the gate at county scale.
      for (const offset of [-18,-53,48]) {
        if (label(toll.name + "（关闭）", px(p.x), py(p.z)+offset, "#ffc8d8", size)) break;
      }
    }
    if (scale >= .12) for (const { name, x, z } of bridges) {
      label(name, px(x), py(z) - 17, "#ffd49c", size);
    }
    if (scale >= .26) for (const { name, x, z, radius } of chart.map.islands) {
      const above = (radius + 11)*scale + size*.85;
      label(name, px(x), py(z) - above, "#fff4e8", size);
    }
    for (const [name, x, z, min = 0] of labels) {
      if (scale < min) continue;
      const water = /江|河/.test(name) && !name.endsWith("路") && !name.endsWith("桥");
      label(name, px(x), py(z) - (water ? 0 : 17), water ? "#a6e2f1" : name.endsWith("桥") ? "#ffd49c" : "#fff4e8", size);
    }
    if (scale > .25) {
      for (const { name, length, x, z } of streetLabels) {
        if (length * scale >= 100) label(name, px(x), py(z) - 12, "#eadbd9", 12);
      }
    }
    carMarker(ctx, px(car.x), py(car.z), Math.PI - car.yaw);
    if (selection) {
      // Keep the pin readable over the player's old position. Its
      // chevron previews the actual heading, including lower crossings.
      const x = px(selection.position.x), y = py(selection.position.z);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(Math.PI-selection.yaw);
      ctx.beginPath();
      ctx.arc(0,0,11,0,Math.PI*2);
      ctx.fillStyle = "#9e403b";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#291d32";
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#fff0cb";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0,-7.8);
      ctx.lineTo(5.6,5.4);
      ctx.lineTo(0,2.6);
      ctx.lineTo(-5.6,5.4);
      ctx.fillStyle = "#fff0cb";
      ctx.fill();
      ctx.restore();
    }
    const metres = [10, 25, 50, 100, 250, 500, 1000, 2000, 5000].find(d => d * scale >= 35) ?? 5000;
    ctx.textAlign = "left";
    ctx.font = "12px monospace";
    ctx.fillStyle = "#ffe8e2";
    ctx.fillText("↑ N", 15, 21);
    ctx.fillText(metres >= 1000 ? metres / 1000 + " km" : metres + " m", 15, height - 45);
    ctx.fillRect(15, height - 35, scale * metres, 2);
  }

  function measure() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const fit = scale <= minScale;
    minScale = Math.max(.005, Math.min((width - 32) / 16700, (height - 36) / 9850));
    scale = fit ? minScale : Math.max(minScale, Math.min(2, scale));
  }

  function resize() {
    if (!dialog.open) return;
    measure();
    draw();
  }

  function zoom(factor: number, x = width / 2, y = height / 2, dx = 0, dy = 0) {
    const next = Math.max(minScale, Math.min(2, scale * factor));
    if (next === scale && (scale === minScale || (!dx && !dy))) return;
    const p = world(x, y);
    scale = next;
    const q = world(x + dx, y + dy);
    cx = scale === minScale ? 460 : Math.max(-8000, Math.min(9000, cx + p.x - q.x));
    cz = scale === minScale ? -1450 : Math.max(-6400, Math.min(3550, cz + p.z - q.z));
    if (!pending) pending = requestAnimationFrame(draw);
  }

  function select(spot?: Place, point?: Vec2, requested?: "deck" | "land") {
    const level = requested ?? (!spot && point ? crossing(chart.map, point) : undefined);
    const pick = !spot && point ? onMap(chart.map, point, Math.min(130, 11 / scale), level) : undefined;
    alternate = point && level ? { point, level: level === "deck" ? "land" : "deck" } : undefined;
    switchLevel.hidden = !alternate;
    switchLevel.textContent = level === "deck" ? "改到桥下" : "改到桥上";
    selectedPlace = spot;
    selection = spot ? atPlace(chart.map, spot) : pick?.arrival;
    const prefix = selection?.fallback ? "空地" : pick?.reason;
    pin.textContent = spot ? spot.name : pick ? (prefix ? prefix + " · " : "") + streetName(pick.road)
      : point ? "超出地图范围，请重新选点" : "点击地图选择重生点";
    if (level) pin.textContent += level === "deck" ? " · 桥上" : " · 桥下";
    else if (pick && !selection?.fallback) {
      const { position, yaw } = pick.arrival;
      const [, rise] = localSlope(position.x, position.z, yaw, chart.map.elevation, position.y);
      const percent = Math.round(100 * Math.abs(rise));
      if (percent >= 3) pin.textContent += " · " + (rise > 0 ? "上坡 " : "下坡 ") + percent + "%";
    }
    go.textContent = spot || pick?.reason ? "附近重生　→" : "在此重生　→";
    go.disabled = !selection;
    if (chart.activeTrial && selection) go.textContent = "退出比赛并重生";
    if (selection) go.focus({ preventScroll: true });
  }

  function toggle() {
    if (dialog.open) { dialog.close(); return; }
    if (!current()) return;
    pause();
    fingers.clear();
    select();
    cx = 460;
    cz = -1450;
    scale = 0;
    dialog.showModal();
    measure();
    if (chart.activeTrial) {
      const { points } = chart.activeTrial.course;
      const xs = points.map(p => p.x), zs = points.map(p => p.z);
      const a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs);
      cx = (a+b)/2;
      cz = (c+d)/2;
      scale = Math.max(minScale, Math.min((width-98)/(b-a), (height-88)/(d-c), 1.3));
    }
    draw();
  }

  // Small screens cannot show the entire street grid and every label at
  // once. Frame both the landmark and the actual roadside starting point.
  const places = chart.map.places;
  const roads = roadStarts(chart.map);
  function chooseStart(start: RoadStart) {
    select();
    selection = start.arrival;
    pin.textContent = start.name;
    if (start.bridge) {
      alternate = roads.find(r => r.bridge === start.bridge && r.level !== start.level);
      switchLevel.hidden = !alternate;
      switchLevel.textContent = start.level === "deck" ? "改到桥下" : "改到桥上";
    }
    go.disabled = false;
    if (chart.activeTrial) go.textContent = "退出比赛并重生";
    go.focus({ preventScroll: true });
    cx = selection.position.x;
    cz = selection.position.z;
    scale = Math.max(minScale, Math.min(1.45, width/535, height/350));
    draw();
  }
  find.replaceChildren(new Option("查找地标", ""), ...places.map(p => new Option(p.name)), ...roads.map(p => new Option(p.name)));
  find.options[0].disabled = true;
  find.selectedIndex = 0;
  find.addEventListener("change", () => {
    const index = find.selectedIndex - 1;
    const spot = places[index], start = roads[index - places.length];
    find.selectedIndex = 0;
    find.blur();
    if (start) return chooseStart(start);
    if (!spot) return;
    select(spot);
    if (!selection) return;
    const { x, z } = selection.position;
    cx = (x + spot.x) / 2;
    cz = (z + spot.z) / 2;
    scale = Math.max(minScale, Math.min(1.25,
      (width - 100) / (Math.abs(x - spot.x) + 1), (height - 92) / (Math.abs(z - spot.z) + 1)));
    draw();
  }, options);
  switchLevel.addEventListener("click", () => {
    if (!alternate) return;
    if ("arrival" in alternate) return chooseStart(alternate);
    select(undefined, alternate.point, alternate.level);
    draw();
  }, options);
  dialog.querySelector("#mapTrials")!.addEventListener("click", () => {
    dialog.close();
    trials.open();
  }, options);
  open.addEventListener("click", toggle, options);
  document.querySelector("#wreckMap")!.addEventListener("click", toggle, options);
  dialog.addEventListener("close", () => open.blur(), options);
  dialog.querySelector("#closeMap")!.addEventListener("click", () => dialog.close(), options);
  dialog.querySelector("#zoomIn")!.addEventListener("click", () => zoom(1.7), options);
  dialog.querySelector("#zoomOut")!.addEventListener("click", () => zoom(1 / 1.7), options);
  dialog.querySelector("#recenter")!.addEventListener("click", () => {
    const car = current();
    if (!car) return;
    cx = car.x;
    cz = car.z;
    scale = Math.max(.27, scale);
    draw();
  }, options);
  go.addEventListener("click", () => {
    if (!selection) return;
    dialog.close();
    travel(selection, pin.textContent ?? "");
  }, options);
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    zoom(e.deltaY < 0 ? 1.25 : .8, e.offsetX, e.offsetY);
  }, { ...options, passive: false });
  canvas.addEventListener("pointerdown", e => {
    if (e.button !== 0 || fingers.size >= 2) return;
    moved = fingers.size > 0;
    fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    canvas.setPointerCapture(e.pointerId);
  }, options);
  canvas.addEventListener("pointermove", e => {
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    const dx = e.offsetX - finger.x, dy = e.offsetY - finger.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    const other = Array.from(fingers.values()).find(p => p !== finger);
    if (other) {
      const before = Math.hypot(finger.x - other.x, finger.y - other.y);
      const after = Math.hypot(e.offsetX - other.x, e.offsetY - other.y);
      zoom(after / Math.max(1, before), (finger.x + other.x) / 2, (finger.y + other.y) / 2, dx / 2, dy / 2);
    } else {
      zoom(1, finger.x, finger.y, dx, dy);
    }
    finger.x = e.offsetX;
    finger.y = e.offsetY;
  }, options);
  canvas.addEventListener("pointercancel", e => fingers.delete(e.pointerId), options);
  canvas.addEventListener("pointerup", e => {
    if (!fingers.delete(e.pointerId) || moved) return;
    if (pending) draw();
    const p = world(e.offsetX, e.offsetY);
    let spot: Place | undefined, best = 10;
    for (const mark of spots) {
      const dx = e.offsetX - mark.x, dy = e.offsetY - mark.y;
      if (mark.half) {
        if (!spot && Math.abs(dx) <= mark.half && Math.abs(dy) <= 9) spot = mark.place;
      } else if (Math.hypot(dx, dy) < best) {
        best = Math.hypot(dx, dy);
        spot = mark.place;
      }
    }
    select(spot, p);
    draw();
  }, options);

  return {
    get visible() { return dialog.open; },
    get destination() { return selection?.position; },
    toggle,
    resize,
    dispose() {
      if (pending) cancelAnimationFrame(pending);
      dialog.close();
      for (const { flag } of flags) flag.remove();
      events.abort();
    },
  };
}
