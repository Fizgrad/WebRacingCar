import type { CarSpec } from "./cars";
import type { InputState } from "../game/input";

/** Maximum reverse speed before engine force tapers to zero (m/s). */
const REVERSE_MAX_SPEED = 13;
const WALK_BACK_SPEED = 1.6;
/** Brake becomes reverse only once forward motion is almost stopped (m/s). */
const REVERSE_ENGAGE_SPEED = 0.45;
// A driver who has just stopped gets a moment to release the shared
// brake/reverse pedal. Pressing it again at rest still backs up immediately.
const STOP_PAUSE = .55;
/** Reverse is deliberately shorter/weaker than the forward gear. */
const REVERSE_FORCE_SCALE = 0.55;

export interface LongitudinalCommands {
  /** Forward engine command, normalized to 0..1. */
  forwardDrive: number;
  /** Reverse engine command, normalized to 0..REVERSE_FORCE_SCALE. */
  reverseDrive: number;
  /** Four-wheel service brake command, normalized to 0..1. */
  serviceBrake: number;
}

/**
 * Convert semantic steering input into a positive-Y wheel rotation.
 *
 * The game is right-handed and uses +Z as vehicle-forward. That makes -X the
 * driver's right, so a semantic right input needs a negative Y rotation.
 */
export function steeringAngleForInput(steer: number, maxSteer: number, speedScale = 1): number {
  return -clamp(steer, -1, 1) * maxSteer * Math.max(0, speedScale);
}

/**
 * Arcade brake/reverse selector:
 * - while moving forward, the down/brake control applies the service brakes;
 * - once nearly stopped, continuing to hold it applies reverse drive;
 * - forward throttle takes priority over selecting reverse.
 */
export function resolveLongitudinalCommands(
  throttle: number,
  brakeReverse: number,
  signedForwardSpeed: number,
  allowReverse = true,
  walkBack = false,
): LongitudinalCommands {
  const forwardDrive = clamp(throttle, 0, 1);
  const down = brakeReverse > 0.001 ? Math.min(brakeReverse, 1) : 0;
  const reverseSelected = allowReverse && down > 0 && forwardDrive < 0.05 && signedForwardSpeed <= REVERSE_ENGAGE_SPEED;

  if (!reverseSelected) {
    return {
      forwardDrive: forwardDrive * (1 - down),
      reverseDrive: 0,
      serviceBrake: down,
    };
  }

  const reverseSpeed = Math.max(0, -signedForwardSpeed);
  // Walking a bike out of a parking space uses the same reverse control.
  const speedFactor = clamp(1 - reverseSpeed / (walkBack ? WALK_BACK_SPEED : REVERSE_MAX_SPEED), 0, 1);
  return {
    forwardDrive: 0,
    reverseDrive: down * (walkBack ? .32 : REVERSE_FORCE_SCALE) * speedFactor,
    serviceBrake: walkBack ? down * clamp(reverseSpeed - WALK_BACK_SPEED, 0, 1) : 0,
  };
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Limit steering by available lateral acceleration, not a fixed fraction of
 * lock. At walking pace this becomes the Ackermann bicycle steering model. */
export class DriverControls {
  throttle = 0;
  brake = 0;
  slide = 0;
  steer = 0;
  angle = 0;
  targetYaw = 0;
  // Spawning on a hill starts with the brakes applied until a drive
  // pedal is pressed. It should be safe to look at the map and return.
  holding = true;
  private stopPause = 0;
  private reverseAllowed = false;

  reset(): void {
    this.throttle = this.brake = this.slide = this.steer = this.angle = this.targetYaw = 0;
    this.stopPause = 0;
    this.reverseAllowed = false;
    this.holding = true;
  }

  longitudinal(forwardSpeed: number, walkBack = false): LongitudinalCommands {
    if (this.holding) return { forwardDrive: 0, reverseDrive: 0, serviceBrake: Math.max(.45, this.brake) };
    return resolveLongitudinalCommands(this.throttle, this.brake, forwardSpeed, this.reverseAllowed, walkBack);
  }

  step(dt: number, input: InputState, speed: number, forwardSpeed: number, car: CarSpec): void {
    if (input.throttle > .03 || speed > .6) this.holding = false;
    if (input.brake <= .03) {
      this.stopPause = 0;
      if (this.holding) this.brake = 0;
    } else if (forwardSpeed > REVERSE_ENGAGE_SPEED) {
      this.stopPause = STOP_PAUSE;
    } else {
      this.stopPause = Math.max(0, this.stopPause - dt);
      this.holding = this.stopPause > 0 && speed < .48 && input.throttle <= .03;
    }
    // Ignore a filtered pedal's residual pressure after release.
    this.reverseAllowed = input.brake > .03 && this.stopPause === 0;
    const lift = input.brake > .05 ? 66 : 23;
    const response = input.throttle > this.throttle ? 1 / car.throttleRiseTime : lift;
    this.throttle = approach(this.throttle, input.throttle, response, dt);
    this.brake = approach(this.brake, input.brake, input.brake > this.brake ? 72 : 35, dt);
    this.slide = approach(this.slide, +input.handbrake, input.handbrake ? 16 : 4.7, dt);

    const fast = clamp((speed - 9) / 36, 0, 1);
    const returning = input.steer === 0 || input.steer * this.steer < 0;
    // Turn in promptly through medium-speed corners. Retain a softer centre
    // at motorway speeds so a tap doesn't turn into a lane change.
    const rate = returning ? 15 : 11.4 - fast * 5.1;
    this.steer = approach(this.steer, input.steer, rate, dt);
    const curved = this.steer * (1 - (0.13 + fast * 0.17) * (1 - Math.abs(this.steer)));

    const wheelbase = car.wheelLocalPos.frontZ + car.wheelLocalPos.rearZ;
    const corner = Math.min(1, speed / 10) * (1 - Math.max(this.slide, this.brake));
    const accel = 9.81 * car.tireLatMaxMuRear * (0.99 + 0.17 * corner - 0.29 * this.brake);
    const radius = Math.hypot(wheelbase / Math.tan(car.maxSteer + 0.085), (speed * speed) / accel);
    const turn = Math.atan(wheelbase / radius);
    const bite = Math.min(1, (speed * speed) / 205);
    const lock = turn + bite * (0.023 + corner * 0.018 + 0.075 * this.slide);
    this.angle = steeringAngleForInput(curved, lock);
    this.targetYaw = -curved * (forwardSpeed / radius + Math.sign(forwardSpeed) * this.slide * bite * 0.48);
  }
}

function approach(current: number, target: number, rate: number, dt: number): number {
  if (Math.abs(target - current) < 0.0001) return target;
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}
