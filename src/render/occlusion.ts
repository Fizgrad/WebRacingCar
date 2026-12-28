import type { InstancedMesh, Mesh, Plane, Vector3 } from "../babylon";

/** A height field has no holes. Starting above it, a ray which passes
 * below an edge of the grid must have crossed the rendered ground first.
 * Check complete projected footprints, never just the centre ray. */
export class TerrainCover {
  private readonly width: number;
  private readonly floor: Float32Array;
  private x = 0;
  private z = 0;
  private eye?: Vector3;
  private dryRadius = 0;
  private dry = 0;

  constructor(private readonly radius: number, private readonly step: number) {
    this.width = 1 + 2 * radius / step;
    this.floor = new Float32Array(this.width ** 2);
  }

  // Once per terrain snap. Take the lower of both endpoints of the
  // vertex shader's LOD morph, including the excavation under roads.
  update(x: number, z: number, positions: Float32Array, uvs: Float32Array, cuts: Float32Array) {
    this.x = x;
    this.z = z;
    this.eye = undefined;
    this.dryRadius = this.radius - this.step;
    const size = this.width;
    for (let i = 0; i < this.floor.length; i++) {
      const h = positions[3*i+1] + Math.min(-cuts[2*i], uvs[2*i+1] - cuts[2*i+1]);
      this.floor[i] = h;
      if (h < 1) {
        const r = Math.max(Math.abs(i%size - (size-1)/2), Math.abs(Math.floor(i/size) - (size-1)/2));
        this.dryRadius = Math.min(this.dryRadius, (r-1)*this.step);
      }
    }
  }

  begin(eye: Vector3, clipRadius: number, positions: Float32Array, cuts: Float32Array) {
    this.eye = undefined;
    const d = Math.max(Math.abs(eye.x-this.x), Math.abs(eye.z-this.z));
    // Free cameras may enter the terrain or leave the unmorphed grid.
    if (d > 80 || clipRadius > 1.8) return;
    const u = (eye.x-this.x+this.radius)/this.step, v = (eye.z-this.z+this.radius)/this.step;
    // Ensure that the near clip region starts above the real triangles.
    // The four corners of every intersecting cell give an upper bound.
    const margin = clipRadius / this.step;
    for (let j=Math.floor(v-margin); j<=Math.ceil(v+margin); j++) {
      for (let i=Math.floor(u-margin); i<=Math.ceil(u+margin); i++) {
        const k = j*this.width+i;
        if (positions[3*k+1]-cuts[2*k] > eye.y-clipRadius-.1) return;
      }
    }
    this.eye = eye;
    this.dry = this.dryRadius - d;
  }

  // Intersect a cone of rays with a complete row or column of the grid.
  // The endpoints of every traversed edge must clear its highest ray.
  private blocked(alongX: boolean, sign: number, depth: number, lo: number, hi: number, slope: number) {
    const eye = this.eye!;
    const x = (eye.x-this.x+this.radius)/this.step, z = (eye.z-this.z+this.radius)/this.step;
    const row = alongX ? x : z, col = alongX ? z : x;
    const line = Math.round(row + sign * depth/this.step);
    const r = sign * (line-row) * this.step;
    const start = Math.floor(col+lo*r/this.step), end = Math.ceil(col+hi*r/this.step);
    const w = this.width;
    // The outermost rim is stitched to the next ring, not rectangular.
    if (start<1 || end>=w-1 || line<1 || line>=w-1) return false;
    const y = eye.y + r*slope + .45;
    let k = alongX ? line + w*start : line*w + start;
    for (let i=start; i<=end; i++, k+=alongX ? w : 1) {
      if (this.floor[k]<y) return false;
    }
    return true;
  }

  hides(x: number,y: number,z: number,rx: number,ry: number,rz: number) {
    if (!this.eye) return false;
    const dx = x-this.eye.x, dz = z-this.eye.z;
    const alongX = Math.abs(dx)-rx > Math.abs(dz)-rz;
    const forward = alongX ? dx : dz, side = alongX ? dz : dx;
    const depth = Math.abs(forward), reach = alongX ? rx : rz, span = alongX ? rz : rx;
    const closest = depth-reach, far = depth+reach;
    if (closest<20) return false;
    const top = y+ry-this.eye.y;
    const slope = top/(top>0 ? closest : far);
    const lo = (side-span)/(side<span ? closest : far);
    const hi = (side+span)/(side>-span ? closest : far);
    for (let i=0; i<rows.length && rows[i]+this.step<closest; i++) {
      if (this.blocked(alongX,Math.sign(forward),rows[i],lo,hi,slope)) return true;
    }
    return false;
  }

  /** All potentially visible water lies at y=0. Check every angular
   * interval against the side planes and the land above the water.
   * Never use a distant ridge as proof while a nearer inlet is possible. */
  hidesWater(planes: Plane[], limit: number) {
    if (!this.eye || this.dry < 24 || this.eye.y < 2) return false;
    const slope = -this.eye.y/limit;
    for (let side=0;side<4;side++) {
      const alongX = side<2, sign = side%2 ? -1 : 1;
      for (let j=-12;j<12;j++) {
        const lo = j/12, hi = (j+1)/12;
        let outside = false;
        for (let k=2;k<6;k++) {
          const {x,y,z} = planes[k].normal;
          const across = alongX ? z : x;
          const horizontal = sign*(alongX ? x : z)+across*(across>0 ? hi : lo);
          if (Math.max(this.dry*horizontal,limit*horizontal)-this.eye.y*y < -1) {
            outside = true;
            break;
          }
        }
        if (outside) continue;
        let hidden = false;
        for (let k=0;k<rows.length && rows[k]+this.step<this.dry;k++) {
          if (this.blocked(alongX,sign,rows[k],lo,hi,slope)) { hidden = true; break; }
        }
        if (!hidden) return false;
      }
    }
    return true;
  }
}
const rows = [15,33,60,96,138,180];

/** A vertical rectangle strictly inside solid masonry. A whole sphere
 * must be beyond the wall and inside all four planes from the eye.
 * No silhouettes inferred from a building's bounding box or roof. */
export class Wall {
  private readonly x: number;
  private readonly z: number;
  private nx = 0;
  private nz = 0;
  private depth = 0;
  private left = 0;
  private right = 0;
  private bottom = 0;
  private top = 0;
  private a = 0;
  private b = 0;
  private c = 0;
  private d = 0;

  constructor(readonly owner: Mesh | InstancedMesh,
    private readonly cx: number, private readonly cz: number, yaw: number,
    private readonly width: number, private readonly length: number,
    private readonly low: number, private readonly high: number) {
    this.x = Math.sin(yaw);
    this.z = Math.cos(yaw);
  }

  project(eye: Vector3) {
    const x = this.cx-eye.x, z = this.cz-eye.z;
    // Both shop LODs have a solid core inside this fully opaque radius.
    if (x*x+z*z>84*84 || !this.owner.isVisible || !this.owner.isEnabled()) return false;
    const end = x*this.x+z*this.z, side = x*this.z-z*this.x;
    const face = Math.abs(end)*this.width > Math.abs(side)*this.length;
    const sign = Math.sign(face ? end : side);
    this.nx = sign*(face ? this.x : this.z);
    this.nz = sign*(face ? this.z : -this.x);
    const depth = this.depth = Math.abs(face ? end : side);
    const span = (face ? this.width : this.length)/2;
    if (depth < (face ? this.length : this.width)/2 + 2) return false;
    const lateral = x*this.nz-z*this.nx;
    this.left = (lateral-span)/depth;
    this.right = (lateral+span)/depth;
    this.bottom = (this.low-eye.y)/depth;
    this.top = (this.high-eye.y)/depth;
    this.a = Math.sqrt(1+this.left**2);
    this.b = Math.sqrt(1+this.right**2);
    this.c = Math.sqrt(1+this.bottom**2);
    this.d = Math.sqrt(1+this.top**2);
    return true;
  }

  hides(x: number, y: number, z: number, r: number) {
    const depth = x*this.nx+z*this.nz;
    if (depth-r<=this.depth) return false;
    const lateral = x*this.nz-z*this.nx;
    return lateral-depth*this.left > r*this.a && depth*this.right-lateral > r*this.b &&
      y-depth*this.bottom > r*this.c && depth*this.top-y > r*this.d;
  }
}
