import { alloy, carbon, type Coachwork, type Finish, mix, type Point, recess } from "./coachwork";

type Radial = (x: number, r: number, a: number) => Point;
const tau = 2*Math.PI;
const sidewall: Finish = [.095,.1,.107,12];
const tread: Finish = [.128,.131,.134,12];
const edge: Finish = [.073,.075,.079,12];
const relief: Finish = [.149,.15,.157,12];

/** x spans the tyre width, radius is a fraction of its rolling radius.
 * A continuous carcass sits behind five staggered bands of tread. */
export function sportTyre(g: Coachwork, half: number, radial: Radial) {
  const band = (mat: Finish, x0: number, r0: number, x1: number, r1: number) =>
    g.patch(mat,96,1,(u,v)=>radial(half*mix(x0,x1,v),mix(r0,r1,v),tau*u));
  band(recess,-.985,0,-.985,.919);
  band(edge,-.985,.919,-.905,.973);
  band(recess,-.905,.973,.905,.973);
  band(edge,.905,.973,.977,.947);
  band(sidewall,.977,.947,1,.921);
  band(sidewall,1,.921,1.029,.878);
  band(sidewall,1.029,.878,1.026,.831);
  band(edge,1.026,.831,1,.78);

  // Crown each block and return the shoulders down the sidewall. The
  // trailing wall exposes a real groove even at a grazing angle.
  for (const row of [-2,-1,0,1,2]) {
    const outer = Math.abs(row)===2;
    const count = outer ? 52 : 43;
    const width = outer ? .381 : .318;
    const centre = outer ? row*.373 : row*.367;
    for (let i=0; i<count; i++) {
      const at = (u: number,v: number,inset: number) => {
        const bend = outer ? .53*row*u*.5 : row ? .29*row*u : .16*Math.abs(2*u-1);
        const angle = tau * (i+.27*row+bend+v*(outer ? .886 : .923))/count;
        const x = centre+(u-.5)*width;
        const shoulder = Math.max(0,(Math.abs(x)-.746)/.19);
        const r = 1-.036*shoulder**2-.0025*(2*u-1)**4;
        return radial(half*x,r-inset,angle);
      };
      g.patch(tread,outer ? 5 : 2,2,(u,v)=>at(u,v,.0024*(2*v-1)**2));
      for (const e of [0,1]) {
        g.patch(edge,outer ? 5 : 2,1,(u,v)=>at(u,e,.0024+.028*v));
        g.patch(edge,2,1,(u,v)=>at(e,u,.0024*(2*u-1)**2+.029*v));
      }
    }
  }

  // Moulded bead, narrow banding, raised sidewall lettering and
  // a metal valve collar just inside the forged lip.
  for (const r of [.792,.813,.895,.91]) {
    const x = r<.82 ? 1+(r-.78)*.51 : 1+.029*(.921-r)/.043;
    band(relief,x,r-.004,x+.01,r);
    band(edge,x+.01,r,x,r+.005);
  }
  const mark = (a:number,r:number,w:number,h:number,lean=0) =>
    g.patch(relief,Math.ceil(w/.021),1,(u,v)=>radial(half*1.034,r+v*h,a+u*w+v*lean));
  for (const a of [0,Math.PI]) {
    // Raised directional arrows next to groups of knurling.
    for (const s of [-1,1]) {
      for (let j=0; j<8; j++) mark(a+s*(.29+j*.033),.84,.016,.033,.018);
      for (const dir of [-1,1]) mark(a+s*.619,.857,.021,.022*dir,.029);
    }
    // The same FJ code used on the plate, in moulded black rubber.
    mark(a-.183,.83,.014,.05,.012);
    mark(a-.172,.87,.045,.01,.002);
    mark(a-.176,.851,.034,.009,.002);
    mark(a-.083,.838,.014,.04,.011);
    mark(a-.117,.83,.047,.01);
    mark(a-.12,.833,.012,.018);
    for (let i=0;i<3;i++) mark(a-.027+.025*i,.836,.014,.036,.014);
    mark(a+.067,.836,.13,.012,.006);
    mark(a+.077,.86,.123,.012,.006);
  }
  const valve = (mat: Finish, d: number, r: number, depth: number) =>
    g.patch(mat,10,1,(u,v)=>{
      const p = radial(half+d+depth*v,.723,1.715);
      p[1]+=r*Math.cos(tau*u);
      p[2]+=r*Math.sin(tau*u);
      return p;
    });
  valve(carbon,-.056,.008,.048);
  valve(alloy,-.008,.006,.008);
  valve(recess,0,.006,.006);
}
