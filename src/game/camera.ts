import type { PhysicsWorld } from "../physics/world";
import { landscapeFarPlane } from "../render/quality";
import { CAMERA_QUERY } from "../physics/scenery";
import { FreeCamera, Scene, Vector3, Quaternion } from "../babylon";
import type { Impact } from "../vehicle/damage";
import type { CarSpec } from "../vehicle/cars";

export const drivingViews = ["chase", "far", "hood", "bumper"] as const;
export type DrivingView = typeof drivingViews[number];
export const viewNames = { chase: "跟车", far: "远距跟车", hood: "引擎盖", bumper: "前保险杠" };

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const blend = (speed: number, dt: number) => 1 - Math.exp(-speed * dt);
const ease = (v: number) => {
  const x = clamp(v, 0, 1);
  return x*x*(3-2*x);
};

/** Velocity leads the view in a slide. Pitch follows the sustained grade,
 * never the full angular motion of the chassis or a rolling wreck. */
export class FollowCamera {
  readonly camera: FreeCamera;
  view: DrivingView = "chase";
  car?: CarSpec;
  viewName(view: DrivingView) {
    if (view === "hood") {
      if (this.car?.id === "motorcycle") return "骑手视角";
      if (this.car?.id === "minibus" || this.car?.id === "truck") return "前风挡";
    }
    if (view === "bumper" && this.car?.id === "motorcycle") return "前轮视角";
    return viewNames[view];
  }
  reducedMotion = false;
  private yaw = 0;
  private arrivalYaw?: number;
  private arrivalTilt = 0;
  private grade = 0;
  private pull = 0;
  private push = 0;
  private impulse = 0;
  private hitSide = 0;
  private hitTime = 0;
  private initialized = false;
  private readonly probe;
  private readonly orientation = Quaternion.Identity();
  private readonly anchor = new Vector3();
  private readonly boom = new Vector3();
  private reach = 1;

  constructor(scene: Scene, private readonly phys: PhysicsWorld) {
    this.probe = new phys.rapier.Ball(.27);
    this.camera = new FreeCamera("chase", new Vector3(0, 5, -10), scene);
    this.camera.fov = .86;
    this.camera.minZ = .25;
    this.camera.maxZ = landscapeFarPlane;
    this.camera.detachControl();
  }

  select(view: DrivingView) {
    this.view = view;
    this.reset();
  }

  cycle() {
    this.select(drivingViews[(drivingViews.indexOf(this.view) + 1) % drivingViews.length]);
    return this.view;
  }

  reset(viewYaw?: number) {
    this.arrivalYaw = this.reducedMotion || this.view === "hood" || this.view === "bumper" ? undefined : viewYaw;
    this.arrivalTilt = this.arrivalYaw === undefined ? 0 : .091;
    this.initialized = false;
    this.reach = 1;
    this.impulse = this.pull = this.push = 0;
    this.camera.rotation.z = 0;
    this.camera.minZ = this.view === "bumper" || this.view === "hood" ? .12 : .25;
  }

  update(dt: number, position: Vector3, q: Quaternion, velocity: { x: number; z: number },
    chassis?: { brake: number; heave: number; bank?: number }, impact?: Impact) {
    const { camera, reducedMotion, view } = this;
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    const grade = Math.asin(clamp(2 * (q.w*q.x - q.y*q.z), -.31, .31));
    const along = velocity.x * Math.sin(yaw) + velocity.z * Math.cos(yaw);
    const lateral = velocity.x * Math.cos(yaw) - velocity.z * Math.sin(yaw);
    const speed = Math.hypot(velocity.x, velocity.z);
    const mounted = view === "hood" || view === "bumper", far = view === "far";
    // Between walking speed and ~165 km/h add up to 8 degrees of FOV.
    const opening = reducedMotion ? .25 : .17*ease(speed/10) + .83*ease((speed-8)/38);
    const braking = reducedMotion ? 0 : (chassis?.brake ?? 0)*ease(speed / 12);
    const slip = Math.atan2(lateral, Math.max(8, along));
    const lead = ease((along-4)/10) * clamp(slip * (reducedMotion ? .24 : .62), -.38, .38);
    if (speed > .65) this.arrivalYaw = undefined;
    if (this.arrivalYaw === undefined && this.arrivalTilt) this.arrivalTilt *= Math.exp(-6*dt);
    const heading = this.arrivalYaw ?? yaw + lead * (mounted ? .23 : 1);
    if (this.initialized) {
      const delta = heading - this.yaw;
      this.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * blend(mounted ? 26 : 8.5, dt);
      this.grade += (grade-this.grade) * blend(mounted ? 13 : 6, dt);
      this.pull += (opening-this.pull) * blend(4.7, dt);
      this.push += (braking-this.push) * blend(10, dt);
    } else {
      this.yaw = heading;
      this.grade = grade;
      this.pull = opening;
      this.push = braking;
      this.initialized = true;
    }
    if (impact) {
      this.impulse = impact.strength * (impact.loose ? .5 : 1);
      this.hitSide = clamp(impact.x, -1, 1);
      this.hitTime = 0;
    }
    this.hitTime += dt;
    this.impulse *= Math.exp(-10*dt);
    const kick = reducedMotion ? 0 : this.impulse * Math.sin(39*this.hitTime);
    const heave = reducedMotion ? 0 : (chassis?.heave ?? 0)*ease(speed/11);
    const fov = mounted ? view === "hood" ? .958 : 1.007 : far ? .85 : .834;
    camera.fov = fov + (mounted ? .106 : .139)*this.pull - .023*this.push;

    const profile = this.car?.profile;
    const bike = this.car?.id === "motorcycle";
    const halfLength = this.car?.chassisHalf.z ?? 2.2;
    if (mounted) {
      const bonnet = view === "hood";
      const bank = bike && bonnet && !reducedMotion ? chassis?.bank ?? 0 : 0;
      this.anchor.set(0, bonnet ? profile?.camera[0] ?? .875 : .083,
        bonnet ? profile?.camera[1] ?? .83 : profile ? halfLength + .085 : 2.255);
      if (bank) {
        const radius = this.anchor.y + .46;
        this.anchor.x = -radius * Math.sin(bank);
        this.anchor.y = radius * Math.cos(bank) - .46;
      }
      this.anchor.rotateByQuaternionToRef(q, camera.position);
      camera.position.addInPlace(position);
      camera.position.y += heave*.031 + kick*.081;
      camera.rotation.set(this.grade + (bonnet ? .074 : .033) + kick*.025 + .006*this.push,
        this.yaw + kick*this.hitSide*.026, bank*.23);
      return;
    }

    const aspect = camera.getEngine().getAspectRatio(camera);
    const extra = profile ? profile.height - 1.3 : 0;
    const extension = bike ? -1.48 : profile ? halfLength - 2.2 + extra * 1.45 : 0;
    const length = (far ? 10.45 : 6.85) + extension + this.pull * (far ? 1.42 : 1.04) - .33*this.push - kick*.43;
    const distance = Math.max(length, (profile ? halfLength : 2.2) + (bike ? 2 : 3.5)/aspect);
    const pitch = (far ? .216 : .164) + .75*this.grade + .011*this.push - this.arrivalTilt + extra*.034;
    let height = (far ? 3.62 : 2.07) + .38*this.pull + .26*(distance-length) + .041*this.push + (bike ? -.23 : extra*.96);
    if (aspect < 1) {
      const margin = Math.min(.31, 180 / Math.max(1, window.innerHeight));
      const angle = pitch - .75*this.grade + Math.atan((1-2*margin)*Math.tan(camera.fov/2));
      height = Math.min(height, (distance-(profile ? halfLength+.1 : 2.3))*Math.tan(angle)-.48);
    }
    height += distance*.81*this.grade + heave*.05 + kick*.12;
    // Sweep a near-plane sized volume. Retract immediately on contact,
    // then ease back out after clearing a wall, bridge pier or tree.
    const pivot = 1.02 + extra * .74;
    this.anchor.set(position.x, position.y+pivot, position.z);
    this.boom.set(-Math.sin(this.yaw)*distance, height-pivot, -Math.cos(this.yaw)*distance);
    const hit = this.phys.world.castShape(
      this.anchor, this.orientation, this.boom, this.probe, .07, 1, true, undefined, CAMERA_QUERY,
    );
    const limit = hit ? Math.max(0, hit.time_of_impact) : 1;
    this.reach = Math.min(limit, 1 - (1 - this.reach) * Math.exp(-5*dt));
    this.boom.scaleAndAddToRef(this.reach, camera.position.copyFrom(this.anchor));
    camera.rotation.set(pitch + kick*.021, this.yaw + kick*this.hitSide*.032, 0);
  }
}
