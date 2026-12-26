import { Scene, TransformNode } from "../babylon";
import type { Daylight } from "../render/daylight";
import type { StreetShade } from "../render/streetShade";
import type { CarSpec } from "./cars";
import { buildBody } from "./bodywork";
import { carFinish, carShadow } from "./finish";
import { buildWheel } from "./wheels";

/** Preview and race share all geometry. In a race the wheels are moved in
 * world space by the four suspension rays, independently of body roll. */
export function createCarModel(scene: Scene, daylight: Daylight, car: CarSpec, shade?: StreetShade) {
  const root = new TransformNode(`${car.id}.root`, scene);
  const finish = carFinish(scene, daylight, shade);
  const shell = buildBody(car).mesh(`${car.id}.body`, scene, finish);
  shell.parent = root;
  const { shadow, projection } = carShadow(scene, car, daylight);
  const wheels = [0, 1, 2, 3].map((i) => {
    const side = i % 2 ? -1 : 1;
    const rear = i >= 2;
    const mesh = buildWheel(car, side, rear).mesh(`${car.id}.wheel.${i}`, scene, finish);
    const w = car.wheelLocalPos;
    mesh.position.set(
      side * (rear ? w.rearX : w.frontX),
      (rear ? car.wheelRadiusRear : car.wheelRadiusFront) - 0.46,
      rear ? -w.rearZ : w.frontZ,
    );
    return mesh;
  });
  return {
    root, shell, wheels, shadow,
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
