import type { Mesh } from "../../babylon";
import type { StreetShade } from "../../render/streetShade";
import type { Daylight } from "../../render/daylight";

export interface Crown {
  x: number;
  z: number;
  h: number;
  r: number;
}

/** Tree cover on the innermost terrain grid. A colour weight on the
 * existing mountainside can't hover above a cut or intersect a road.
 * Rebuild only when the grid, the close forest or the sun moves. */
export function canopyShade(ground: Mesh, daylight: Daylight, street: StreetShade, count: number, radius: number, step: number) {
  const patches = new Map<Mesh, Crown[]>();
  const shade = new Float32Array(count);
  const width = radius*2/step + 1;
  let lastX = Infinity, lastZ = Infinity, sunX = Infinity, sunZ = Infinity;
  let dirty = true;

  function add(mesh: Mesh, crowns: Crown[]) {
    for (const tree of crowns) if (tree.h>2) street.add(mesh,tree);
    patches.set(mesh, crowns);
    dirty = true;
    mesh.onDisposeObservable.addOnce(() => {
      patches.delete(mesh);
      dirty = true;
    });
  }

  function update() {
    const { x, z } = ground.position;
    const sun = daylight.sun;
    if (!dirty && lastX === x && lastZ === z &&
        (sunX-sun.x)**2 + (sunZ-sun.z)**2 < .035**2) return;
    dirty = false;
    lastX = x;
    lastZ = z;
    sunX = sun.x;
    sunZ = sun.z;
    const length = Math.max(.001, Math.hypot(sun.x,sun.z));
    const dx = -sun.x/length, dz = -sun.z/length;
    const stretch = Math.max(0, Math.min(1, (.76-sun.y)/.69));
    shade.fill(0,0,width*width);
    for (const [mesh, trees] of patches) {
      if (!mesh.isEnabled()) continue;
      for (const tree of trees) {
        const a = tree.x-x, b = tree.z-z;
        if (Math.max(Math.abs(a), Math.abs(b)) > radius) continue;
        const across = tree.r*1.21 + 1.35;
        const length = across + tree.h*(.12 + .47*stretch);
        const shift = tree.h*(.16 + .53*stretch);
        const cx = a + dx*shift, cz = b + dz*shift;
        const left = Math.max(1, Math.ceil((cx-length+radius)/step));
        const right = Math.min(width-2, Math.floor((cx+length+radius)/step));
        const start = Math.max(1, Math.ceil((cz-length+radius)/step));
        const stop = Math.min(width-2, Math.floor((cz+length+radius)/step));
        for (let j=start; j<=stop; j++) for (let i=left; i<=right; i++) {
          const u = i*step-radius-cx, v = j*step-radius-cz;
          const d = ((u*dz-v*dx)/across)**2 + ((u*dx+v*dz)/length)**2;
          if (d >= 1) continue;
          const k = i+j*width;
          shade[k] = Math.max(shade[k],(1-d)*(1-d*.65));
        }
      }
    }
    if (!ground.isVerticesDataPresent("canopy")) ground.setVerticesData("canopy",shade,true,1);
    else ground.updateVerticesData("canopy",shade);
  }

  return { add, update };
}
