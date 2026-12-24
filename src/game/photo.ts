import { Vector3, type FreeCamera } from "../babylon";

interface PhotoHost {
  enter(): Vector3 | undefined;
  leave(): void;
  settings(): void;
  blocked(): boolean;
  ground(x: number, z: number): number;
}

/** Free look shares the driving camera. Keep the physical world and its
 * streaming centre at the stopped car. The surrounding 140 m are loaded. */
export function createPhotography(camera: FreeCamera, canvas: HTMLCanvasElement, host: PhotoHost) {
  const events = new AbortController();
  const options = { signal: events.signal };
  const root = document.getElementById("app")!;
  const tools = document.getElementById("photoTools")!;
  const lens = document.getElementById("photoLens")!;
  const status = document.getElementById("photoStatus")!;
  const keys = new Set<string>();
  const origin = new Vector3(), delta = new Vector3();
  let active = false, shutter = false, notifyUntil = 0, id = -1, x = 0, y = 0;

  function clear() {
    keys.clear();
    id = -1;
    for (const button of tools.querySelectorAll(".pressed")) button.classList.remove("pressed");
  }
  function zoom(factor: number) {
    camera.fov = Math.max(.24, Math.min(1.34, camera.fov * factor));
    lens.textContent = Math.round(camera.fov * 180 / Math.PI) + "°";
  }
  function toggle() {
    if (host.blocked()) return;
    if (active) {
      active = shutter = false;
      tools.hidden = true;
      root.classList.remove("photograph");
      clear();
      host.leave();
      return;
    }
    const at = host.enter();
    if (!at) return;
    origin.copyFrom(at);
    active = true;
    camera.minZ = .15;
    tools.hidden = false;
    root.classList.add("photograph");
    status.textContent = "";
    zoom(1);
    canvas.focus({ preventScroll:true });
  }
  function focus() {
    origin.subtractToRef(camera.position, delta);
    camera.rotation.set(-Math.atan2(delta.y,Math.hypot(delta.x,delta.z)), Math.atan2(delta.x,delta.z), 0);
  }
  function look(dx: number, dy: number) {
    const f = camera.fov / Math.max(260, canvas.clientHeight);
    camera.rotation.x = Math.max(-1.535,Math.min(1.535,camera.rotation.x + dy*f));
    camera.rotation.y -= dx*f;
  }
  function capture() { shutter = true; }
  function onClick(name: string, action: () => void) {
    const button = document.getElementById(name)!;
    button.addEventListener("click", () => {
      button.blur();
      action();
    }, options);
  }
  onClick("openPhoto", toggle);
  onClick("leavePhoto", toggle);
  onClick("photoFocus", focus);
  onClick("photoSettings", () => { clear(); host.settings(); });
  onClick("capture", capture);
  onClick("zoomPhotoIn", () => zoom(.861));
  onClick("zoomPhotoOut", () => zoom(1/.861));

  const movement = ["KeyW","KeyA","KeyS","KeyD","KeyQ","KeyE","ShiftLeft","ShiftRight",
    "ArrowLeft","ArrowRight","ArrowUp","ArrowDown"];
  window.addEventListener("keydown", e => {
    if (!active || e.ctrlKey || e.metaKey || e.altKey || host.blocked()) return;
    if (e.code === "F2") { clear(); return; }
    if (e.code === "Tab" || e.code === "Enter" || (e.code === "Space" && e.target instanceof HTMLButtonElement)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (movement.includes(e.code)) keys.add(e.code);
    if (e.repeat) return;
    if (e.code === "KeyP" || e.code === "Escape") toggle();
    if (e.code === "KeyH") tools.hidden = !tools.hidden;
    if (e.code === "KeyF") focus();
    if (e.code === "Space") capture();
    if (e.code === "Equal") zoom(.861);
    if (e.code === "Minus") zoom(1/.861);
  }, { ...options, capture:true });
  window.addEventListener("keyup", e => keys.delete(e.code), options);
  window.addEventListener("blur", clear, options);

  for (const button of tools.querySelectorAll<HTMLButtonElement>("[data-key]")) {
    const code = button.dataset.key!;
    button.addEventListener("pointerdown", e => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      button.classList.add("pressed");
      keys.add(code);
    }, options);
    button.addEventListener("lostpointercapture", () => {
      keys.delete(code);
      button.classList.remove("pressed");
    }, options);
  }
  canvas.addEventListener("wheel", e => {
    if (!active) return;
    e.preventDefault();
    zoom(Math.exp(Math.max(-.23,Math.min(.23,e.deltaY*.001))));
  }, { ...options, passive:false });
  canvas.addEventListener("pointerdown", e => {
    if (!active || id >= 0) return;
    if (tools.hidden && e.pointerType === "touch") tools.hidden = false;
    canvas.setPointerCapture(e.pointerId);
    id = e.pointerId;
    x = e.clientX;
    y = e.clientY;
  }, options);
  canvas.addEventListener("pointermove", e => {
    if (id !== e.pointerId) return;
    look(e.clientX-x, e.clientY-y);
    x = e.clientX;
    y = e.clientY;
  }, options);
  canvas.addEventListener("lostpointercapture", e => { if (id === e.pointerId) id = -1; }, options);

  function axis(plus: string, minus: string) {
    return Number(keys.has(plus)) - Number(keys.has(minus));
  }
  function update(dt: number) {
    if (performance.now() > notifyUntil && status.textContent) status.textContent = "";
    if (!keys.size) return;
    look(axis("ArrowRight","ArrowLeft") * 480*dt, axis("ArrowDown","ArrowUp") * 480*dt);
    const forward = axis("KeyW","KeyS"), across = axis("KeyA","KeyD"), rise = axis("KeyE","KeyQ");
    const speed = (keys.has("ShiftLeft") || keys.has("ShiftRight")) ? 33 : 9;
    const step = dt * speed / Math.max(1,Math.hypot(forward,across,rise));
    const { x: pitch, y: yaw } = camera.rotation;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const ahead = forward * Math.cos(pitch);
    const p = camera.position;
    p.x += (sin*ahead + cos*across)*step;
    p.z += (cos*ahead - sin*across)*step;
    p.y += (rise - forward*Math.sin(pitch))*step;
    p.subtractToRef(origin, delta);
    if (delta.lengthSquared() > 140*140) delta.normalize().scaleAndAddToRef(140,p.copyFrom(origin));
    p.y = Math.max(.6, host.ground(p.x,p.z)+.45, p.y);
  }

  /** Capture the completed WebGL frame while the back buffer is valid.
   * All viewfinder elements live in the DOM and stay out of the PNG. */
  function afterRender() {
    if (!shutter) return;
    shutter = false;
    canvas.toBlob(blob => {
      if (events.signal.aborted) return;
      if (blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "奉节-" + new Date().toISOString().replace(/[:.]/g,"-") + ".png";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
      status.textContent = blob ? "照片已导出" : "照片导出失败";
      notifyUntil = performance.now() + 1800;
    }, "image/png");
  }

  return {
    get active() { return active; },
    toggle, update, afterRender,
    dispose() {
      events.abort();
      root.classList.remove("photograph");
      tools.hidden = true;
    },
  };
}
