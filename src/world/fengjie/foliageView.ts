import type { Scene, Vector3 } from "../../babylon";

/** A conservative camera volume for a batch of thin instances.
 * The plane offset is bounded at the previous eye. At any point at most
 * d metres from that eye, rotating its unit normal by delta can change
 * the signed distance by at most d * |delta|. Retain that much extra
 * geometry so small head movements never require a second GPU upload. */
export class FoliageView {
  private readonly bounds = new Float64Array(24);
  private length = -1;
  private x = 0;
  private y = 0;
  private z = 0;

  constructor(readonly travel: number, private readonly turn: number) {}

  margin(distance: number) {
    return this.travel+distance*this.turn;
  }

  intersects(x: number, y: number, z: number, radius: number) {
    const p = this.bounds;
    for (let k=0;k<this.length;k+=4) {
      if (x*p[k]+y*p[k+1]+z*p[k+2]+p[k+3]<-radius) return false;
    }
    return true;
  }

  private reusable({x,y,z}: Vector3, scene: Scene) {
    if ((x-this.x)**2+(y-this.y)**2+(z-this.z)**2>this.travel**2) return false;
    const planes = scene.frustumPlanes, p = this.bounds;
    if (this.length!==(scene.skipFrustumClipping ? 0 : planes.length*4)) return false;
    for (let k=0;k<this.length;k+=4) {
      const {normal,d} = planes[k/4];
      const a = normal.x-p[k], b = normal.y-p[k+1], c = normal.z-p[k+2];
      if (a*a+b*b+c*c>this.turn**2 ||
          Math.abs(a*this.x+b*this.y+c*this.z+d-p[k+3])>this.travel) return false;
    }
    return true;
  }

  /** Call after Babylon sets the current camera's planes. Scene mutates
   * them on each pass, including the six faces of the car paint probe. */
  changed(scene: Scene, eye: Vector3, force: boolean) {
    if (!force && this.reusable(eye,scene)) return false;
    this.x = eye.x;
    this.y = eye.y;
    this.z = eye.z;
    this.length = 0;
    if (!scene.skipFrustumClipping) for (const {normal,d} of scene.frustumPlanes) {
      this.bounds[this.length++] = normal.x;
      this.bounds[this.length++] = normal.y;
      this.bounds[this.length++] = normal.z;
      this.bounds[this.length++] = d;
    }
    return true;
  }
}
