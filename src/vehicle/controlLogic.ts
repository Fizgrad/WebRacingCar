/** Maximum reverse speed before engine force tapers to zero (m/s). */
const REVERSE_MAX_SPEED = 13;
/** Brake becomes reverse only once forward motion is almost stopped (m/s). */
const REVERSE_ENGAGE_SPEED = 0.45;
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
export function steeringAngleForInput(
  steer: number,
  maxSteer: number,
  speedScale: number,
): number {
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
): LongitudinalCommands {
  const forwardDrive = clamp(throttle, 0, 1);
  const down = clamp(brakeReverse, 0, 1);
  const reverseSelected =
    down > 0 &&
    forwardDrive < 0.05 &&
    signedForwardSpeed <= REVERSE_ENGAGE_SPEED;

  if (!reverseSelected) {
    return {
      forwardDrive,
      reverseDrive: 0,
      serviceBrake: down,
    };
  }

  const reverseSpeed = Math.max(0, -signedForwardSpeed);
  const speedFactor = clamp(1 - reverseSpeed / REVERSE_MAX_SPEED, 0, 1);
  return {
    forwardDrive,
    reverseDrive: down * REVERSE_FORCE_SCALE * speedFactor,
    serviceBrake: 0,
  };
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
