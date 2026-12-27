import type { CarSpec } from "./cars";

// An extra zero-density shell above the chassis catches low bridges and
// overhangs. Sections are [height, half width, rear Z, front Z] in body space.
type Section = readonly [number, number, number, number];

export function cabinShape(car: CarSpec) {
  const roof = car.profile ? car.profile.height - .46 :
    car.id === "apex-rs" ? .91 : car.id === "retro-wedge" ? .79 : .75;
  const sections = (): Section[] => {
    switch (car.id) {
      case "sedan": return [[.16,.88,-2.24,2.24],[.44,.86,-2.14,1.22],[roof,.68,-.98,.43]];
      case "suv": return [[.16,.94,-2.33,2.31],[.66,.91,-2.26,1.16],[roof,.78,-1.93,.54]];
      case "pickup": return [[.16,.95,-2.59,2.59],[.76,.94,-2.57,1.28],[roof,.79,-.68,.55]];
      case "minibus": return [[.16,1.05,-3.15,3.14],[2,1,-3.1,2.88],[roof,.68,-1.77,1.05]];
      case "truck": return [[.16,1,-2.9,2.9],[.45,1.06,-2.9,2.9],[1.78,1,-2.9,2.77],[roof,1.06,-2.9,1.02]];
      case "motorcycle": return [[.13,.24,-.81,.72],[.59,.385,-.34,.48],[roof,.15,.03,.36]];
      default: return [[.14,.83,-1.62,1.27],[roof,.61,-.48,.27]];
    }
  };
  const points: number[] = [];
  for (const [y, x, back, front] of sections()) {
    points.push(-x,y,back, x,y,back, -x,y,front, x,y,front);
  }
  return { roof, points: new Float32Array(points) };
}
