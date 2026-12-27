import { Finish, SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

const bark: Tint = [.29,.225,.171];
const lime: Tint = [.29,.225,.171,Finish.wood];
const tau = Math.PI*2;
export type Path = (t: number) => Vertex;

export function offset(p: Vertex, angle: number, length: number, height: number): Vertex {
  return [p[0]+Math.sin(angle)*length,p[1]+height,p[2]+Math.cos(angle)*length];
}

/** All three levels sample the same curved limbs and branching points.
 * Forks emerge from inside the parent instead of meeting at a single hub. */
export function arch(a: Vertex, b: Vertex, bend: number, lift: number): Path {
  return t => {
    const d = t*(1-t)*4, x = b[0]-a[0], z = b[2]-a[2];
    return [a[0]+t*x+bend*d*z, a[1]+t*(b[1]-a[1])+lift*d, a[2]+t*z-bend*d*x];
  };
}

export class Branches extends SceneryMesh {
  /** Cross sections stay perpendicular to the local centreline. Keep
   * the top flutes of each root aligned as they merge into the bole. */
  wood(path: Path, radius: number, end: number, rows: number, sides: number, stem = false, white = false) {
    this.surface(white ? lime : bark,sides,rows,(i,j) => {
      const t = j/rows, p = path(t), a = path(t-.005), b = path(t+.005);
      const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
      const length = Math.hypot(dx,dy,dz);
      const u = Math.cos(i*tau/sides), v = Math.sin(i*tau/sides);
      const tilt = (u*dx+v*dz)/length;
      const root = stem ? 1 + (1+.49*Math.sin(i*tau*5/sides))*Math.exp(-17*t) : 1+.28*Math.exp(-13*t);
      const r = (radius+(end-radius)*t)*root;
      return [p[0]+r*(u-tilt*dx/(length+dy)),p[1]-r*tilt,p[2]+r*(v-tilt*dz/(length+dy))];
    }, (i,j) => .91+.11*Math.cos(i*tau*4/sides)+.05*Math.sin(j*2.3+i));
  }

  /** Further up the road, one angled spray replaces the leaves on a shoot.
   * It stays attached to the same branch as the individual near leaves. */
  spray(tint: Tint, centre: Vertex, angle: number, r: number, rise: number) {
    const edge = (u: number,v: number) =>
      offset(offset(centre,angle,r*rise*v, r*v), angle+Math.PI/2,u*r,0);
    this.quad([tint[0],tint[1],tint[2],Finish.hide],
      edge(-1,-1),edge(1,-1),edge(1,1),edge(-1,1));
    this.mapLastQuad(.005,.995,.995,.005);
  }

  needles(tint: Tint, path: Path, a: number, r: number, angle: number) {
    const edge = (t: number,s: number) =>
      offset(path(t),a+Math.PI/2,s*r*Math.cos(angle),s*r*Math.sin(angle));
    this.quad([tint[0],tint[1],tint[2],Finish.metal],
      edge(-.13,-1),edge(-.13,1),edge(1.37,1),edge(1.37,-1));
    this.mapLastQuad(.005,.995,.995,.005);
  }

  /** A blade folds along its midrib. The narrow end droops below the
   * shoulders. Alternate sides of the stem and vary the pitch and roll. */
  blade(tint: Tint, bud: Vertex, angle: number, size: number, tilt: number, roll: number) {
    const shoulder = offset(bud,angle,.235*size,(.235*tilt+.095)*size);
    const fore = offset(bud,angle,.754*size,(.754*tilt+.111)*size);
    const tip = offset(bud,angle,size,tilt*size);
    // Keep a narrow margin around the curved outline. Both triangles
    // share the vein at v=0, even on a blade curled to one side.
    const width = size*(.252+.034*Math.sin(4.8*angle+37*roll));
    this.groupUV(0,0);
    for (const sign of [-1,1]) {
      const side = angle+sign*Math.PI/2;
      const left = offset(shoulder,side,width,(sign*roll-.083)*size);
      const right = offset(fore,side,width*.97,(sign*roll-.092)*size);
      this.quad(tint,bud,left,right,tip,1+sign*.062);
      this.uvs!.push(0,0,.235,sign*1.18,.754,sign*1.18,1,0);
    }
  }
}
