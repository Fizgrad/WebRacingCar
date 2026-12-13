import type { DriveAudio } from "./audio";

/** Keep the compact radio in the same place while its faders are open. */
export function mixer(sound: DriveAudio): () => void {
  const toggle = document.querySelector<HTMLButtonElement>("#mixerToggle")!;
  const panel = document.getElementById("mixer")!;
  const music = document.querySelector<HTMLInputElement>("#musicLevel")!;
  const effects = document.querySelector<HTMLInputElement>("#effectsLevel")!;
  const storageKey = "rallydream.volume.";
  const listeners = new AbortController();
  const { signal } = listeners;

  function update() {
    sound.mix(music.valueAsNumber / 100, effects.valueAsNumber / 100);
  }

  for (const input of [music, effects]) {
    const output = panel.querySelector(`output[for="${input.id}"]`)!;
    try {
      const value = localStorage.getItem(storageKey + input.id);
      if (value !== null) input.value = value;
    } catch {
      /* Storage may be disabled. Keep the session controls usable. */
    }
    output.textContent = input.value + "%";
    input.addEventListener(
      "input",
      () => {
        update();
        output.textContent = input.value + "%";
        try {
          localStorage.setItem(storageKey + input.id, input.value);
        } catch {
          /* session only */
        }
      },
      { signal },
    );
  }
  update();

  function open(value: boolean) {
    const active = document.activeElement;
    if (!value && active instanceof HTMLElement && panel.contains(active)) active.blur();
    panel.hidden = !value;
    toggle.setAttribute("aria-expanded", String(value));
  }
  toggle.addEventListener(
    "click",
    (event) => {
      open(panel.hidden);
      if (event.detail > 0) toggle.blur();
    },
    { signal },
  );
  function outside(event: Event) {
    if (!panel.hidden && event.target instanceof Node && !toggle.contains(event.target) && !panel.contains(event.target))
      open(false);
  }
  document.addEventListener("pointerdown", outside, { signal });
  document.addEventListener("focusin", outside, { signal });
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.code === "Escape" && !panel.hidden) {
        open(false);
        event.preventDefault();
        event.stopPropagation();
        // In a race, Space belongs to the handbrake, not a focused button.
        if (document.getElementById("app")?.dataset.mode === "drive") toggle.blur();
        else toggle.focus();
      }
    },
    { signal },
  );
  return () => listeners.abort();
}
