import { alloy, carbon, grille, mix, recess, tube, type Coachwork, type Finish, type Point } from "./coachwork";

const seat: Finish = [.142,.152,.16,0];
const leather: Finish = [.073,.082,.093,0];
const belt: Finish = [.51,.047,.029,0];

/** Cabin visible through the tinted glass. The parcel shelf follows the
 * inside of the shoulder loft, bounded by the front and rear glass seals. */
export function interior(g: Coachwork, top: (x:number,z:number)=>Point,
  h: number, nose: number, rear: number, edge: number) {
  g.patch(recess,32,42,(u,v)=>{
    const x=2*u-1, rearward=rear-.143*(1-x*x), forward=nose+.186*(1-x*x);
    const p=top(x*edge,mix(rearward,forward,v));
    p[1]+=.006;
    return p;
  });

  const base=.42;
  for (const s of [-1,1]) {
    // The two headrests have rounded shoulders, upholstered bolsters
    // and twin belt slots on a tilted seat back.
    const bucket = (u:number,v:number,d:number):Point=>{
      const w=.171-.056*v-.028*v**8;
      return [s*.338+u*w,mix(base,h-.096,v)-.035*u**4,-.21-.114*v+.081*u**4+d];
    };
    g.patch(seat,18,12,(u,v)=>bucket(2*u-1,v,0));
    g.patch(leather,18,12,(u,v)=>bucket(2*u-1,v,-.069));
    g.patch(carbon,18,4,(u,v)=>bucket(2*u-1,1+.009*Math.sin(v*Math.PI),-.069*v));
    for (const side of [-1,1]) {
      g.patch(carbon,6,12,(u,v)=>bucket(side*(1+.101*Math.sin(u*Math.PI)),v,-.069*u));
      g.patch(recess,6,3,(u,v)=>bucket(side*(.218+.429*u),.539+.126*v,.006));
      g.patch(belt,4,6,(u,v)=>bucket(side*(.27+.249*u+.035*v),.588*v,.009));
      g.patch(leather,6,5,(u,v)=>bucket(side*(.839+.095*u),.04+.938*v,.006));
    }
    tube(g,carbon,.021,[s*.563,.417,-.32],[s*.486,h-.048,-.316]);
    tube(g,carbon,.015,[s*.487,h-.055,-.318],[-s*.417,.44,-.949]);
  }
  // Instrument binnacle, steering rim with three spokes and an interior
  // mirror suspended from the windscreen header.
  g.patch(leather,26,12,(u,v)=>{
    const x=2*u-1;
    return [.682*x,.361+(.06+.056*Math.exp(-((x-.49)**2)/.06))*Math.sin(v*Math.PI),.411+.34*v];
  });
  const column: Point = [.33,.453,.258];
  const rim=(a:number,r:number,d:number):Point=>[
    column[0]+r*Math.cos(a),column[1]+r*Math.sin(a),column[2]+.31*r*Math.sin(a)+d,
  ];
  tube(g,carbon,.038,column,[.33,.391,.531]);
  g.patch(leather,48,8,(u,v)=>rim(Math.PI*2*u,.147+.016*Math.cos(Math.PI*2*v),.017*Math.sin(Math.PI*2*v)));
  for (const a of [.05,3.09,4.712]) tube(g,carbon,.021,column,rim(a,.144,0),.015);
  g.patch(grille,8,3,(u,v)=>rim(1.508+.124*u,.161,.012*v));
  const stalk: Point = [0,h-.147,.225];
  tube(g,carbon,.011,[0,h-.055,.122],stalk);
  const mirror=(u:number,v:number,d:number):Point=>[
    .117*(2*u-1)*(1-.14*(2*v-1)**4),h-.183+.061*v,.225+d-.014*u,
  ];
  g.patch(leather,12,6,(u,v)=>mirror(u,v,.016));
  g.patch(alloy,12,6,(u,v)=>mirror(u,v,-.001));
  for (const e of [0,1]) {
    g.patch(carbon,12,1,(u,v)=>mirror(u,e,-.001+.017*v));
    g.patch(carbon,6,1,(u,v)=>mirror(e,u,-.001+.017*v));
  }
}
