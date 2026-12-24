import RAPIER from "@dimforge/rapier3d-compat";
import { Quaternion, Vector3, type TransformNode } from "../babylon";
import { ANCHORED, LOOSE } from "./scenery";

interface Piece {
  body: RAPIER.RigidBody;
  node: TransformNode;
}

export interface PropOptions {
  shade?: TransformNode;
  supported?: RAPIER.RigidBody[];
  /** Minimum post-impact motion (m/s at 1 m from the pivot) to tear an
   * anchored object loose. Without a threshold, even a soft touch works. */
  releaseSpeed?: number;
  /** Build the broken parts only on a hard impact, in the original
   * object's local coordinates. Each collider carries its share of mass. */
  fracture?: () => { node: TransformNode; collider: RAPIER.ColliderDesc }[];
}

interface Prop extends Piece, PropOptions {
  origin: Vector3;
  rotation: Quaternion;
  pieces?: Piece[];
  record?: Set<string>;
  key?: string;
}

/** Stable through streaming. The position must be the original pivot. */
export function propKey(name: string, origin: { x: number; z: number }) {
  return name + ":" + origin.x + ":" + origin.z;
}

/** Ground-pivoted props. A sleeping dynamic body lets Rapier solve the
 * first impact with the actual mass and inertia of the prop, not a wall.
 * Gravity and terrain contact start only when the prop comes loose. */
export class Breakables {
  private readonly intact = new Map<number, Prop>();
  private readonly loose = new Set<Prop>();
  private readonly activated: RAPIER.RigidBody[] = [];

  constructor(private readonly world: RAPIER.World) {}

  add(node: TransformNode, body: RAPIER.RigidBody, options?: PropOptions, record?: Set<string>) {
    const origin = node.position.clone();
    const rotation = node.rotationQuaternion?.clone() ?? node.rotation.toQuaternion();
    // Finite routes can stream the same plot in again on a later lap.
    // Keep only the identity of displaced props, never their old bodies.
    const key = record ? propKey(node.name, origin) : undefined;
    const prop = { body, node, origin, rotation, record, key, ...options };
    if (key && record?.has(key)) {
      body.setEnabled(false);
      node.setEnabled(false);
      prop.shade?.setEnabled(false);
      this.loose.add(prop);
    } else this.intact.set(body.handle, prop);
    return () => {
      this.intact.delete(body.handle);
      this.loose.delete(prop);
      this.removePieces(prop);
      this.world.removeRigidBody(body);
    };
  }

  private release(body: RAPIER.RigidBody) {
    const prop = this.intact.get(body.handle);
    if (!prop) return;
    this.intact.delete(body.handle);
    this.loose.add(prop);
    if (prop.key) prop.record?.add(prop.key);
    body.setGravityScale(1, true);
    for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(LOOSE);
    prop.node.unfreezeWorldMatrix();
    prop.node.rotationQuaternion = prop.rotation.clone();
    prop.shade?.setEnabled(false);
    if (prop.supported) for (const child of prop.supported) this.release(child);
    const v = body.linvel();
    if (prop.fracture && Math.hypot(v.x, v.y, v.z) > 7) this.split(prop, prop.fracture());
  }

  private split(prop: Prop, parts: { node: TransformNode; collider: RAPIER.ColliderDesc }[]) {
    const parent = prop.body;
    const p = parent.translation(), q = parent.rotation();
    const v = parent.linvel(), w = parent.angvel(), c = parent.worldCom();
    prop.pieces = parts.map(({ node, collider }) => {
      node.rotationQuaternion = new Quaternion(q.x, q.y, q.z, q.w);
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z).setRotation(q).setAngvel(w)
        .setLinearDamping(.53).setAngularDamping(1.1).setCcdEnabled(true));
      this.world.createCollider(collider.setCollisionGroups(LOOSE).setFriction(.64).setRestitution(.12), body);
      // Preserve the velocity of each piece's centre of mass: v + ω × r.
      const m = body.worldCom(), x = m.x - c.x, y = m.y - c.y, z = m.z - c.z;
      body.setLinvel({
        x: v.x + w.y * z - w.z * y,
        y: v.y + w.z * x - w.x * z,
        z: v.z + w.x * y - w.y * x,
      }, true);
      return { body, node };
    });
    parent.setEnabled(false);
    prop.node.setEnabled(false);
  }

  private removePieces(prop: Prop) {
    if (!prop.pieces) return;
    for (const { body, node } of prop.pieces) {
      this.world.removeRigidBody(body);
      node.dispose();
    }
    prop.pieces = undefined;
  }

  step() {
    if (this.intact.size) {
      this.world.forEachActiveRigidBody((body) => {
        if (this.intact.has(body.handle) && !body.isSleeping()) this.activated.push(body);
      });
      // Changing groups or leaving a contact island during a restart can
      // wake a motionless prop. Do not knock it down again in that case.
      for (const body of this.activated) {
        const prop = this.intact.get(body.handle);
        if (!prop) continue;
        const v = body.linvel(), w = body.angvel();
        const motion = Math.hypot(v.x, v.y, v.z, w.x, w.y, w.z);
        if (motion > (prop.releaseSpeed ?? .001)) {
          this.release(body);
        } else {
          // Rapier already transferred the impact impulse to the car.
          // Seat a lightly grazed rail back on its posts before it drifts.
          if (prop.releaseSpeed) {
            body.setTranslation(prop.origin, false);
            body.setRotation(prop.rotation, false);
          }
          body.sleep();
        }
      }
      this.activated.length = 0;
    }
    for (const prop of this.loose) {
      if (prop.pieces) for (const piece of prop.pieces) this.sync(piece);
      else this.sync(prop);
    }
  }

  private sync({ body, node }: Piece) {
    if (!body.isEnabled() || body.isSleeping()) return;
    const p = body.translation(), q = body.rotation();
    // Terrain only exists around the player. Retire debris that left its
    // physics tile and fell below the lowest valley (−8.1 m).
    if (p.y < -15) {
      body.setEnabled(false);
      node.setEnabled(false);
      return;
    }
    node.position.set(p.x, p.y, p.z);
    node.rotationQuaternion!.set(q.x, q.y, q.z, q.w);
  }

  reset() {
    if (!this.loose.size) return;
    for (const prop of this.loose) {
      const { body, node, origin, rotation, shade } = prop;
      this.removePieces(prop);
      body.setEnabled(true);
      node.setEnabled(true);
      body.setTranslation(origin, false);
      body.setRotation(rotation, false);
      body.setGravityScale(0, false);
      for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(ANCHORED);
      body.sleep();
      node.position.copyFrom(origin);
      node.rotationQuaternion = rotation.clone();
      node.freezeWorldMatrix();
      shade?.setEnabled(true);
      this.intact.set(body.handle, prop);
    }
    this.loose.clear();
    this.world.propagateModifiedBodyPositionsToColliders();
    this.world.updateSceneQueries();
  }
}
