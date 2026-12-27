import type { CarSpec } from "./cars";

const IDLE = 900;
const WATTS_PER_PS = 735.5;

/** A short torque cut and the same slipping clutch drive the tyres, tach and sound.
 * Hysteresis prevents hunting between two ratios in a long bend. */
export class Powertrain {
  gear = 1;
  rpm = IDLE;
  load = 0;
  overrun = 0;
  private shifting = 0;

  constructor(private readonly car: CarSpec) {}

  reset(): void {
    this.gear = 1;
    this.rpm = IDLE;
    this.overrun = this.load = this.shifting = 0;
  }

  /** Return signed force at the driven axle in N. Speed in m/s. */
  step(dt: number, speed: number, forward: number, reverse: number): number {
    const { gears, redline, powerPS, shiftTime } = this.car;
    const kmh = Math.abs(speed) * 3.6;
    const previous = this.gear;
    if (reverse > 0 || (speed < -0.5 && !forward)) {
      this.gear = -1;
    } else {
      this.gear = Math.max(1, previous);
      while (this.gear < gears.length && kmh > gears[this.gear - 1]) this.gear++;
      while (this.gear > 1 && kmh < gears[this.gear - 2] * 0.84) this.gear--;
    }
    if (previous !== this.gear && previous > 0 && this.gear > 0) this.shifting = shiftTime;
    const clutch = 1 - (0.65 * this.shifting) / shiftTime;
    this.shifting = Math.max(0, this.shifting - dt);
    this.load = Math.max(forward, reverse) * clutch;
    const top = this.gear === -1 ? 54 : gears[this.gear - 1];
    const fraction = kmh / top;
    const freeRev = IDLE + this.load * redline * 0.28;
    const target = Math.min(redline, Math.max(freeRev, redline * fraction));
    this.rpm += (target - this.rpm) * (1 - Math.exp(-dt * 22));

    // Engine braking in N, strongest in the short gears. Fade it at
    // walking pace so coasting to rest never produces a reversing impulse.
    const coast = 1 - Math.min(1, (forward + reverse) * 3);
    this.overrun =
      this.car.mass * coast * clutch * (0.34 + (0.53 * gears[0]) / top) * Math.min(1, Math.abs(speed) * 2);
    const ratio = Math.max(0.35, this.rpm / redline);
    const torque = 1.14 - 1.1 * (ratio - 0.62) ** 2;
    const limiter = Math.max(0, Math.min(1, (1.025 - fraction) * 40));
    const power = powerPS * WATTS_PER_PS * this.car.wheelPowerFactor;
    const force = torque * power / (gears[Math.max(0, this.gear - 1)] / 3.6);
    // Manage rear axle torque in short gears before applying pedal demand.
    // This keeps half throttle distinct from full throttle at low speeds.
    // The tyres still determine how much of that force reaches the road.
    const available = Math.min(force, this.car.maxAxleTorque / this.car.wheelRadiusRear);
    return (forward * available - reverse * force) * clutch * limiter;
  }
}
