import RAPIER from "@dimforge/rapier3d-compat";
import { Breakables } from "./breakables";

interface ContactListener {
  contact(event: RAPIER.TempContactForceEvent, dt: number): void;
  measure(): void;
}

export interface PhysicsWorld {
  rapier: typeof RAPIER;
  world: RAPIER.World;
  breakables: Breakables;
  /** Subscribe for the lifetime of a vehicle, not a render frame. */
  listen(listener: ContactListener): () => void;
  /**
   * Advance the world by `dt` seconds using a fixed timestep accumulator.
   * `beforeStep` runs once for every actual physics substep so suspension and
   * tyre forces are rebuilt from the latest rigid-body state.
   */
  step(dt: number, beforeStep?: (fixedDt: number) => void, afterStep?: (fixedDt: number) => void): void;
  dispose(): void;
}

const FIXED_DT = 1 / 60;
const MAX_SUBSTEPS = 8;

export async function createPhysicsWorld(): Promise<PhysicsWorld> {
  await RAPIER.init();
  const gravity = { x: 0, y: -9.81, z: 0 };
  const world = new RAPIER.World(gravity);
  world.timestep = FIXED_DT;
  const breakables = new Breakables(world);

  let accumulator = 0;
  const events = new RAPIER.EventQueue(true);
  const listeners = new Set<ContactListener>();
  const contact = (event: RAPIER.TempContactForceEvent) => {
    for (const listener of listeners) listener.contact(event, FIXED_DT);
  };

  return {
    rapier: RAPIER,
    world,
    breakables,
    listen(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    step(dt: number, beforeStep?: (fixedDt: number) => void, afterStep?: (fixedDt: number) => void) {
      // Clamp huge frames (tab switch) so we don't spiral.
      accumulator += Math.min(dt, 0.1);
      let steps = 0;
      while (accumulator >= FIXED_DT && steps < MAX_SUBSTEPS) {
        beforeStep?.(FIXED_DT);
        world.step(events);
        events.drainContactForceEvents(contact);
        for (const listener of listeners) listener.measure();
        breakables.step();
        afterStep?.(FIXED_DT);
        accumulator -= FIXED_DT;
        steps += 1;
      }
      // Drop leftover time if we hit the cap to avoid permanent debt.
      if (steps === MAX_SUBSTEPS) accumulator = 0;
    },
    dispose() {
      listeners.clear();
      events.free();
      world.free();
    },
  };
}
