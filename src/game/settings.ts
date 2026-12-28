import type { Daylight } from "../render/daylight";
import { MEMORY_CHAPTERS, type MemoryAtmosphere } from "../render/memoryAtmosphere";
import type { DrivingResolution } from "../render/resolution";
import { drivingViews, type FollowCamera } from "./camera";
import type { DriveMonitor } from "./performance";

const hints = {
  performance: "简化楼面、树冠与地表细节",
  balanced: "立体窗台、阳台和分层树冠",
  quality: "实时车漆与江面倒影、精细林木和湿路灯影",
};

function read(name: string) {
  try { return localStorage.getItem("fengjie." + name); }
  catch { return null; }
}

function write(name: string, value: string) {
  try { localStorage.setItem("fengjie." + name, value); }
  catch { /* Private browsing can disable storage. Use the session value. */ }
}

// Multisampling is chosen when WebGL creates the drawing buffer.
export function readAntialias() {
  return read("antialias") !== "false";
}

/** One place to change the scene before departure or while the car is
 * paused. The settings affect the live renderer, including photo mode. */
export function createSettings(light: Daylight, atmosphere: MemoryAtmosphere, resolution: DrivingResolution,
  camera: FollowCamera, monitor: DriveMonitor, suspend: () => void, change: () => void,
  message: (text: string) => void, request: URLSearchParams) {
  const controller = new AbortController();
  const opts = { signal: controller.signal };
  const open = document.getElementById("openSettings")!;
  const cycleButton = document.getElementById("cycleView")!;
  const dialog = document.querySelector<HTMLDialogElement>("#settings")!;
  const steady = dialog.querySelector<HTMLInputElement>("#steady")!;
  const smooth = dialog.querySelector<HTMLInputElement>("#antialias")!;
  const smoothHint = dialog.querySelector("#antialiasHint")!;
  const initialSmooth = readAntialias();
  smooth.checked = initialSmooth;
  const stats = dialog.querySelector<HTMLInputElement>("#showStats")!;
  const hint = dialog.querySelector("#qualityHint")!;
  const resolutionHint = dialog.querySelector("#resolutionHint")!;
  const distanceHint = dialog.querySelector("#viewDistanceHint")!;

  const choices = (element: string, name: string, value: string, text: string) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.value = value;
    const title = document.createElement("span");
    title.textContent = text;
    label.append(input, title);
    dialog.querySelector(element)!.append(label);
    return title;
  };
  for (const n of [5,0,1,2,3,4]) {
    const hour = MEMORY_CHAPTERS[n];
    const title = choices(".hours", "hour", String(n), hour.label);
    const rgb = (c: readonly number[]) => "rgb(" + c.map(k => Math.round(k*255)).join(" ") + ")";
    title.style.setProperty("--swatch", "linear-gradient(150deg," + rgb(hour.sky) + "," + rgb(hour.cloudBlush) + ")");
  }
  const viewLabels = drivingViews.map(view => choices(".views", "view", view, camera.viewName(view)));

  function select(name: string, value: string) {
    if (name === "quality" && (value === "performance" || value === "quality" || value === "balanced")) {
      resolution.select(value);
    } else if (name === "resolution") {
      resolution.setMode(value === "fixed" || value === "adaptive" ? value : "auto");
    } else if (name === "viewDistance") {
      light.quality.viewDistance = value === "near" || value === "medium" || value === "far" ? value : "auto";
    } else if (name === "hour") {
      const n = Number(value);
      atmosphere.hour = Number.isInteger(n) && n >= 0 && n < MEMORY_CHAPTERS.length ? n : null;
    } else if (name === "weather" && (value === "mist" || value === "rain" || value === "clear")) {
      light.weather = value;
    } else if (name === "view") {
      const view = drivingViews.find(option => option === value);
      if (view) camera.select(view);
    } else if (name === "steady") {
      camera.reducedMotion = value === "true";
      camera.reset();
    }
  }
  // A shared view only sets the initial session. Saving still requires
  // an explicit change in the settings dialog.
  select("quality", request.get("quality")==="high" ? "quality" : read("graphics") ?? "balanced");
  select("resolution", read("resolution") ?? "auto");
  select("viewDistance", read("viewDistance") ?? "auto");
  select("weather", read("weather") ?? "clear");
  select("hour", read("hour") ?? "auto");
  const hour = request.get("hour"), weather = request.get("weather");
  if (hour && /^[0-5]$/.test(hour)) select("hour",hour);
  if (weather) select("weather",weather);
  select("view", read("view") ?? "chase");
  select("steady", read("steady") ?? String(matchMedia("(prefers-reduced-motion: reduce)").matches));

  function sync() {
    const values: Record<string, string> = {
      hour: String(atmosphere.hour ?? "auto"), quality: light.quality.preset, resolution: resolution.mode,
      viewDistance: light.quality.viewDistance, weather: light.weather, view: camera.view,
    };
    for (const input of dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
      input.checked = values[input.name] === input.value;
    }
    steady.checked = camera.reducedMotion;
    stats.checked = monitor.visible;
    hint.textContent = hints[light.quality.preset];
    resolutionHint.textContent = resolution.mode === "auto" ? "低、中画质动态调节，高画质固定"
      : resolution.adaptive ? "驾驶时随负载调整清晰度，优先保持流畅"
      : "保持当前画质的最高渲染分辨率";
    const { skyline, forest, ridge } = light.quality.range;
    distanceHint.textContent = `建筑 ${skyline} 米 · 树林 ${forest} 米 · 远山 ${ridge} 米`;
    drivingViews.forEach((view, i) => { viewLabels[i].textContent = camera.viewName(view); });
    cycleButton.title = camera.viewName(camera.view) + " · 切换视角 (V)";
  }

  dialog.addEventListener("change", e => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement)) return;
    if (input === stats) monitor.toggle();
    else if (input === smooth) {
      write("antialias", String(smooth.checked));
      if (readAntialias() !== smooth.checked) {
        smooth.checked = initialSmooth;
        smoothHint.textContent = "浏览器无法保存此设置";
      } else {
        smoothHint.textContent = smooth.checked === initialSmooth ? "刷新页面后生效"
          : smooth.checked ? "刷新后开启" : "刷新后关闭";
      }
    } else {
      const name = input.name || input.id;
      const value = input === steady ? String(input.checked) : input.value;
      select(name, value);
      if (name === "view") message("视角　/　" + camera.viewName(camera.view));
      write(name === "quality" ? "graphics" : name, value);
    }
    sync();
    change();
  }, opts);

  function toggle() {
    if (dialog.open) return dialog.close();
    suspend();
    sync();
    dialog.showModal();
  }

  function cycle() {
    const view = camera.cycle();
    cycleButton.blur();
    write("view", view);
    sync();
    message("视角　/　" + camera.viewName(view));
  }

  open.addEventListener("click", toggle, opts);
  cycleButton.addEventListener("click", cycle, opts);
  dialog.querySelector("#closeSettings")!.addEventListener("click", toggle, opts);
  dialog.querySelector("#doneSettings")!.addEventListener("click", toggle, opts);
  dialog.addEventListener("close", () => {
    open.blur();
    change();
  }, opts);
  dialog.addEventListener("click", e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  }, opts);
  sync();
  return {
    get visible() { return dialog.open; },
    toggle, cycle, sync,
    dispose() {
      controller.abort();
      dialog.close();
      dialog.querySelector(".hours")!.replaceChildren();
      dialog.querySelector(".views")!.replaceChildren();
    },
  };
}
