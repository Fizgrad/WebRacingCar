import { Scene, TransformNode } from "../babylon";
import type { Daylight } from "../render/daylight";
import type { StreetShade } from "../render/streetShade";
import type { CarSpec } from "./cars";
import { buildBody } from "./bodywork";
import { carFinish, carShadow } from "./finish";
import { buildWheel } from "./wheels";
import { buildRoadCar } from "./roadCars";
import { buildCommercial } from "./commercial";
import { addRider, buildMotorcycle, buildMotorcycleWheel } from "./motorcycle";

function bodywork(car: CarSpec) {
  switch (car.id) {
    case "sedan": case "suv": case "pickup": return buildRoadCar(car);
    case "minibus": case "truck": return buildCommercial(car);
    case "motorcycle": return buildMotorcycle(car);
    default: return buildBody(car);
  }
}

/** Preview and race share all geometry. In a race the wheels are moved in
 * world space by the four suspension rays, independently of body roll. */
export function createCarModel(scene: Scene, daylight: Daylight, car: CarSpec, shade?: StreetShade) {
  const root = new TransformNode(`${car.id}.root`, scene);
  const finish = carFinish(scene, daylight, car, shade);
  const bike = car.id === "motorcycle";
  const panels = bodywork(car);
  const panelVertices = panels.vertexCount;
  if (bike) addRider(panels);
  const shell = panels.mesh(`${car.id}.body`, scene, finish);
  shell.parent = root;
  const { shadow, projection } = carShadow(scene, car, daylight);
  const wheels = (bike ? [0, 2] : [0, 1, 2, 3]).map((i) => {
    const side = i % 2 ? -1 : 1;
    const rear = i >= 2;
    const radius = rear ? car.wheelRadiusRear : car.wheelRadiusFront;
    const rim = bike ? buildMotorcycleWheel(radius, rear) : buildWheel(car, side, rear);
    const mesh = rim.mesh(`${car.id}.wheel.${i}`, scene, finish);
    const w = car.wheelLocalPos;
    mesh.position.set(
      bike ? 0 : side * (rear ? w.rearX : w.frontX),
      radius - 0.46,
      rear ? -w.rearZ : w.frontZ,
    );
    return mesh;
  });
  return {
    root, shell, wheels, shadow, panelVertices,
    setMotion(speed: number, contact: number) {
      finish.setFloat("rollSpeed", speed);
      projection.setFloat("contact", contact);
    },
    setLights(brake: number, reversing: boolean): void {
      finish.setFloat("brake", brake);
      projection.setFloat("brake", brake);
      finish.setFloat("reversing", reversing ? 1 : 0);
    },
    dispose(): void {
      root.dispose();
      for (const wheel of wheels) wheel.dispose();
      shadow.dispose(false, true);
      finish.dispose();
    },
  };
}
