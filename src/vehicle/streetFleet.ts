import { Color3 } from "../babylon";
import type { CarSpec } from "./cars";

export type StreetId = "sedan" | "suv" | "pickup" | "minibus" | "truck" | "motorcycle";

export interface StreetProfile {
  /** Overall height above ground, tyre section width and forward camera [y,z] relative to the body. */
  height: number;
  tyreWidth: number;
  camera: [number, number];
}

interface StreetSetup extends Pick<CarSpec, "label" | "description" | "mass" | "powerPS" | "redline" |
  "gears" | "maxSteer" | "fastBrakeBoost" | "wheelPowerFactor" | "maxAxleTorque" | "throttleRiseTime" | "shiftTime" | "drag"> {
  id: StreetId;
  /** Length, width and height in metres. */
  size: [number, number, number];
  /** Half track, front and rear axle distances, tyre radius and width in metres. */
  wheels: [number, number, number, number, number];
  camera: StreetProfile["camera"];
  paint: [number, number, number];
  springSag: number;
  grip: number;
  brakeDeceleration: number;
}

// Fictional road vehicles in running order. Match spring load to mass so the
// same 46 cm body datum works in the parked preview and on the suspension.
function streetCar(setup: StreetSetup): CarSpec {
  const { size, wheels, camera, paint, springSag, grip, brakeDeceleration, ...car } = setup;
  const [length, width, height] = size;
  const [track, frontZ, rearZ, radius, tyreWidth] = wheels;
  const { mass, id } = car;
  const bike = id === "motorcycle";
  const heavy = id === "truck" || id === "minibus";
  const mount = .1;
  const stiffness = mass * 9.81 / (4 * springSag);
  return {
    ...car,
    profile: { height, tyreWidth, camera },
    chassisHalf: { x: width / 2, y: bike ? .14 : .18, z: length / 2 },
    wheelLocalPos: { frontX: track, rearX: track, frontZ, rearZ, y: mount },
    wheelRadiusFront: bike ? .305 : radius,
    wheelRadiusRear: bike ? .315 : radius,
    suspensionRest: .46 + mount - radius + springSag,
    suspensionTravel: springSag + .085,
    suspensionStiffness: stiffness,
    suspensionDamping: .79 * Math.sqrt(mass * stiffness),
    cylinders: bike ? 2 : 4,
    brakeForce: mass * brakeDeceleration,
    handbrakeForce: mass * (bike ? 5 : 8),
    rollingResistance: heavy ? .014 : .012,
    tireLatStiffness: bike ? 20 : heavy ? 15 : 17,
    tireLatMaxMuFront: grip,
    tireLatMaxMuRear: grip + (bike ? .08 : .03),
    tireLongMaxMuRear: grip + .12,
    handbrakeRearGrip: bike ? .48 : .29,
    powerOverRearScale: bike ? .96 : .91,
    linearDamping: .006,
    angularDamping: heavy ? 1.16 : .84,
    bodyColor: new Color3(...paint),
  };
}

export const streetFleet = [
  streetCar({
    id: "sedan", label: "清风轿车", description: "1.6 L 四缸　/　轻快通勤",
    size: [4.60, 1.80, 1.46], wheels: [.76, 1.36, 1.34, .32, .21], camera: [.97, .98],
    paint: [.94, .945, .93], mass: 1350, powerPS: 132, redline: 6500,
    gears: [46, 85, 126, 165, 202], maxAxleTorque: 2160, wheelPowerFactor: .7823, drag: .3162,
    throttleRiseTime: .18, shiftTime: .27, maxSteer: .60, springSag: .094, fastBrakeBoost: .354, grip: 1.08, brakeDeceleration: 6.86,
  }),
  streetCar({
    id: "suv", label: "云岭 SUV", description: "2.0 T 四缸　/　高坐姿",
    size: [4.76, 1.90, 1.76], wheels: [.80, 1.40, 1.37, .37, .245], camera: [1.20, 1.06],
    paint: [.095, .395, .356], mass: 1798, powerPS: 265, redline: 6200,
    gears: [49, 84, 125, 162, 201, 255], maxAxleTorque: 3849, wheelPowerFactor: .853, drag: .312,
    throttleRiseTime: .18, shiftTime: .25, maxSteer: .60, springSag: .11, fastBrakeBoost: .05, grip: 1.04, brakeDeceleration: 9.32,
  }),
  streetCar({
    id: "pickup", label: "山途皮卡", description: "2.3 T 柴油　/　双排长轴",
    size: [5.32, 1.93, 1.84], wheels: [.81, 1.57, 1.53, .39, .265], camera: [1.28, 1.16],
    paint: [.88, .65, .30], mass: 2161, powerPS: 182, redline: 4400,
    gears: [38, 66, 96, 128, 157, 195], maxAxleTorque: 2984, wheelPowerFactor: .8828, drag: .4817,
    throttleRiseTime: .22, shiftTime: .35, maxSteer: .61, springSag: .105, fastBrakeBoost: .30, grip: 1, brakeDeceleration: 7.03,
  }),
  streetCar({
    id: "minibus", label: "夔州中巴", description: "19 座客车　/　绵缓转向",
    size: [6.40, 2.10, 2.72], wheels: [.88, 1.90, 1.80, .385, .245], camera: [1.34, 3.26],
    paint: [.94, .89, .77], mass: 4070, powerPS: 176, redline: 3700,
    gears: [28, 49, 72, 97, 125], maxAxleTorque: 4490, wheelPowerFactor: .828, drag: 1.6714,
    throttleRiseTime: .30, shiftTime: .43, maxSteer: .65, springSag: .113, fastBrakeBoost: .56, grip: .97, brakeDeceleration: 7.034,
  }),
  streetCar({
    id: "truck", label: "江运厢式货车", description: "平头轻卡　/　低挡牵引",
    size: [5.90, 2.12, 2.94], wheels: [.90, 1.85, 1.50, .39, .25], camera: [1.34, 2.99],
    paint: [.126, .408, .76], mass: 4490, powerPS: 165, redline: 3500,
    gears: [24, 43, 64, 88, 130], maxAxleTorque: 5110, wheelPowerFactor: .97, drag: 1.446,
    throttleRiseTime: .27, shiftTime: .46, maxSteer: .65, springSag: .095, fastBrakeBoost: .56, grip: .96, brakeDeceleration: 7.245,
  }),
  streetCar({
    id: "motorcycle", label: "赤羽摩托车", description: "双缸街车　/　随弯倾斜",
    size: [2.08, .78, 1.64], wheels: [.046, .73, .71, .31, .15], camera: [1.04, .45],
    paint: [.93, .16, .135], mass: 265, powerPS: 48, redline: 10500,
    gears: [58, 87, 111, 136, 160, 188], maxAxleTorque: 553, wheelPowerFactor: .92, drag: .332,
    throttleRiseTime: .115, shiftTime: .14, maxSteer: .50, springSag: .074, fastBrakeBoost: .56, grip: 1.26, brakeDeceleration: 10.3,
  }),
];
