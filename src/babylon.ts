/**
 * Narrow Babylon.js ESM surface used by the game.
 *
 * Importing from @babylonjs/core's root barrel makes Rollup traverse the
 * entire engine even when only named symbols are used. Direct modules keep
 * the browser bundle and build-time memory proportional to what we use.
 */
export { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
export { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
export { Engine } from "@babylonjs/core/Engines/engine";
export { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
export { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
export { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
export { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
export { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
export { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
export { Plane } from "@babylonjs/core/Maths/math.plane";
export { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
export { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
export { LinesMesh } from "@babylonjs/core/Meshes/linesMesh";
export { SubMesh } from "@babylonjs/core/Meshes/subMesh";
export { Mesh } from "@babylonjs/core/Meshes/mesh";
export { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
export { TransformNode } from "@babylonjs/core/Meshes/transformNode";
export { Scene } from "@babylonjs/core/scene";

import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateLines } from "@babylonjs/core/Meshes/Builders/linesBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreatePolyhedron } from "@babylonjs/core/Meshes/Builders/polyhedronBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";

export const MeshBuilder = {
  CreateBox,
  CreateCylinder,
  CreateDisc,
  CreateGround,
  CreateLines,
  CreatePlane,
  CreatePolyhedron,
  CreateSphere,
} as const;
