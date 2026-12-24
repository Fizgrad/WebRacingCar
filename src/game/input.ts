export interface InputState {
  throttle: number; // 0..1
  brake: number; // 0..1; service brake, then reverse once nearly stopped
  steer: number; // -1..1 (left negative, right positive)
  handbrake: boolean;
  reset: boolean;
}

/**
 * Touch input bound to on-screen pedals (throttle / brake) and device-
 * orientation tilt for steering. Coexists with keyboard input — whichever
 * source has the strongest signal each frame wins.
 *
 * iOS Safari hides DeviceOrientationEvent behind a permission prompt that
 * can only be requested from a user gesture. We expose `requestMotion()` so
 * the UI can call it from a button tap.
 */
export interface MobileBindings {
  /** Bind a DOM element as the throttle pedal (held = 1, released = 0). */
  bindThrottle(el: HTMLElement): void;
  /** Bind a DOM element as the brake pedal. */
  bindBrake(el: HTMLElement): void;
  /** Bind a DOM element as the left steering control. */
  bindSteerLeft(el: HTMLElement): void;
  /** Bind a DOM element as the right steering control. */
  bindSteerRight(el: HTMLElement): void;
  /** Bind a DOM element as the handbrake control. */
  bindHandbrake(el: HTMLElement): void;
  /** Release every held touch control when leaving drive mode. */
  releaseTouchControls(): void;
  /** Request DeviceOrientation permission (iOS) and start tilt steering. */
  requestMotion(): Promise<boolean>;
  /** True once tilt steering is actively receiving data. */
  isTiltActive(): boolean;
}

/**
 * Map a tilt angle (γ, degrees) into a steering value in -1..1.
 * Below the dead zone we return 0 to avoid drift; past the full-lock angle
 * we clamp. The shape between is linear — easy to predict while driving.
 */
function tiltToSteer(gammaDeg: number, deadDeg: number, fullDeg: number): number {
  const a = Math.abs(gammaDeg);
  if (a < deadDeg) return 0;
  const t = Math.min(1, (a - deadDeg) / (fullDeg - deadDeg));
  return gammaDeg < 0 ? -t : t;
}

function readLandscapeAwareTilt(e: DeviceOrientationEvent): number | null {
  const angle = screen.orientation?.angle ?? getLegacyOrientationAngle();
  const beta = e.beta;
  const gamma = e.gamma;
  if ((angle === 90 || angle === -270) && beta != null) return beta;
  if ((angle === -90 || angle === 270) && beta != null) return -beta;
  if (gamma != null) return gamma;
  if (beta != null) return beta;
  return null;
}

function getLegacyOrientationAngle(): number {
  const w = window as Window & { orientation?: number };
  return typeof w.orientation === "number" ? w.orientation : 0;
}

export class Input implements MobileBindings {
  private keys = new Set<string>();
  private padBlocked = false;
  private padResetHeld = false;
  state: InputState = {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    reset: false,
  };

  // Touch button hold states.
  private touchThrottle = 0;
  private touchBrake = 0;
  private touchSteerLeft = 0;
  private touchSteerRight = 0;
  private touchHandbrake = 0;
  private cleanupFns: Array<() => void> = [];
  private clearTouchFns: Array<() => void> = [];

  // Tilt steering.
  private tiltActive = false;
  private tiltSteer = 0;
  private tiltNeutral: number | null = null;
  private readonly tiltDeadDeg = 4;
  private readonly tiltFullDeg = 28;

  constructor() {
    window.addEventListener("keydown", this.onDown);
    window.addEventListener("keyup", this.onUp);
    window.addEventListener("blur", this.clear);
  }

  private onDown = (e: KeyboardEvent) => {
    if (e.target instanceof Element && e.target.closest("dialog, #photoTools")) return;
    if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
    if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
    this.keys.add(e.code);
    if (e.code === "KeyR" && !e.repeat) this.state.reset = true;
  };
  private onUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  clear = () => {
    this.keys.clear();
    this.releaseTouchControls();
    this.state.throttle = this.state.brake = this.state.steer = 0;
    this.state.handbrake = this.state.reset = false;
  };

  // ── touch pedals ────────────────────────────────────────────────────────

  bindThrottle(el: HTMLElement): void {
    this.bindHoldButton(el, (v) => { this.touchThrottle = v; });
  }
  bindBrake(el: HTMLElement): void {
    this.bindHoldButton(el, (v) => { this.touchBrake = v; });
  }
  bindSteerLeft(el: HTMLElement): void {
    this.bindHoldButton(el, (v) => { this.touchSteerLeft = v; });
  }
  bindSteerRight(el: HTMLElement): void {
    this.bindHoldButton(el, (v) => { this.touchSteerRight = v; });
  }
  bindHandbrake(el: HTMLElement): void {
    this.bindHoldButton(el, (v) => { this.touchHandbrake = v; });
  }

  releaseTouchControls(): void {
    for (const clearTouch of this.clearTouchFns) clearTouch();
  }

  private bindHoldButton(el: HTMLElement, set: (v: number) => void): void {
    const pointers = new Set<number>();
    const update = () => {
      const held = pointers.size > 0;
      set(held ? 1 : 0);
      el.classList.toggle("pressed", held);
      el.setAttribute("aria-pressed", held ? "true" : "false");
    };
    const press = (e: PointerEvent) => {
      e.preventDefault();
      pointers.add(e.pointerId);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* Pointer capture is an enhancement; held state still works without it. */
      }
      update();
    };
    const release = (e: PointerEvent) => {
      e.preventDefault();
      if (!pointers.delete(e.pointerId)) return;
      update();
    };
    const clearTouch = () => {
      pointers.clear();
      update();
    };
    const preventContext = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("lostpointercapture", release);
    el.addEventListener("contextmenu", preventContext);
    this.clearTouchFns.push(clearTouch);
    this.cleanupFns.push(() => {
      clearTouch();
      el.removeEventListener("pointerdown", press);
      el.removeEventListener("pointerup", release);
      el.removeEventListener("pointercancel", release);
      el.removeEventListener("lostpointercapture", release);
      el.removeEventListener("contextmenu", preventContext);
    });
  }

  // ── tilt steering ───────────────────────────────────────────────────────

  async requestMotion(): Promise<boolean> {
    type IOSDOE = typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<"granted" | "denied">;
    };
    const DOE = window.DeviceOrientationEvent as IOSDOE | undefined;
    if (!DOE) return false;
    try {
      if (typeof DOE.requestPermission === "function") {
        const res = await DOE.requestPermission();
        if (res !== "granted") return false;
      }
    } catch {
      return false;
    }
    window.removeEventListener("deviceorientation", this.onOrientation, true);
    window.addEventListener("deviceorientation", this.onOrientation, true);
    this.tiltNeutral = null;
    this.tiltActive = true;
    return true;
  }

  isTiltActive(): boolean {
    return this.tiltActive;
  }

  private onOrientation = (e: DeviceOrientationEvent) => {
    const raw = readLandscapeAwareTilt(e);
    if (raw == null) return;
    if (this.tiltNeutral == null) this.tiltNeutral = raw;
    this.tiltSteer = tiltToSteer(raw - this.tiltNeutral, this.tiltDeadDeg, this.tiltFullDeg);
    this.tiltActive = true;
  };

  // ── per-frame update ────────────────────────────────────────────────────

  /** Some embedded browsers deny Gamepad access. Leave keyboard, touch
   * and tilt unaffected there, and don't keep throwing on every frame. */
  private controller(): Gamepad | undefined {
    if (this.padBlocked || !navigator.getGamepads || !document.hasFocus()) return;
    try {
      for (const pad of navigator.getGamepads()) {
        if (pad?.connected && pad.mapping === "standard") return pad;
      }
    } catch {
      this.padBlocked = true;
    }
  }

  update() {
    const pad = this.controller();
    const trigger = (index: number) => Math.max(0, ((pad?.buttons[index]?.value ?? 0) - .035) / .965);
    const stick = pad?.axes[0] ?? 0;
    const steering = Math.sign(stick) * Math.max(0, (Math.abs(stick) - .102) / .898);
    const up = this.keys.has("KeyW") || this.keys.has("ArrowUp");
    const down = this.keys.has("KeyS") || this.keys.has("ArrowDown");
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight");

    // Throttle/brake: whichever source is pressing harder wins.
    this.state.throttle = Math.max(up ? 1 : 0, this.touchThrottle, trigger(7));
    this.state.brake = Math.max(down ? 1 : 0, this.touchBrake, trigger(6));

    // Explicit direction buttons override analog steering.
    let target: number;
    if (left || right) {
      target = (left ? -1 : 0) + (right ? 1 : 0);
    } else if (this.touchSteerLeft || this.touchSteerRight) {
      target = -this.touchSteerLeft + this.touchSteerRight;
    } else if (steering !== 0) {
      target = steering;
    } else if (this.tiltActive) {
      target = this.tiltSteer;
    } else {
      target = 0;
    }

    // Vehicle response is integrated on physics ticks, independent of the display rate.
    this.state.steer = target;

    this.state.handbrake = this.keys.has("Space") || this.touchHandbrake > 0 || !!pad?.buttons[0]?.pressed;
    const reset = !!pad?.buttons[3]?.pressed;
    if (reset && !this.padResetHeld) this.triggerReset();
    this.padResetHeld = reset;
  }

  consumeReset(): boolean {
    const r = this.state.reset;
    this.state.reset = false;
    return r;
  }

  triggerReset(): void {
    this.state.reset = true;
  }

  dispose() {
    window.removeEventListener("keydown", this.onDown);
    window.removeEventListener("keyup", this.onUp);
    window.removeEventListener("blur", this.clear);
    window.removeEventListener("deviceorientation", this.onOrientation, true);
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns = [];
    this.clearTouchFns = [];
  }
}
