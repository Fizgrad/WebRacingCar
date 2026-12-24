import type { Mesh, VertexData } from "../babylon";

const attributes = ["positions", "normals", "colors", "uvs", "uvs2", "uvs3", "uvs4", "uvs5", "uvs6"] as const;

/**
 * Babylon retains the CPU data for context recovery. Keep the same packed
 * precision that WebGL receives, after generating and smoothing the mesh
 * in double precision. Reserve index 65535 for primitive restart.
 */
export function uploadGeometry(mesh: Mesh, data: VertexData) {
  for (const name of attributes) {
    const values = data[name];
    if (Array.isArray(values)) data[name] = new Float32Array(values);
  }
  if (Array.isArray(data.indices) && data.positions) {
    data.indices = data.positions.length <= 3 * 65535
      ? new Uint16Array(data.indices) : new Uint32Array(data.indices);
  }
  data.applyToMesh(mesh);
}
