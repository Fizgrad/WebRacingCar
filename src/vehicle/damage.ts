import RAPIER from "@dimforge/rapier3d-compat";
import { Quaternion, Vector3 } from "../babylon";
import { ANCHORED, LOOSE } from "../physics/scenery";

export interface Impact {
  /** Estimated point on the struck shell, in vehicle space (metres). */
  x: number;
  y: number;
  z: number;
  strength: number;
  loose: boolean;
}

// Equivalent normal delta-v in m/s. These are game tuning values, not
// crash-test ratings. Ignore parking taps; one hard stop or several lesser
// impacts can expend the car's energy budget.
const TAP = 2.8;
const TOTAL_LOSS = 21;

export class Damage {
  fraction = 0;
  private pending?: Impact;
  private before?: RAPIER.Vector;
  private readonly shells: RAPIER.Collider[];
  private impulse = 0;
  private strongest = 0;
  private struck?: RAPIER.Collider;
  private obstacle?: RAPIER.Collider;

  constructor(
    private readonly world: RAPIER.World,
    private readonly body: RAPIER.RigidBody,
    private readonly dent: (contact: Impact, loss: number) => void,
  ) {
    this.shells = Array.from({ length: body.numColliders() }, (_, i) => body.collider(i));
    for (const shell of this.shells) {
      shell.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);
      shell.setContactForceEventThreshold(1200);
    }
  }

  get wrecked() { return this.fraction >= 1; }

  reset() {
    this.fraction = 0;
    this.pending = this.before = undefined;
  }

  begin(velocity: RAPIER.Vector) {
    this.before = velocity;
    this.impulse = this.strongest = 0;
    this.struck = this.obstacle = undefined;
  }

  contact(event: RAPIER.TempContactForceEvent, dt: number) {
    const a = event.collider1(), b = event.collider2();
    const shell = this.shells.find(s => s.handle === a || s.handle === b);
    if (!shell || this.wrecked) return;
    const j = event.totalForceMagnitude() * dt;
    this.impulse += j;
    if (j <= this.strongest) return;
    this.strongest = j;
    this.struck = shell;
    this.obstacle = this.world.getCollider(shell.handle === a ? b : a);
  }

  takeImpact() {
    const event = this.pending;
    this.pending = undefined;
    return event;
  }

  /** One reading per fixed step. Both shells share their rigid body's
   * momentum; neither triangle seams nor multiple contacts multiply damage. */
  measure() {
    const before = this.before;
    this.before = undefined;
    const { struck, obstacle } = this;
    if (!before || this.wrecked || !struck || !obstacle) return;
    const after = this.body.linvel();
    const delta = Math.hypot(before.x - after.x, before.y - after.y, before.z - after.z);
    const dv = Math.min(delta, this.impulse / this.body.mass());
    const group = obstacle.collisionGroups();
    const loose = group === ANCHORED || group === LOOSE;
    if (dv < (loose ? .06 : .75)) return;
    // With CCD the car can already have rebounded clear of the surface
    // when the force event arrives. Project back to the closest face.
    const t = this.body.translation(), r = this.body.rotation();
    const near = obstacle.projectPoint(t, false)?.point ?? obstacle.translation();
    const p = struck.projectPoint(near, false)?.point ?? near;
    const { x, y, z } = new Vector3(p.x - t.x, p.y - t.y, p.z - t.z)
      .applyRotationQuaternionInPlace(new Quaternion(-r.x, -r.y, -r.z, r.w));
    const strength = Math.min(1, Math.sqrt(dv / TOTAL_LOSS));
    const hit = { x, y, z, strength, loose };
    if (!this.pending || strength > this.pending.strength) this.pending = hit;
    if (dv <= TAP) return;
    const loss = (dv * dv - TAP * TAP) / (TOTAL_LOSS * TOTAL_LOSS - TAP * TAP);
    this.fraction = Math.min(1, this.fraction + loss);
    this.dent(hit, Math.min(1, loss));
  }
}
