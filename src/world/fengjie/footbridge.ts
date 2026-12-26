import { Props, tau } from "../props";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";

const ivory: Tint = [.90,.879,.803];
const soffit: Tint = [.594,.602,.574];
const tread: Tint = [.717,.703,.652];
const stone: Tint = [.493,.49,.468];
const orange: Tint = [.91,.482,.19];
const bronze: Tint = [.643,.302,.127];
const light: Tint = [.974,.825,.58,Finish.lamp];
const teal: Tint = [.28,.464,.43], sage: Tint = [.524,.649,.535];
const deck = 6.62, depth = .74, half = 1.4;
export const walkwayRadius = (radius: number) => radius-1.35;
type Edge = (along: number, height: number, outward?: number) => Vertex;

// One pierced panel between two uprights. The two ridge lines share
// vertices along their boundary, keeping the openings clear at a distance.
function railing(g: Props, at: Edge, detail: boolean, post: boolean) {
  const strip = (tint: Tint, a: number, b: number, u = 0, v = 1) =>
    g.quad(tint,at(u,a),at(v,a),at(v,b),at(u,b));
  strip(bronze,-depth,-.62);
  strip(orange,-.62,-.39);
  strip(light,-.39,-.342);
  strip(ivory,-.342,.12);
  strip(ivory,.95,1.06);
  strip(orange,1.06,1.16);
  g.quad(orange,at(0,1.16),at(1,1.16),at(1,1.16,-.15),at(0,1.16,-.15));
  strip(ivory,.12,.95,0,.066);
  if (post) strip(ivory,.12,.95,.934,1);
  if (!detail) {
    g.triangle(sage,at(.066,.12),at(post ? .934 : 1,.12),at(.55,.89));
    return;
  }
  const end = post ? .934 : 1;
  const u = [.066,.29,.47,.72,end], front = [.21,.47,.31,.57,.21], back = [.51,.61,.89,.66,.51];
  for (let j = 1; j < u.length; j++) {
    const a = u[j-1], b = u[j];
    g.quad(teal,at(a,.12),at(b,.12),at(b,front[j]),at(a,front[j-1]));
    g.quad(sage,at(a,front[j-1]),at(b,front[j]),at(b,back[j]),at(a,back[j-1]));
  }
}

// Flare the head of the pier under the slab. A single smaller box keeps
// the camera out of the shaft without narrowing any of the traffic lanes.
function pier(g: Props, distance: number, foot: number) {
  const top = deck-depth;
  const at = (x: number, y: number, z: number): Vertex => [x,y,distance+z];
  for (const s of [-1,1]) {
    g.quad(ivory,at(-.44,foot,s*.38),at(.44,foot,s*.38),at(.44,top-1,s*.38),at(-.44,top-1,s*.38));
    g.quad(ivory,at(-.44,top-1,s*.38),at(.44,top-1,s*.38),at(1.21,top,s*.38),at(-1.21,top,s*.38));
    g.quad(soffit,at(.44*s,foot,-.38),at(.44*s,foot,.38),at(.44*s,top-1,.38),at(.44*s,top-1,-.38));
    g.quad(soffit,at(.44*s,top-1,-.38),at(.44*s,top-1,.38),at(1.21*s,top,.38),at(1.21*s,top,-.38));
  }
  g.box(stone,0,foot+.23,distance,1.05,.46,.92);
}

/** Renhe Street's footbridge. Local +Z on each landing points towards
 * the space between two adjoining roads. Omit collision for the far mesh. */
export function footbridge(g: Props, entries: number[], radius: number, collision?: Props) {
  const mid = walkwayRadius(radius), outer = mid+half, inner = mid-half;
  const gap = Math.asin(half/outer), join = outer*Math.cos(gap);
  const angles = entries.map((a,i) => (a+(entries[i+1] ?? entries[0]+tau))*.5);
  const point = (t: number, r: number, h: number): Vertex => [r*Math.sin(t),deck+h,r*Math.cos(t)];
  const detail = !!collision;
  for (const [i,t] of angles.entries()) {
    const next = angles[i+1] ?? angles[0]+tau;
    // A straight chord exactly one walkway wide leaves each exit open.
    const count = detail ? 11 : 7, delta = (next-t-2*gap)/count;
    for (let k = -1; k < count; k++) {
      const a = k < 0 ? t-gap : t+gap+k*delta, b = t+gap+(k+1)*delta;
      for (const h of [0,-depth]) {
        g.quad(h ? soffit : tread,point(a,inner,h),point(b,inner,h),point(b,outer,h),point(a,outer,h));
      }
      for (const side of [-1,1]) {
        if (k < 0 && side > 0) continue;
        // Follow the chord, not the arc. The posts and cutouts then
        // meet the slab even on the coarser version of the bridge.
        const x = Math.sin(a), z = Math.cos(a), dx = Math.sin(b)-x, dz = Math.cos(b)-z;
        railing(g,(s,h,d=0) => {
          const r = mid+side*(half+d);
          return [r*(x+s*dx),deck+h,r*(z+s*dz)];
        },detail,side>0 && k===count-1);
      }
    }
    if (collision) {
      const n = 5, step = (next-t)/n;
      for (let j=0; j<n; j++) collision.place(0,0,0,t+(j+.5)*step,() => {
        collision.box(stone,0,deck+.19,mid,2*outer*Math.tan(step/2),depth+1.12,2*half);
      });
    }

    const landing = 26.6;
    // The two western pavement corners rise slightly above the eastern ones.
    const base = Math.sin(t)<0 ? .33 : .21;
    const spans = [join,landing,31.24,32.36,37];
    const levels = [deck,deck,(deck+base)/2,(deck+base)/2,base];
    g.place(0,0,0,t,() => {
      pier(g,mid,.3);
      pier(g,landing-.48,-.1);
      for (let j=1; j<spans.length; j++) {
        const a = spans[j-1], b = spans[j], y = levels[j-1], z = levels[j];
        const at = (x: number, u: number, h: number): Vertex => [x,y+(z-y)*u+h,a+(b-a)*u];
        g.quad(soffit,at(-half,0,-depth),at(half,0,-depth),at(half,1,-depth),at(-half,1,-depth));
        const steps = detail && y !== z ? 18 : 1;
        for (let k=0; k<steps; k++) {
          const s=k/steps, e=(k+1)/steps, rise=steps===1 ? 0 : (y-z)/steps;
          g.quad(tread,at(-half,s,0),at(half,s,0),at(half,e,rise),at(-half,e,rise));
          if (rise) g.quad(stone,at(-half,e,rise),at(half,e,rise),at(half,e,0),at(-half,e,0));
        }
        const panels = Math.ceil((b-a)/(detail ? 1.65 : 2.8));
        for (const side of [-1,1]) {
          for (let k=0; k<panels; k++) {
            railing(g,(u,h,d=0) => at(side*(half+d),(k+u)/panels,h),detail,j===4 && k===panels-1);
          }
        }
      }
      g.box(stone,0,base-.23,37.43,2*half,.46,.86);
    });
    collision?.place(0,0,0,t,() => {
      collision.box(stone,0,3,mid,.94,5.8,.82);
      collision.box(stone,0,2.91,landing-.48,.94,5.94,.82);
      for (let j=1; j<spans.length; j++) {
        collision.beam(stone,[0,levels[j-1]+.19,spans[j-1]],[0,levels[j]+.19,spans[j]],2*half,depth+1.12);
      }
    });
  }
}
