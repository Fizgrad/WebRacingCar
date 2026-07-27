import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
} from "../babylon";
import type { SceneryExclusion } from "../world/sceneryExclusion";

export interface EndlessStartArea {
  /** Protected clearing used by the procedural scenery system. */
  sceneryExclusion: SceneryExclusion;
  dispose(): void;
}

/**
 * Build a minimalist rally start gantry and grid.
 *
 * Everything is visual-only: the posts sit outside the road and no colliders
 * are created, so the starting area can never trap the vehicle.
 */
export function buildEndlessStartArea(
  scene: Scene,
  parent: TransformNode,
  center: { x: number; z: number },
  yaw: number,
): EndlessStartArea {
  const root = new TransformNode("endless.start.root", scene);
  root.position.set(center.x, 0, center.z);
  root.rotation.y = yaw;
  root.parent = parent;

  const dark = flatMat("endless.start.dark", scene, new Color3(0.10, 0.13, 0.16));
  const slate = flatMat("endless.start.slate", scene, new Color3(0.29, 0.33, 0.36));
  const ivory = flatMat("endless.start.ivory", scene, new Color3(0.94, 0.93, 0.88));
  const amber = flatMat("endless.start.amber", scene, new Color3(0.96, 0.62, 0.13));
  const red = flatMat("endless.start.red", scene, new Color3(0.88, 0.20, 0.16));
  const green = flatMat("endless.start.green", scene, new Color3(0.16, 0.72, 0.40));
  const materials = [dark, slate, ivory, amber, red, green];

  const addBox = (
    name: string,
    size: { width: number; height: number; depth: number },
    position: { x: number; y: number; z: number },
    material: StandardMaterial,
  ): Mesh => {
    const mesh = MeshBuilder.CreateBox(name, size, scene);
    mesh.position.set(position.x, position.y, position.z);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.parent = root;
    return mesh;
  };

  // Two slim towers outside the 8 m road, joined by a low-poly header.
  for (const side of [-1, 1] as const) {
    addBox(
      `endless.start.base.${side}`,
      { width: 1.25, height: 0.16, depth: 2.8 },
      { x: side * 5.0, y: 0.08, z: 0 },
      slate,
    );
    addBox(
      `endless.start.post.${side}`,
      { width: 0.46, height: 4.8, depth: 0.64 },
      { x: side * 5.0, y: 2.48, z: 0 },
      dark,
    );
    addBox(
      `endless.start.postAccent.${side}`,
      { width: 0.52, height: 0.16, depth: 0.7 },
      { x: side * 5.0, y: 3.25, z: -0.02 },
      amber,
    );
  }

  addBox(
    "endless.start.header",
    { width: 10.5, height: 0.7, depth: 0.72 },
    { x: 0, y: 4.78, z: 0 },
    dark,
  );
  addBox(
    "endless.start.headerAccent",
    { width: 10.1, height: 0.12, depth: 0.78 },
    { x: 0, y: 4.49, z: 0 },
    amber,
  );

  // Five jewel-like start lamps on the face seen by the driver.
  const lampMaterials = [red, red, amber, green, green] as const;
  for (let i = 0; i < lampMaterials.length; i++) {
    const lamp = MeshBuilder.CreateSphere(
      `endless.start.lamp.${i}`,
      { diameter: 0.34, segments: 6 },
      scene,
    );
    lamp.position.set((i - 2) * 0.72, 4.8, -0.43);
    lamp.material = lampMaterials[i];
    lamp.isPickable = false;
    lamp.parent = root;
  }

  // A two-row start grid reads clearly at speed without using a texture.
  const columns = 8;
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < columns; column++) {
      addBox(
        `endless.start.grid.${row}.${column}`,
        { width: 0.98, height: 0.025, depth: 0.54 },
        {
          x: (column - (columns - 1) / 2) * 1.0,
          y: 0.105,
          z: (row - 0.5) * 0.55,
        },
        (row + column) % 2 === 0 ? ivory : slate,
      );
    }
  }

  // Short amber guides make the launch lane feel intentional and stay flush
  // with the road surface.
  for (const side of [-1, 1] as const) {
    addBox(
      `endless.start.guide.${side}`,
      { width: 0.14, height: 0.025, depth: 8 },
      { x: side * 3.72, y: 0.104, z: -4.6 },
      amber,
    );
  }

  // Shift the clearing slightly forward so the spawn, gantry and first
  // acceleration zone all remain free of generated props.
  const forwardX = Math.sin(yaw);
  const forwardZ = Math.cos(yaw);
  const sceneryExclusion: SceneryExclusion = {
    x: center.x + forwardX * 16,
    z: center.z + forwardZ * 16,
    radius: 76,
  };

  return {
    sceneryExclusion,
    dispose(): void {
      root.dispose(false, false);
      for (const material of materials) material.dispose();
    },
  };
}

function flatMat(name: string, scene: Scene, color: Color3): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = color;
  material.specularColor = new Color3(0, 0, 0);
  material.emissiveColor = color.scale(0.2);
  return material;
}
