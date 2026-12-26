import { random, tint } from "../county/palette";
import { Props, tau } from "../props";
import type { Tint, Vertex } from "../sceneryMesh";

const turf: Tint = [.245,.418,.164];
const box: Tint = [.137,.337,.165];
const privet: Tint = [.491,.575,.175];
const photinia: Tint = [.483,.142,.104];
const blossom: Tint[] = [[1,.674,.159],[1,.899,.648],[.997,.359,.267]];

type Profile = (angle: number) => number;
export const radial = (r: number, a: number, y: number): Vertex => [r*Math.sin(a),y,r*Math.cos(a)];

/** Lobes share a root and a shaded skirt. Keep the same branching pattern
 * in the silhouette mesh so the top of the hedge never moves at the swap. */
function shrub(g: Props, p: Vertex, w: number, h: number, color: Tint, near: boolean) {
  const [x,y,z] = p;
  const sides = near ? 10 : 6;
  const rings = near ? 4 : 3;
  g.surface(color,sides,rings,(i,j) => {
    const a = tau*i/sides, t = j/rings;
    const lobe = Math.sin(a*3+x)+.53*Math.cos(5*a+z);
    const r = w*(.95+.08*lobe)*Math.sqrt(Math.max(0,1-(1.5*t-.5)**2));
    return [x+Math.sin(a)*r,y+h*(t+.04*lobe*Math.sin(Math.PI*t)),z+.94*Math.cos(a)*r];
  }, (i,j) => .47+.67*j/rings+.068*Math.sin(tau*i/sides*3+z));
}

/** A compact cycad with folded leaves. Each frond has a lit central
 * ridge and a drooping tip. The lower, older leaves are darker. */
function cycad(g: Props, p: Vertex, scale: number, near: boolean) {
  const [x,y,z] = p;
  const bark: Tint = [.287,.193,.11];
  g.turn(bark,p,[[-.09*scale,.29*scale],[.65*scale,.18*scale],[.84*scale,.25*scale]],"y",8);
  if (near) {
    // Old leaf bases wrap the stem, with a low skirt of new shoots.
    for (let i=1; i<=4; i++) {
      const h = i*.14*scale, r = (.285-.019*i)*scale;
      g.turn(tint(bark,.81+.067*i),p,[[h-.1*scale,r],[h,r+.038*scale],[h+.028*scale,r-.017*scale]],"y",8);
    }
    for (let i=0; i<25; i++) {
      const a = i*2.4, u = Math.sin(a)*scale, v = Math.cos(a)*scale;
      const d = .57+.18*Math.cos(i*7);
      g.triangle(i%3 ? box : [.32,.462,.126],
        [x+.22*u-.14*v,y-.059,z+.22*v+.14*u],[x+.22*u+.14*v,y-.059,z+.22*v-.14*u],
        [x+d*u,y+scale*(.33+.113*Math.cos(i*3)),z+d*v],.41,1.09);
    }
  }
  for (let i=0; i<31; i++) {
    const a = i*2.4+x, t = i/30;
    const reach = scale*(1.74-1.18*t+.15*Math.sin(i*7));
    const tip = scale*(.03+1.86*t+.154*Math.cos(i*3));
    const c = Math.cos(a), s = Math.sin(a);
    const blade = (d: number, side: number): Vertex => {
      const width = side*scale*(.206-.06*t);
      return [x+reach*d*s+width*c,
        y+scale*(.72+.61*Math.sin(Math.PI*d*.89)-.085*Math.abs(side))+tip*d,
        z+reach*d*c-width*s];
    };
    const leaf = tint(i%3 ? box : [.31,.486,.134], .68+.61*t);
    const root = blade(0,0), end = blade(1,0);
    if (near) {
      const mid = blade(.54,0);
      for (const side of [-1,1]) {
        const edge = blade(.53,side);
        g.triangle(leaf,root,edge,mid,.74,1.13);
        g.triangle(leaf,mid,edge,end,1,1.14);
      }
    } else {
      const a = blade(.54,-1), b = blade(.54,1);
      g.triangle(leaf,a,b,root,1,.4);
      g.triangle(leaf,a,b,end,1,1.14);
    }
  }
}

/** The centre is soil, not a flat coloured cap. All planting heights are
 * relative to this profile. The footbridge has its own clear outer annulus. */
export function plantIsland(g: Props, name: string, r: number, near: boolean) {
  const small = r < 9, renhe = name === "人和街转盘";
  const id = small ? 1231 : renhe ? 834 : 549;
  const edge = r-(small ? .4 : .55);
  const slope = (d: number) => .385+(small ? .48 : .8)*Math.max(0,1-d*d/(edge*edge));
  const ground = (d: number, a: number, offset = 0) => radial(d,a,slope(d)+offset);
  const sides = small ? 64 : 128;
  const rows = near ? 12 : 6;
  g.surface(turf,sides,rows,(i,j) => ground(edge*(1-j/rows),tau*i/sides),
    (i,j) => {
      const t = j/rows, a = tau*i/sides;
      const shade = renhe ? .75+.25*Math.min(1,5*t) : 1;
      const root = .54+.46*Math.min(1,edge*(1-t)/(renhe ? 3.2 : 1.48));
      return root*shade*(.68+.29*Math.sin(Math.PI*t)+.061*Math.sin(5*a+13*t));
    });

  // A clipped hedge follows the slope. Its rounded shoulder catches a
  // highlight above the dark contact line at the base.
  function hedge(color: Tint, path: Profile, width: Profile, height: number) {
    const n = near ? sides*2 : sides;
    const shape = near ? [-1,-.97,-.72,.09,.77,.98,1] : [-1,-.81,.04,.81,1];
    const level = near ? [-.09,.6,.89,1,.91,.62,-.09] : [-.09,.82,1,.82,-.09];
    g.surface(color,n,shape.length-1,(i,j) => {
      const a = i*tau/n;
      const d = path(a) + width(a)*shape[j];
      const ripple = .022*Math.cos(27*a)+.017*Math.sin(49*a+2*j);
      return ground(d,a,height*level[j]+ripple);
    }, (i,j) => .43+.61*level[j]+.058*Math.cos(i*1.42+j*.91));
  }
  const outer = edge - (renhe ? 2.85 : small ? .85 : 1.41);
  const border = (a: number) => outer + (small ? .09 : .22)*Math.sin((renhe ? 4 : 3)*a);
  hedge(box,border,() => small ? .31 : .54,small ? .37 : .52);

  // Individual groups of marigolds and salvia, below the signs. Coarse
  // foliage stays in the distance; tiny petals only exist in the close mesh.
  const petalsRng = random(id+1);
  const n = near ? (small ? 47 : 112) : 0;
  const petals = blossom[renhe ? 0 : small ? 2 : 1];
  for (let i=0; i<n; i++) {
    const a = tau*(i+.28*petalsRng())/n;
    const d = border(a)+(small ? .42 : .78)+.095*petalsRng();
    const h = .18+.13*petalsRng();
    const [x,y,z] = ground(d,a);
    for (let k=0; k<5; k++) {
      const t = k*2.4+a;
      const u = Math.sin(t), v = Math.cos(t);
      const l = .23+.07*petalsRng();
      const top: Vertex = [x+l*u,y+h*(.8+.26*petalsRng()),z+l*v];
      g.triangle(k%2 ? box : [.34,.48,.103],[x+.16*v,y-.03,z-.16*u],[x-.16*v,y-.03,z+.16*u],top,.58,1.24);
      if (k === 4) continue;
      const [tx,ty,tz] = top;
      const petal = (along: number, across: number): Vertex =>
        [tx+along*u+across*v,ty+.054-.48*along,tz+along*v-across*u];
      g.quad(k === 3 ? blossom[0] : petals,petal(.08,0),petal(0,.081),petal(-.078,0),petal(0,-.081));
    }
  }

  // Keep bush placement independent of the near-only flower geometry.
  const seed = random(id);
  if (small) {
    hedge(privet,a => 2.99+.23*Math.cos(3*a),() => .48,.43);
    cycad(g,ground(0,0),.94,near);
  } else if (renhe) {
    // The inner lawn remains visible through the four walks.
    hedge(privet,a => 8.54+.29*Math.sin(4*a),a => .44+.12*Math.cos(4*a),.29);
    for (let i=0; i<3; i++) cycad(g,ground(1.52,tau*i/3),i===0 ? 1.34 : 1.03,near);
  } else {
    // The west island has two red sweeps either side of a green strip.
    hedge(privet,a => 9.84+.31*Math.cos(2*a),() => .53,.46);
    for (const sign of [-1,1]) {
      for (let i=0; i<18; i++) {
        const a = (i-8.5)*.137+sign*Math.PI*.5;
        const d = 7.84+.36*Math.cos(2*a);
        shrub(g,ground(d,a,-.16),1.23,.86+.23*Math.cos(a*3),tint(photinia,.89+.21*seed()),near);
      }
    }
    cycad(g,ground(0,0),1.52,near);
    for (const a of [0,Math.PI]) cycad(g,ground(4.01,a),.92,near);
  }

  // Stagger the roots in each group of three to overlap the crowns.
  const groups = small ? 3 : renhe ? 5 : 4;
  for (let i=0; i<groups; i++) {
    const a = tau*(i+.18)/groups, d = small ? 1.71 : renhe ? 4.42 : 4.95;
    const size = small ? .45 : .91+.31*seed();
    for (let k=-1; k<=1; k++) {
      const w = size*(k ? .72 : 1.04);
      shrub(g,ground(d+k*.56*size,a+k*size/d,-.11),w,1.27*w,k===1 ? [.303,.451,.125] : box,near);
    }
  }
}
