import { CARS, type CarSpec } from "../vehicle/cars";
import { PRESETS } from "../track/builder";
import { createCarPreview } from "./carPreview";
import type { RenderContext } from "../render/scene";

interface MenuActions {
  selectCar(car: CarSpec): void;
  preset(id: string): void;
  endless(): void;
  draw(): void;
}

const routes = [
  ...PRESETS.map((p) => ({ id: p.id, name: p.label.split(" / ")[1], english: p.label.split(" / ")[0] })),
  { id: "endless", name: "无尽公路", english: "Endless Highway" },
  { id: "draw", name: "绘制记忆", english: "Track Editor" },
];
const routesArt = [
  "M4 24 13 4M28 24 19 4M16 24v-6m0-5V9m0-3V4",
  "M21 5c12 0 8 18-10 18C-1 23 3 5 21 5Z M17 2l2 6",
  "M6 24c0-11 21-6 19-13C24 6 16 8 18 4 M14 24c0-7 16-6 15-13C28 4 19 8 21 4",
  "M6 20 15 8l12 9M8 21a3 3 0 1 0-6 0 3 3 0 1 0 6 0M18 7a3 3 0 1 0-6 0 3 3 0 1 0 6 0M30 18a3 3 0 1 0-6 0 3 3 0 1 0 6 0",
];

/** Mouse, touch and keyboard all enter a route in exactly two selections. */
export function createMenu(ctx: RenderContext, menu: HTMLElement, actions: MenuActions) {
  const choices = menu.querySelector<HTMLElement>(".choices")!;
  const title = menu.querySelector<HTMLElement>("h1")!;
  const step = menu.querySelector<HTMLElement>(".step")!;
  const back = menu.querySelector<HTMLButtonElement>(".backOpt")!;
  const modelName = menu.querySelector<HTMLElement>(".modelName")!;
  const modelSpec = menu.querySelector<HTMLElement>(".modelSpec")!;
  const modelIndex = menu.querySelector<HTMLElement>(".modelIndex")!;
  let preview: ReturnType<typeof createCarPreview> | undefined;
  let selected = CARS[0];
  let choosingRoute = false;
  let active = 0;
  const number = (i: number) => String(i + 1).padStart(2, "0");

  function focusItem(i: number, focus: boolean) {
    const buttons = choices.querySelectorAll("button");
    active = (i + buttons.length) % buttons.length;
    buttons.forEach((button, idx) => button.classList.toggle("current", active === idx));
    if (!choosingRoute) {
      const car = CARS[active];
      preview?.select(car);
      modelName.textContent = car.label;
      modelSpec.textContent = car.description;
      modelIndex.textContent = number(active);
    }
    if (focus) buttons[active].focus({ preventScroll: true });
  }

  function option(i: number, icon: string, label: string, detail: string, choose: () => void) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = choosingRoute ? "opt routeOpt" : "opt carOpt";
    button.innerHTML = `<span class="optIcon" aria-hidden="true">${icon}</span>
      <span class="optLabel">${label}<small>${detail}</small></span>
      <svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>`;
    button.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") focusItem(i, false);
    });
    button.addEventListener("focus", () => focusItem(i, false));
    button.addEventListener("click", choose);
    choices.appendChild(button);
  }

  function render(route: boolean) {
    choosingRoute = route;
    menu.dataset.step = route ? "track" : "car";
    title.textContent = route ? "你想开向哪里？" : "选择一辆旧梦里的车";
    step.textContent = route ? "02  /  02     " + selected.label.toUpperCase() : "01  /  02     选择车辆";
    back.hidden = !route;
    choices.replaceChildren();
    if (route) {
      routes.forEach(({ id, name, english }, i) => {
        const svg = `<svg viewBox="0 0 32 28"><path d="${routesArt[i]}"/></svg>`;
        option(i, svg, name, english, () => {
          close();
          if (id === "endless") actions.endless();
          else if (id === "draw") actions.draw();
          else actions.preset(id);
        });
      });
    } else {
      CARS.forEach((car, i) => {
        option(i, number(i), car.label, car.powerPS + " PS　/　" + car.mass + " KG", () => {
          focusItem(i, false);
          selected = car;
          actions.selectCar(car);
          render(true);
        });
      });
    }
    focusItem(route ? 0 : CARS.indexOf(selected), false);
  }

  function onKey(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (e.target instanceof Element && e.target.closest("#dreamRadio")) return;
    if (e.key === "Escape" && choosingRoute) {
      render(false);
    } else if (["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"].includes(e.key)) {
      focusItem(active + (["ArrowDown", "ArrowRight"].includes(e.key) ? 1 : -1), true);
    } else if (e.key === "Enter" && !e.repeat && e.target !== back) {
      choices.querySelector<HTMLButtonElement>(".current")?.click();
    } else return;
    e.preventDefault();
  }

  function close() {
    window.removeEventListener("keydown", onKey);
    menu.classList.remove("visible");
    preview?.dispose();
    preview = undefined;
  }
  back.onclick = () => render(false);
  return {
    show(car: CarSpec) {
      selected = car;
      preview ??= createCarPreview(ctx);
      render(false);
      menu.classList.add("visible");
      window.addEventListener("keydown", onKey);
    },
    resize: () => preview?.resize(),
    dispose() {
      close();
      back.onclick = null;
      choices.replaceChildren();
    },
  };
}
