import RAPIER from "@dimforge/rapier3d-compat";
import type { PhysicsWorld } from "./world";
import type { PropOptions } from "./breakables";
import { Quaternion, Vector3, type TransformNode } from "../babylon";

// Upper 16 bits are membership, lower 16 are the partners accepted.
// An obstacle must stop the body but never masquerade as a suspension hit.
export const ROAD = 0x00010014;
export const OBSTACLE = 0x0002001c;
export const CHASSIS = 0x00040033;
export const WHEEL_QUERY = 0x00040001;
export const CAMERA_QUERY = 0x00080022;
// Unstruck props stay put until hit by the chassis or other debris. Once
// loose, they hit road, walls, other debris and the car, never tyre rays.
export const ANCHORED = 0x0020001c;
export const LOOSE = 0x00100037;

/** Cuboid with full dimensions; mass in kg, local centre above the pivot. */
export function part(kg: number, w: number, h: number, d: number, y = h / 2, x = 0, z = 0) {
  return RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
    .setTranslation(x, y, z).setDensity(kg / (w * h * d));
}

/** Lifetime follows a single streamed strip or encounter, not the entire
 * scene. Local geometry keeps precision on long roads. */
export class SceneryBodies {
  private readonly colliders: RAPIER.Collider[] = [];
  private readonly moving: { node: TransformNode; collider: RAPIER.Collider }[] = [];
  private readonly removeProps: (() => void)[] = [];
  private readonly rotation = new Quaternion();
  private readonly position = new Vector3();

  constructor(private readonly phys: PhysicsWorld, private readonly displaced?: Set<string>) {}

  private add(desc: RAPIER.ColliderDesc) {
    const collider = this.phys.world.createCollider(
      desc.setCollisionGroups(OBSTACLE).setFriction(0.38).setRestitution(0.03),
    );
    this.colliders.push(collider);
    return collider;
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    return this.add(
      this.phys.rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(x, y, z)
        .setRotation(Quaternion.RotationYawPitchRoll(yaw, 0, 0)),
    );
  }

  trunk(x: number, y: number, z: number, r: number, h: number) {
    return this.add(this.phys.rapier.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y + h / 2, z));
  }

  /** Dimensions and collider offsets in metres relative to the mesh pivot.
   * The pivot stays at the foot; Rapier derives the actual centre of mass. */
  prop(node: TransformNode, parts: RAPIER.ColliderDesc[], options?: PropOptions) {
    const { world, rapier, breakables } = this.phys;
    const p = node.position;
    const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, p.z).setRotation(node.rotationQuaternion ?? node.rotation.toQuaternion())
      .setLinearDamping(.48).setAngularDamping(1.12)
      .setGravityScale(0).setSleeping(true).setCcdEnabled(true));
    for (const part of parts) {
      world.createCollider(part.setCollisionGroups(ANCHORED).setFriction(.6).setRestitution(.09), body);
    }
    this.removeProps.push(breakables.add(node, body, options, this.displaced));
    return body;
  }

  /** Preserve open arches and gaps between columns. Bake scale into the
   * local geometry once, keeping rigid transforms cheap for swinging parts. */
  mesh(node: TransformNode, vertices: Float32Array, indices: Uint32Array, animated = false) {
    const scale = new Vector3();
    node.computeWorldMatrix(true).decompose(scale, this.rotation, this.position);
    for (let i = 0; i < vertices.length; i += 3) {
      vertices[i] *= scale.x;
      vertices[i + 1] *= scale.y;
      vertices[i + 2] *= scale.z;
    }
    const p = this.position;
    const collider = this.add(
      this.phys.rapier.ColliderDesc.trimesh(vertices, indices).setTranslation(p.x, p.y, p.z).setRotation(this.rotation),
    );
    if (animated) this.moving.push({ node, collider });
  }

  update() {
    for (const { node, collider } of this.moving) {
      node.computeWorldMatrix(true).decompose(undefined, this.rotation, this.position);
      collider.setTranslation(this.position);
      collider.setRotation(this.rotation);
    }
  }

  dispose() {
    for (const remove of this.removeProps) remove();
    this.removeProps.length = 0;
    for (const collider of this.colliders) this.phys.world.removeCollider(collider, false);
    this.colliders.length = this.moving.length = 0;
  }
}
