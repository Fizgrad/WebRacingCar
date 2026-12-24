import { Mesh, Vector3, type InstancedMesh, type TransformNode } from "../babylon";
import type { SceneryBodies } from "../physics/scenery";
import type { RoadClearance } from "../track/clearance";
import { elevation } from "./elevation";
import type { MotionPart } from "./parks";

/** Fit a fixed landmark to the ground once, in its own coordinate system.
 * Align all children of a moving piece at its pivot instead, so swings and
 * levitating objects remain rigid across the entire animation. */
export function settleSite(root: TransformNode, motions: MotionPart[]) {
  const moving = new Set(motions.map((m) => m.node));
  const follows = (node: TransformNode) => {
    for (const parent of moving) if (node === parent || node.isDescendantOf(parent)) return true;
    return false;
  };
  for (const motion of motions) {
    if (!motion.rotateX) motion.node.position.y = motion.baseY;
  }
  for (const motion of motions) {
    const { node } = motion;
    if (node.parent instanceof Mesh || [...moving].some((m) => node.isDescendantOf(m))) continue;
    const p = node.computeWorldMatrix(true).getTranslation();
    p.y += elevation(p.x, p.z);
    node.setAbsolutePosition(p);
    if (!motion.rotateX) motion.baseY = node.position.y;
  }
  for (const mesh of root.getChildMeshes()) {
    if (!(mesh instanceof Mesh) || follows(mesh) || !mesh.isVisible) continue;
    const points = mesh.getVerticesData("position");
    if (!points) continue;
    const model = mesh.computeWorldMatrix(true);
    const up = Vector3.TransformNormal(Vector3.Up(), model.clone().invert());
    const p = new Vector3();
    for (let i = 0; i < points.length; i += 3) {
      Vector3.TransformCoordinatesFromFloatsToRef(points[i], points[i + 1], points[i + 2], model, p);
      const h = elevation(p.x, p.z);
      points[i] += up.x * h;
      points[i + 1] += up.y * h;
      points[i + 2] += up.z * h;
    }
    mesh.setVerticesData("position", points);
    mesh.refreshBoundingInfo();
  }
  return follows;
}

// Test a conservative disk first. For a long wall or narrow platform,
// subdivide only ambiguous triangles, avoiding a giant bounding circle
// reaching all the way across a road parallel to the wall.
function fits(clearance: RoadClearance, a: Vector3, b: Vector3, c: Vector3, depth = 0): boolean {
  const x = (a.x + b.x + c.x) / 3,
    z = (a.z + b.z + c.z) / 3;
  const r = Math.max(Math.hypot(x - a.x, z - a.z), Math.hypot(x - b.x, z - b.z), Math.hypot(x - c.x, z - c.z));
  if (clearance.allows(x, z, r, 0.35)) return true;
  if (depth === 7 || r < 0.21 || !clearance.allows(x, z, 0, 0.35)) return false;
  const ab = Vector3.Center(a, b),
    bc = Vector3.Center(b, c),
    ca = Vector3.Center(c, a);
  return (
    fits(clearance, a, ab, ca, depth + 1) &&
    fits(clearance, b, bc, ab, depth + 1) &&
    fits(clearance, c, ca, bc, depth + 1) &&
    fits(clearance, ab, bc, ca, depth + 1)
  );
}

/** A contact shell cut from the same triangles that are rendered. Distant
 * detail (e.g. the head of a 30 m statue) needn't enter the broad phase.
 * Return false on a road conflict: retire the whole site, never leave an
 * invisible obstacle or cut a hole in a building. */
export function solidMesh(
  mesh: Mesh | InstancedMesh,
  bodies: SceneryBodies,
  clearance?: RoadClearance,
  moving = false,
  level = elevation,
): boolean {
  const pos = mesh.getVerticesData("position"),
    idx = mesh.getIndices();
  if (!pos || !idx) return true;
  const model = mesh.computeWorldMatrix(true);
  const vertices: number[] = [],
    triangles: number[] = [];
  const map = new Int32Array(pos.length / 3).fill(-1);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const heights = new Float32Array(map.length).fill(NaN);
  const point = (k: number, out: Vector3) => {
    const index = idx[k];
    if (!clearance && !Number.isNaN(heights[index])) return heights[index];
    const j = index * 3;
    Vector3.TransformCoordinatesFromFloatsToRef(pos[j], pos[j + 1], pos[j + 2], model, out);
    if (Number.isNaN(heights[index])) heights[index] = out.y - level(out.x, out.z);
    return heights[index];
  };
  for (let i = 0; i < idx.length; i += 3) {
    const h = point(i, a),
      v = point(i + 1, b),
      w = point(i + 2, c);
    if (Math.min(h, v, w) > (moving ? 5.5 : 4.2) || Math.max(h, v, w) < 0.02) continue;
    if (clearance && Math.min(h, v, w) < 3.4 && !fits(clearance, a, b, c)) return false;
    for (let j = i; j < i + 3; j++) {
      const k = idx[j];
      if (map[k] < 0) {
        map[k] = vertices.length / 3;
        vertices.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
      }
      triangles.push(map[k]);
    }
  }
  if (triangles.length) bodies.mesh(mesh, new Float32Array(vertices), new Uint32Array(triangles), moving);
  return true;
}
