import type { CarSpec } from "./cars";
import type { LongitudinalCommands } from "./controlLogic";

/** Forces at a single contact patch, in N. Reuse one output for all four
 * wheels; bounds scale with both actual suspension load and tyre compound. */
export class TyrePatch {
  lateral = 0;
  longitudinal = 0;
  scrub = 0;

  constructor(private readonly car: CarSpec) {}

  solve(
    rear: boolean,
    load: number,
    forward: number,
    across: number,
    drive: number,
    commands: LongitudinalCommands,
    slide: number,
    meadow: boolean,
  ): void {
    const { car } = this;
    const { forwardDrive: throttle, serviceBrake: brake } = commands;
    const grip = meadow ? 0.7 : 1;
    const slip = -across / Math.max(6, Math.abs(forward));
    const handbrake = rear ? slide : 0;
    const loose = Math.min(1, Math.max(0, (Math.abs(slip) - 0.11) * 7));
    const powerGrip = rear ? 1 - throttle * (1 - car.powerOverRearScale) * (1 + 0.55 * loose) : 1;
    // Additional lateral bite on pavement only; the handbrake still breaks
    // rear traction and braking still shares the same friction ellipse.
    const bite = meadow ? 1 : 1 + 0.18 * (1 - Math.max(slide, brake));
    const sideGrip = (rear ? car.tireLatMaxMuRear : car.tireLatMaxMuFront) * bite;
    const maxSide = load * grip * sideGrip * powerGrip * (1 - handbrake * (1 - car.handbrakeRearGrip));
    // Give a firm pedal more bite at highway speeds. This arcade boost
    // affects only service braking on pavement. It fades out below 72 km/h.
    const fast = Math.min(1, Math.max(0, (Math.abs(forward) - 20) / 34));
    const boost = meadow ? 1 : 1 + car.fastBrakeBoost * brake * fast * fast * (3 - 2 * fast);
    const maxLong = load * grip * (rear ? car.tireLongMaxMuRear : car.tireLatMaxMuFront) * boost;

    // ABS: reserve room to steer while slowing down. Don't reverse a slow
    // wheel in one tick, but keep useful braking force down to walking pace.
    // Distribute brake force according to the normal load on each tyre.
    // An equal split wastes front grip just as weight moves forward.
    const share = load / (car.mass * 9.81);
    const braking = brake * car.brakeForce * share * 1.05 * boost + handbrake * car.handbrakeForce * 0.3;
    const stop = Math.min(braking, (Math.abs(forward) * car.mass) / 0.32, maxLong * (.89 + .03 * brake));
    // In a power slide the rear wheels must still do some driving; otherwise
    // lateral saturation starves the engine and the car bogs halfway around.
    const spinning = rear ? Math.min(0.5 * loose, Math.max(0, (drive * 0.5) / maxLong)) : 0;
    const reserved = Math.max(stop / maxLong, spinning * (1 - handbrake));
    const limit = maxSide * Math.sqrt(1 - reserved * reserved);
    this.lateral = limit * Math.tanh((car.tireLatStiffness * bite * slip * load) / limit);

    // Spend only the remaining friction ellipse on propulsion. Pulling the
    // handbrake decouples drive progressively, even with the gas held down.
    const used = this.lateral / maxSide;
    const budget = maxLong * Math.sqrt(Math.max(0, 1 - used * used));
    const rolling = car.rollingResistance + (meadow ? 0.061 + 0.002 * Math.abs(forward) : 0);
    const resistance = load * rolling * Math.min(1, Math.abs(forward));
    const requested = (rear ? drive * 0.5 * (1 - handbrake) : 0) - Math.sign(forward) * (stop + resistance);
    this.longitudinal = Math.max(-budget, Math.min(budget, requested));

    // Report audible scrub only beyond ordinary cornering slip. A locked
    // rear tyre also leaves a mark when sliding in a straight line.
    this.scrub = Math.min(1, Math.max(0, (Math.abs(slip) - 0.056) * 3.1, handbrake * 0.73));
  }
}
