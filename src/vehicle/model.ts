import { Coachwork } from "./coachwork";
import { sportCaliper } from "./sportBrakes";
import { type Mesh, Scene, TransformNode } from "../babylon";
import type { Daylight } from "../render/daylight";
import type { StreetShade } from "../render/streetShade";
import type { CarSpec } from "./cars";
import { buildBody } from "./bodywork";
import { carFinish, carShadow } from "./finish";
import { buildWheel } from "./wheels";
import { reflectScenery } from "./reflections";
import { buildRoadCar } from "./roadCars";
import { buildCommercial } from "./commercial";
import { addRider, buildMotorcycle, buildMotorcycleWheel } from "./motorcycle";

function bodywork(car: CarSpec, glazing: Coachwork) {
  switch (car.id) {
    case "sedan": case "suv": case "pickup": return buildRoadCar(car);
    case "minibus": case "truck": return buildCommercial(car);
    case "motorcycle": return buildMotorcycle(car);
    default: return buildBody(car, glazing);
  }
}

/** Preview and race share all geometry. In a race the wheels are moved in
 * world space by the four suspension rays, independently of body roll. */
export function createCarModel(scene: Scene, daylight: Daylight, car: CarSpec, shade?: StreetShade) {
  const root = new TransformNode(`${car.id}.root`, scene);
  const finish = carFinish(scene, daylight, car, shade);
  const bike = car.id === "motorcycle";
  const glass = new Coachwork();
  const panels = bodywork(car,glass);
  const panelVertices = panels.vertexCount;
  if (bike) addRider(panels);
  const shell = panels.mesh(`${car.id}.body`, scene, finish);
  shell.parent = root;
  const tint = glass.vertexCount ? carFinish(scene, daylight, car, shade, true) : undefined;
  const glazing = tint && glass.mesh(car.id+".glass",scene,tint);
  if (glazing) glazing.parent = shell;
  if (shade && daylight.noise) reflectScenery(shell, finish, daylight, tint);
  const { shadow, projection } = carShadow(scene, car, daylight);
  const calipers: Mesh[] = [];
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
    if (!car.profile) {
      const brake = sportCaliper(car, side, rear).mesh(car.id+".caliper."+i,scene,finish);
      brake.parent = mesh;
      calipers.push(brake);
    }
    return mesh;
  });
  return {
    root, shell, wheels, calipers, shadow, panelVertices, glazing,
    setMotion(speed: number, contact: number) {
      finish.setFloat("rollSpeed", speed);
      projection.setFloat("contact", contact);
      projection.setFloat("detail",daylight.quality.tier);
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
      tint?.dispose();
      finish.dispose();
    },
  };
}
