import type { Scene } from "../babylon";
import { createMarkers } from "../render/trialMarkers";
import { CARS, type CarSpec } from "../vehicle/cars";
import { onRoad, type Arrival } from "../world/fengjie/world";
import { buildCourses, type Course } from "./courses";
import type { Cartography, MapPose } from "./minimap";
import { bestSplits, formatTime, TrialRun } from "./race";
import { drawCourse } from "./trialMap";

interface Hooks {
  pause(): void;
  currentCar(): CarSpec;
  launch(car: CarSpec, arrival: Arrival): void;
  park(): void;
}

const distance = (metres: number) => metres < 1000 ? Math.round(metres) + " m" : (metres/1000).toFixed(2) + " km";
const offset = (ms: number) => (ms < 0 ? "−" : "+") + (Math.abs(ms)/1000).toFixed(3);
function put(el: HTMLElement, value: string) {
  if (el.textContent !== value) el.textContent = value;
}

export function createTrials(scene: Scene, chart: Cartography, hooks: Hooks) {
  const courses = buildCourses(chart.map).sort((a, b) => a.length - b.length);
  const events = new AbortController();
  const el = (id: string) => document.getElementById(id)!;
  const listen = (id: string, action: () => void) => {
    el(id).addEventListener("click", action, { signal: events.signal });
  };
  const panel = el("trials") as HTMLDialogElement;
  const result = el("finish") as HTMLDialogElement;
  const car = el("trialCar") as HTMLSelectElement;
  const map = el("raceMap") as HTMLCanvasElement;
  const timer = el("timer");
  const countdown = el("countdown");
  const clock = el("runTime"), next = el("runNext"), delta = el("runDelta"), gates = el("runGates");
  const progress = el("runProgress"), percent = el("runPercent");
  let selected = courses[0];
  let run: TrialRun | undefined;
  let markers: ReturnType<typeof createMarkers> | undefined;
  const buttons = courses.map((course, index) => {
    const button = document.createElement("button");
    button.type = "button";
    const code = String(index+1).padStart(2,"0");
    button.innerHTML = `<span>${code}</span><b>${course.info.name}</b><em>${distance(course.length)}</em><small></small>`;
    button.onclick = () => select(course);
    el("routes").append(button);
    return button;
  });
  el("trialCount").textContent = "单人计时　/　" + courses.length + " 条赛道";
  car.replaceChildren(...CARS.map(c => new Option(c.label,c.id)));

  function select(course: Course) {
    selected = course;
    for (const [i, item] of courses.entries()) {
      const best = bestSplits(item,car.value)?.at(-1);
      buttons[i].setAttribute("aria-pressed", String(item === course));
      buttons[i].querySelector("small")!.textContent = best ? "最佳 " + formatTime(best) : item.info.kind;
    }
    el("routeName").textContent = course.info.name;
    el("routeVia").textContent = course.info.via;
    const drop = course.points[0].y - course.points.at(-1)!.y;
    const slope = drop > 10 ? "下降 " + Math.round(course.rise + drop) : "爬升 " + Math.round(course.rise);
    el("routeStats").textContent = [distance(course.length), course.gates.length + " 旗门",
      slope + " m"].join(course.gates.length >= 100 ? " / " : "　/　");
    el("routeHelp").textContent = run && !run.complete ? "关闭菜单可继续比赛，重新出发将放弃本次成绩。" :
      "倒数结束后沿箭头依次过门。点击计时器可暂停。";
    el("launchTrial").textContent = run && selected === run.course && car.value === run.car ? "重新出发" : "开始计时赛";
    drawCourse(map,chart,course);
  }

  function open(request?: Course) {
    if (panel.open) return panel.close();
    hooks.pause();
    if (result.open) result.close();
    el("quitTrial").hidden = !run;
    el("quitTrial").textContent = run?.complete ? "自由驾驶" : "退出比赛";
    car.value = hooks.currentCar().id;
    panel.showModal();
    select(request ?? run?.course ?? selected);
    buttons[courses.indexOf(selected)].focus({ preventScroll: true });
    buttons[courses.indexOf(selected)].scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function clear() {
    markers?.dispose();
    markers = undefined;
    chart.setTrial();
    run = undefined;
    timer.hidden = countdown.hidden = progress.hidden = true;
    el("app").classList.remove("racing");
    el("btnReset").textContent = "复位";
    el("btnReset").setAttribute("aria-label","回到路面");
    el("restartRun").innerHTML = "<kbd>R</kbd>就近修复";
  }

  function leave() {
    const park = run?.complete;
    clear();
    panel.close();
    result.close();
    if (park) hooks.park();
  }

  function launch(course: Course, spec: CarSpec) {
    clear();
    panel.close();
    result.close();
    const { road, s, yaw } = course.spawn;
    const arrival = onRoad(road,s,yaw);
    hooks.launch(spec,arrival);
    run = new TrialRun(course, spec.id, arrival.position);
    chart.setTrial(run);
    markers = createMarkers(scene,course);
    markers.aim(run.target);
    el("app").classList.add("racing");
    el("btnReset").textContent = "重跑";
    el("btnReset").setAttribute("aria-label","重跑计时赛");
    el("restartRun").innerHTML = "<kbd>R</kbd>重跑计时赛";
    timer.hidden = countdown.hidden = progress.hidden = false;
    put(countdown, "3");
    hud(run.course.points[0],0);
  }

  function retry() {
    if (run) launch(run.course, hooks.currentCar());
  }

  function showProgress(value: number) {
    const label = String(value);
    if (progress.getAttribute("aria-valuenow") === label) return;
    progress.setAttribute("aria-valuenow",label);
    progress.style.setProperty("--progress",String(value / 100));
    put(percent,label + "%");
  }

  function finish(attempt: TrialRun) {
    hooks.pause();
    showProgress(100);
    markers?.dispose();
    markers = undefined;
    chart.setTrial();
    const best = attempt.best?.at(-1);
    const title = attempt.record ? (best === undefined ? "首次完赛" : "刷新个人最佳") : "顺利完赛";
    const diff = best === undefined ? "" : "　/　较上次最佳 " + offset(attempt.elapsed-best) + " s";
    const unsaved = attempt.record && !attempt.saved ? "　·　浏览器未能保存" : "";
    el("finishTitle").textContent = title;
    el("finishCar").textContent = attempt.course.info.name + "　/　" + hooks.currentCar().label;
    el("finishTime").textContent = formatTime(attempt.elapsed);
    el("finishBest").textContent = "全部 " + attempt.splits.length + " 门" + diff + unsaved;
    result.showModal();
  }

  function hud(pose: MapPose, speed: number) {
    if (!run || run.complete) return;
    const { s, remaining, warning } = run.guide(pose,pose.yaw);
    chart.trackProgress(s);
    const n = run.splits.length;
    const total = run.course.gates.length;
    const done = run.splits[n-1], best = run.best?.[n-1];
    const split = best !== undefined && run.elapsed - done < 5000;
    put(clock,formatTime(run.elapsed));
    const gate = n === total-1 ? "终点" : (total >= 100 ? "" : "旗门 ") + (n+1) + "/" + total;
    put(gates,gate + " · " + remaining + " m");
    const note = run.course.note(s,speed);
    put(next,warning || note || run.course.info.name);
    next.classList.toggle("warning", !!warning || !!note);
    put(delta,split ? "分段 " + offset(done - best) + " s" :
      run.best ? "最佳 " + formatTime(run.best.at(-1)) : "点击暂停");
    delta.classList.toggle("ahead",split && done < best);
    // Follow the current leg by distance. Missing the finish gate at
    // full distance still requires a valid crossing to earn 100%.
    showProgress(Math.min(99.9,Math.floor(1000*s/run.course.length)/10));
  }

  function frame() {
    if (!run || result.open) return;
    if (run.complete) return finish(run);
    markers?.aim(run.target);
    countdown.hidden = run.elapsed >= 750;
    if (!countdown.hidden) put(countdown,run.countdown > 0 ? String(Math.ceil(run.countdown)) : "出发");
  }

  const resize = new ResizeObserver(() => {
    if (panel.open) drawCourse(map,chart,selected);
  });
  resize.observe(map);
  car.addEventListener("change", () => select(selected), { signal: events.signal });
  listen("menuTrials", () => open());
  listen("timer", () => open());
  panel.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target instanceof HTMLSelectElement) return;
    if (e.code === "KeyJ") {
      e.preventDefault();
      panel.close();
    } else if (["ArrowDown","ArrowUp","ArrowLeft","ArrowRight"].includes(e.code)) {
      e.preventDefault();
      const step = e.code === "ArrowLeft" || e.code === "ArrowRight" ? 1 : 2;
      const direction = e.code === "ArrowDown" || e.code === "ArrowRight" ? 1 : -1;
      const i = (courses.indexOf(selected) + direction*step + courses.length) % courses.length;
      select(courses[i]);
      buttons[i].focus();
    } else if (e.code === "Enter" && buttons.includes(e.target as HTMLButtonElement)) {
      e.preventDefault();
      el("launchTrial").click();
    }
  }, { signal: events.signal });
  listen("closeTrials", () => panel.close());
  listen("launchTrial", () => launch(selected,CARS[car.selectedIndex]));
  listen("quitTrial", leave);
  listen("freeDrive", leave);
  listen("retryTrial", retry);
  listen("moreTrials", () => open());
  panel.addEventListener("close", () => {
    if (run?.complete && !panel.open && !result.open) result.showModal();
  }, { signal: events.signal });
  result.addEventListener("cancel", e => { e.preventDefault(); leave(); }, { signal: events.signal });

  return {
    open, courses, clear, retry, frame, hud,
    get run() { return run; },
    get visible() { return panel.open || result.open; },
    get destination() { return selected.points[0]; },
    dispose() {
      clear();
      events.abort();
      resize.disconnect();
      result.close();
      panel.close();
      el("routes").replaceChildren();
    },
  };
}
