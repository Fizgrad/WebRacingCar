import type { PhysicsWorld } from "../physics/world";
import { CAMERA_QUERY } from "../physics/scenery";
import { FreeCamera, Scene, Vector3, Quaternion } from "../babylon";

/** Follow yaw only. Suspension, cornering and memory events never roll the horizon. */
export class FollowCamera {
  readonly camera: FreeCamera;
  private yaw = 0;
  private initialized = false;

  private readonly probe;
  private readonly orientation = Quaternion.Identity();
  private readonly anchor = new Vector3();
  private readonly boom = new Vector3();
  private reach = 1;

  constructor(scene: Scene, private readonly phys: PhysicsWorld) {
    this.probe = new phys.rapier.Ball(.27);
    this.camera = new FreeCamera("chase", new Vector3(0, 5, -10), scene);
    this.camera.fov = 0.86;
    // Inside the 27 cm camera probe. A less extreme near/far ratio
    // preserves depth separation for thin signs on distant facades.
    this.camera.minZ = 0.25;
    this.camera.maxZ = 1500;
    this.camera.detachControl();
  }

  /** Snap on the next update, for respawns and switching tracks. */
  reset(): void {
    this.initialized = false;
    this.reach = 1;
    this.camera.rotation.z = 0;
  }

  update(dt: number, position: Vector3, q: Quaternion, velocity: { x: number; z: number }): void {
    // Heading of the chassis' +Z axis projected onto the horizontal plane.
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    // See the exit instead of the inside verge in a slide. Only blend
    // toward the velocity while driving forward; never flip in reverse.
    const along = velocity.x * Math.sin(yaw) + velocity.z * Math.cos(yaw);
    const lateral = velocity.x * Math.cos(yaw) - velocity.z * Math.sin(yaw);
    const slip = Math.atan2(lateral, Math.max(8, along));
    const blend = Math.max(0, Math.min(1, (along - 5) / 10));
    const heading = yaw + blend * Math.max(-.31, Math.min(.31, slip * .51));
    if (this.initialized) {
      const delta = heading - this.yaw;
      this.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-8 * dt));
    } else {
      this.yaw = heading;
      this.initialized = true;
    }

    // Ease the boom's direction, not its world position. This keeps framing
    // constant under acceleration and leaves room for the car in portrait.
    const aspect = this.camera.getEngine().getAspectRatio(this.camera);
    const distance = Math.max(7.1, 2.1 + 3.5 / aspect);
    const pitch = Math.atan(0.145);
    let height = 2.25 + (distance - 7.1) * 0.27;
    if (aspect < 1) {
      // Leave 180 CSS pixels below the rear diffuser for two lines of
      // captions and touch controls. Move the boom, never tilt the lens.
      const margin = Math.min(0.31, 180 / window.innerHeight);
      const angle = pitch + Math.atan((1 - 2 * margin) * Math.tan(this.camera.fov / 2));
      height = Math.min(height, (distance - 2.3) * Math.tan(angle) - 0.48);
    }
    // Sweep a near-plane sized volume, not just the centre pixel. Retract
    // immediately on contact, then ease back out after clearing the wall.
    this.anchor.set(position.x, position.y + 1.02, position.z);
    this.boom.set(-Math.sin(this.yaw) * distance, height - 1.02, -Math.cos(this.yaw) * distance);
    const hit = this.phys.world.castShape(
      this.anchor, this.orientation, this.boom, this.probe, .07, 1, true, undefined, CAMERA_QUERY,
    );
    const limit = hit ? Math.max(0, hit.time_of_impact) : 1;
    this.reach = Math.min(limit, 1 - (1 - this.reach) * Math.exp(-5 * dt));
    this.boom.scaleAndAddToRef(this.reach, this.camera.position.copyFrom(this.anchor));
    // Assign the angles directly. setTarget nudges the camera when looking
    // exactly along X and can perturb the pitch as the heading crosses 90°.
    this.camera.rotation.set(pitch, this.yaw, 0);
  }
}
