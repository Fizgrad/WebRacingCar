import { Color3 } from "../babylon";

/**
 * All tunable parameters that distinguish one car from another. The vehicle
 * physics module is generic over this spec — adding a new car means filling
 * in numbers + a body style, no engine code changes.
 */
export interface CarSpec {
  id: "apex-rs" | "retro-wedge" | "v10-strada";
  label: string;
  description: string;

  // ── geometry ──
  /** Half-extents of the physics collider (cuboid). */
  chassisHalf: { x: number; y: number; z: number };
  /** Mass in kg. */
  mass: number;
  /** Wheel radii. */
  wheelRadiusFront: number;
  wheelRadiusRear: number;
  /** Where the suspension attachment sits on each wheel relative to body center. */
  wheelLocalPos: {
    frontX: number;     // ± offset
    rearX: number;
    frontZ: number;     // ± offset (front +Z, rear -Z)
    rearZ: number;
    y: number;          // attachment height above body center
  };

  // ── suspension ──
  suspensionRest: number;
  suspensionTravel: number;
  suspensionStiffness: number;
  suspensionDamping: number;

  // ── powertrain & controls ──
  maxSteer: number;        // radians
  engineForce: number;     // N peak axle force
  brakeForce: number;
  handbrakeForce: number;
  rollingResistance: number;

  // ── tires ──
  tireLatStiffness: number;
  tireLatMaxMuFront: number;
  tireLatMaxMuRear: number;
  tireLongMaxMuRear: number;
  handbrakeRearGrip: number;       // 0–1 multiplier on rear lateral grip
  powerOverRearScale: number;

  // ── body damping (rapier rigid body) ──
  linearDamping: number;
  angularDamping: number;

  // ── visual ──
  /** Base paint before lighting and clear-coat highlights. */
  bodyColor: Color3;
}

export const APEX_RS: CarSpec = {
  id: "apex-rs",
  label: "Apex RS",
  description:
    "1450 kg • 525 PS NA flat-six RWD • swan-neck wing, huge aero, razor-sharp turn-in.",
  chassisHalf: { x: 0.95, y: 0.16, z: 2.21 },
  mass: 1450,
  wheelRadiusFront: 0.34,
  wheelRadiusRear: 0.36,
  wheelLocalPos: { frontX: 0.82, rearX: 0.84, frontZ: 1.24, rearZ: 1.24, y: 0.12 },

  // Stiffer than the base sports setup — track-focused damper rates.
  suspensionRest: 0.30,
  suspensionTravel: 0.14,
  suspensionStiffness: 46000,
  suspensionDamping: 8800,

  // 525 PS, 470 Nm. Strong brakes (PCCB ceramic).
  maxSteer: 0.58,
  engineForce: 28000,
  brakeForce: 36000,
  handbrakeForce: 18000,
  rollingResistance: 0.011,

  // Massive downforce → high lateral grip everywhere; nose is the sharper
  // end thanks to DRS-tuned splitter + canards.
  tireLatStiffness: 62,
  tireLatMaxMuFront: 1.72,
  tireLatMaxMuRear: 1.62,
  tireLongMaxMuRear: 1.70,
  handbrakeRearGrip: 0.20,
  powerOverRearScale: 0.92,

  linearDamping: 0.09,
  angularDamping: 0.78,        // less yaw damping → more agile

  // Bright green track-special color.
  bodyColor: new Color3(0.51, 0.74, 0.20),
};

// ── Retro Wedge ───────────────────────────────────────────────────────────

export const RETRO_WEDGE: CarSpec = {
  id: "retro-wedge",
  label: "Retro Wedge",
  description: "1100 kg • 478 PS twin-turbo V8 • raw, light, snappy.",
  chassisHalf: { x: 0.97, y: 0.15, z: 2.15 },
  mass: 1100,
  wheelRadiusFront: 0.33,
  wheelRadiusRear: 0.36,
  wheelLocalPos: { frontX: 0.84, rearX: 0.86, frontZ: 1.22, rearZ: 1.18, y: 0.10 },

  suspensionRest: 0.32,
  suspensionTravel: 0.16,
  suspensionStiffness: 32000,
  suspensionDamping: 6500,

  // 478 PS in 1100 kg → strong power-to-weight. Raw and quick.
  maxSteer: 0.52,
  engineForce: 26000,
  brakeForce: 24000,
  handbrakeForce: 14000,
  rollingResistance: 0.008,

  // The retro wedge is twitchy — sharper turn-in, less rear grip.
  tireLatStiffness: 44,
  tireLatMaxMuFront: 1.20,    // more nose bite
  tireLatMaxMuRear: 0.98,     // tail lets go earlier
  tireLongMaxMuRear: 1.42,
  handbrakeRearGrip: 0.16,
  powerOverRearScale: 0.78,    // dramatic but not instant

  linearDamping: 0.07,
  angularDamping: 0.40,        // less yaw damping → snappier

  bodyColor: new Color3(0.92, 0.13, 0.07), // Rosso Corsa
};

// ── V10 Strada ────────────────────────────────────────────────────────────

export const V10_STRADA: CarSpec = {
  id: "v10-strada",
  label: "V10 Strada",
  description:
    "1340 kg • 640 PS NA V10 RWD • razor wedge, huge aero, hyper-quick turn-in.",
  chassisHalf: { x: 0.99, y: 0.15, z: 2.20 },
  mass: 1340,
  wheelRadiusFront: 0.34,
  wheelRadiusRear: 0.36,
  wheelLocalPos: { frontX: 0.87, rearX: 0.89, frontZ: 1.26, rearZ: 1.22, y: 0.10 },

  suspensionRest: 0.30,
  suspensionTravel: 0.14,
  suspensionStiffness: 48000,
  suspensionDamping: 9200,

  // 640 PS / 1340 kg — the strongest power-to-weight of the lineup.
  // Steering is the sharpest of the three, with the strongest brakes.
  maxSteer: 0.60,
  engineForce: 30000,
  brakeForce: 38000,
  handbrakeForce: 18000,
  rollingResistance: 0.011,

  // Front-biased aero: nose really bites, tail is willing to step out under
  // throttle. Front mu is the highest; rear stays lively.
  tireLatStiffness: 64,
  tireLatMaxMuFront: 1.78,
  tireLatMaxMuRear: 1.58,
  tireLongMaxMuRear: 1.65,
  handbrakeRearGrip: 0.18,
  powerOverRearScale: 0.88,

  linearDamping: 0.09,
  angularDamping: 0.72,        // even less yaw damping → very agile

  bodyColor: new Color3(0.96, 0.43, 0.07), // Arancio Borealis
};

// ── registry ──────────────────────────────────────────────────────────────

export const CARS: ReadonlyArray<CarSpec> = [
  APEX_RS,
  RETRO_WEDGE,
  V10_STRADA,
];

export function findCar(id: string): CarSpec | undefined {
  return CARS.find((c) => c.id === id);
}
