import { ROAD } from "../physics/scenery";
import { MeshBuilder, type Mesh } from "../babylon";
import type { PhysicsWorld } from "../physics/world";
import type { RenderContext } from "../render/scene";
import { elevation } from "../world/elevation";
import type { Vec2 } from "./spline";

const CELL = 5;
const SNAP = CELL * 12;

/** The visual grid and the physics patch use the same diagonals, spacing
 * and global grid origin. Shift by whole cells only. The outer mesh stays
 * flat in the showroom; the editor uses its own unlit drafting plane. */
export function buildGround(ctx: RenderContext, { world, rapier }: PhysicsWorld) {
  const plane = (width: number, name: string): Mesh =>
    MeshBuilder.CreateGround(
      name,
      {
        width,
        height: width,
        subdivisions: width / CELL,
      },
      ctx.scene,
    );
  const ground = plane(1320, "ground");
  ground.material = ctx.landscape.ground;
  ground.alwaysSelectAsActiveMesh = true;
  const patch = plane(170, "meadow.physics");
  const indices = Uint32Array.from(patch.getIndices()!);
  const patchPos = Float32Array.from(patch.getVerticesData("position")!);
  patch.dispose();
  const body = world.createRigidBody(rapier.RigidBodyDesc.fixed().setUserData("meadow"));
  let collider: ReturnType<typeof world.createCollider> | null = null;

  function refresh(x: number, z: number, driving: boolean) {
    if (collider) world.removeCollider(collider, false);
    collider = null;
    ground.position.set(x, 0, z);
    // The visual lattice is static: offset its vertices with the same
    // profile on the GPU instead of re-uploading 70,000 vertices per snap.
    ctx.landscape.ground.setFloat("rolling", driving ? 1 : 0);
    if (!driving) return;
    body.userData = ctx.setting === "county" ? "paving" : "meadow";
    for (let i = 0; i < patchPos.length; i += 3) {
      patchPos[i + 1] = elevation(x + patchPos[i], z + patchPos[i + 2]);
    }
    collider = world.createCollider(
      rapier.ColliderDesc.trimesh(patchPos, indices).setCollisionGroups(ROAD).setTranslation(x, 0, z),
      body,
    );
    // Suspension casts its rays BEFORE the next world.step(). Publish the
    // replacement now or every tile change costs one tick of off-road grip.
    world.updateSceneQueries();
  }

  return {
    follow(car: Vec2) {
      if (!ground.isEnabled()) ground.setEnabled(true);
      const x = Math.round(car.x / SNAP) * SNAP,
        z = Math.round(car.z / SNAP) * SNAP;
      if (collider && x === ground.position.x && z === ground.position.z) return;
      refresh(x, z, true);
    },
    showroom() {
      if (collider) refresh(0, 0, false);
      ground.setEnabled(true);
    },
    hide() {
      if (collider) refresh(0, 0, false);
      ground.setEnabled(false);
    },
    dispose() {
      world.removeRigidBody(body);
      ground.dispose();
    },
  };
}
