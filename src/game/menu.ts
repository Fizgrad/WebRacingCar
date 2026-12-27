import { CARS, type CarSpec } from "../vehicle/cars";
import { createCarPreview } from "./carPreview";
import type { RenderContext } from "../render/scene";
import type { Vector3 } from "../babylon";

/** A single live car preview serves both the river drive and the grid. */
export function createMenu(
  ctx: RenderContext,
  menu: HTMLElement,
  spawn: { position: Vector3; yaw: number },
  start: (car: CarSpec) => void,
) {
  const events = new AbortController();
  const options = { signal: events.signal };
  const modes = Array.from(menu.querySelectorAll<HTMLButtonElement>(".choices button"));
  const picker = menu.querySelector<HTMLSelectElement>("#menuCar")!;
  const name = menu.querySelector<HTMLElement>(".modelName")!;
  const description = menu.querySelector<HTMLElement>(".modelSpec")!;
  const index = menu.querySelector<HTMLElement>(".modelIndex")!;
  const choice = menu.querySelector<HTMLElement>("#carChoice")!;
  const stats = menu.querySelector<HTMLElement>("#carStats")!;
  let preview: ReturnType<typeof createCarPreview> | undefined;
  let mode = 0;
  picker.replaceChildren(...CARS.map(car => new Option(car.label, car.id)));

  function selectCar(i: number) {
    picker.selectedIndex = (i + CARS.length) % CARS.length;
    const car = CARS[picker.selectedIndex];
    preview?.select(car);
    choice.textContent = name.textContent = car.label;
    description.textContent = car.description;
    index.textContent = [picker.selectedIndex + 1, CARS.length].map(n => String(n).padStart(2, "0")).join(" / ");
    stats.textContent = car.powerPS + " PS　/　" + car.mass + " KG";
  }

  function highlight(i: number) {
    mode = (i + modes.length) % modes.length;
    modes.forEach((button, idx) => button.classList.toggle("current", mode === idx));
  }

  function onKey(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (e.target instanceof Element && e.target.closest("#dreamRadio, dialog, #driveTools, select, a")) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      highlight(mode + (e.key === "ArrowDown" ? 1 : -1));
      modes[mode].focus({ preventScroll: true });
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      selectCar(picker.selectedIndex + (e.key === "ArrowRight" ? 1 : -1));
    } else if (e.key === "Enter" && !e.repeat) {
      if (e.target instanceof Element && e.target.closest(".garage")) return;
      modes[mode].click();
    } else return;
    e.preventDefault();
  }

  function close() {
    window.removeEventListener("keydown", onKey);
    menu.classList.remove("visible");
    preview?.dispose();
    preview = undefined;
  }

  modes.forEach((button, i) => {
    button.addEventListener("pointerenter", e => {
      if (e.pointerType === "mouse") highlight(i);
    }, options);
    button.addEventListener("focus", () => highlight(i), options);
  });
  menu.querySelector("#roam")!.addEventListener("click", () => {
    close();
    start(CARS[picker.selectedIndex]);
  }, options);
  picker.addEventListener("change", () => {
    selectCar(picker.selectedIndex);
    modes[mode].focus({ preventScroll: true });
  }, options);
  for (const [id, step] of [["#previousCar", -1], ["#nextCar", 1]] as const) {
    menu.querySelector<HTMLButtonElement>(id)!.addEventListener("click", e => {
      selectCar(picker.selectedIndex + step);
      if (e.detail) modes[mode].focus({ preventScroll: true });
    }, options);
  }

  return {
    close,
    get car() { return CARS[picker.selectedIndex]; },
    show(car: CarSpec) {
      preview ??= createCarPreview(ctx, spawn);
      selectCar(CARS.indexOf(car));
      highlight(0);
      menu.classList.add("visible");
      window.addEventListener("keydown", onKey);
    },
    resize: () => preview?.resize(),
    dispose() {
      close();
      events.abort();
    },
  };
}
