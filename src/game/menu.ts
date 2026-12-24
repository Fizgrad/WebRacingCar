import { CARS, type CarSpec } from "../vehicle/cars";
import { createCarPreview } from "./carPreview";
import type { RenderContext } from "../render/scene";
import type { Vector3 } from "../babylon";

/** Each choice drives straight onto the same bridge shown in the preview. */
export function createMenu(
  ctx: RenderContext,
  menu: HTMLElement,
  spawn: { position: Vector3; yaw: number },
  start: (car: CarSpec) => void,
) {
  const choices = menu.querySelector<HTMLElement>(".choices")!;
  const modelName = menu.querySelector<HTMLElement>(".modelName")!;
  const modelSpec = menu.querySelector<HTMLElement>(".modelSpec")!;
  const modelIndex = menu.querySelector<HTMLElement>(".modelIndex")!;
  let preview: ReturnType<typeof createCarPreview> | undefined;
  let active = 0;
  const number = (i: number) => String(i + 1).padStart(2, "0");

  function focusItem(i: number, focus: boolean) {
    active = (i + CARS.length) % CARS.length;
    buttons.forEach((button, idx) => button.classList.toggle("current", active === idx));
    const car = CARS[active];
    preview?.select(car);
    modelName.textContent = car.label;
    modelSpec.textContent = car.description;
    modelIndex.textContent = number(active);
    if (focus) buttons[active].focus({ preventScroll: true });
  }

  function onKey(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (e.target instanceof Element && e.target.closest("#dreamRadio, dialog, #driveTools, a")) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      focusItem(active + (e.key === "ArrowDown" ? 1 : -1), true);
    } else if (e.key === "Enter" && !e.repeat) {
      buttons[active].click();
    } else return;
    e.preventDefault();
  }

  function close() {
    window.removeEventListener("keydown", onKey);
    menu.classList.remove("visible");
    preview?.dispose();
    preview = undefined;
  }

  const buttons = CARS.map((car, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "opt";
    button.setAttribute("aria-label", "驾驶 " + car.label + " 出发");
    button.innerHTML = `<span class="optIcon" aria-hidden="true">${number(i)}</span>
      <span class="optLabel">${car.label}<small>${car.powerPS} PS&nbsp;&nbsp;/&nbsp;&nbsp;${car.mass} KG</small></span>
      <svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>`;
    button.onpointerenter = e => { if (e.pointerType === "mouse") focusItem(i, false); };
    button.onfocus = () => focusItem(i, false);
    button.onclick = () => {
      button.blur();
      close();
      start(car);
    };
    choices.appendChild(button);
    return button;
  });

  return {
    show(car: CarSpec) {
      preview ??= createCarPreview(ctx, spawn);
      focusItem(CARS.indexOf(car), false);
      menu.classList.add("visible");
      window.addEventListener("keydown", onKey);
    },
    resize: () => preview?.resize(),
    dispose() {
      close();
      choices.replaceChildren();
    },
  };
}
