import { Mesh, VertexData, type Scene, type ShaderMaterial } from "../../babylon";

/** Short, vertical strips along the convex edges of the survey grid.
 * Their feet follow the exact two endpoints of a terrain edge, even on
 * a steep hillside. No individual trees or camera-facing billboards. */
export function buildTreeline(scene: Scene, material: ShaderMaterial) {
  const mesh = new Mesh("fengjie.treeline",scene);
  mesh.material = material;
  mesh.alphaIndex = -19;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isVisible = false;

  // Less than 7,000 triangles in addition to the largest relief grid.
  const capacity = 3456;
  const points = new Float32Array(capacity*12), faces = new Float32Array(capacity*12);
  const slopes = new Float32Array(capacity*16), uv = new Float32Array(capacity*8);
  const indices = new Uint16Array(capacity*6);
  for (let i=0;i<capacity;i++) {
    const k = 4*i;
    indices.set([k,k+1,k+2,k+2,k+1,k+3],6*i);
    uv.set([0,0,1,0,0,1,1,1],8*i);
  }

  function update(x: number, z: number, p: Float32Array, n: Float32Array, rise: Float32Array,
    cells: Uint16Array) {
    let count = 0;
    for (let i=0;i<cells.length && count<capacity;i+=3) {
      const a = cells[i], b = cells[i+1], c = cells[i+2];
      if (p[3*a+1] < 19) continue;
      // Follow the flatter edge, keeping both ends above the river mist.
      const dx = n[a*3], dz = n[a*3+2];
      const end = Math.abs(dx) > Math.abs(dz) ? b : c;
      if (p[3*end+1] < 19 || dx*dx+dz*dz > .88) continue;
      const ax = rise[4*a]+rise[4*a+1], az = rise[4*a+2]+rise[4*a+3];
      // Reserve silhouette strips for spurs and ridges. The signed sum
      // of both curvatures rejects saddles and the sides of ravines.
      if (ax+az > -.24) continue;
      for (let j=0;j<4;j++) {
        const src = j%2 ? end : a, k = count*4+j;
        for (let t=0;t<3;t++) {
          points[k*3+t] = p[src*3+t];
          faces[k*3+t] = n[src*3+t];
        }
        if (j>=2) points[k*3+1] += 9.3;
        for (let t=0;t<4;t++) slopes[k*4+t] = rise[src*4+t];
      }
      count++;
    }
    mesh.isVisible = count > 0;
    if (!count) return;
    mesh.position.set(x,0,z);
    if (!mesh.getTotalVertices()) {
      const data = new VertexData();
      data.positions = points;
      data.normals = faces;
      data.colors = slopes;
      data.uvs = uv;
      data.indices = indices.subarray(0,6*count);
      data.applyToMesh(mesh,true);
    } else {
      mesh.updateVerticesData("position",points);
      mesh.updateVerticesData("normal",faces);
      mesh.updateVerticesData("color",slopes);
      if (mesh.getTotalIndices() !== 6*count) mesh.updateIndices(indices.subarray(0,6*count));
    }
  }
  return { update, dispose() { mesh.dispose(); material.dispose(); } };
}
