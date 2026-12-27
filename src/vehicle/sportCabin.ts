import { interior } from "./sportInterior";
import type { CarSpec } from "./cars";
import { alloy, carbon, Coachwork, composite, grille, mix, recess, tail, tube, type Finish, type Point } from "./coachwork";

const sides = [-1, 1];
const satin: Finish = [.214,.227,.251,3];
type Pane = (u: number, v: number, depth?: number) => Point;

export function addCabin(body: Coachwork, car: CarSpec, paint: Finish, top: (x:number, z:number)=>Point, glazing: Coachwork) {
  const apex = car.id === "apex-rs", retro = car.id === "retro-wedge";
  const h = apex ? .91 : retro ? .79 : .75;
  const nose = apex ? .883 : retro ? .989 : 1.129;
  const rear = apex ? -1.427 : retro ? -1.492 : -1.302;
  const edge = apex ? .922 : retro ? .899 : .936;
  interior(body,top,h,nose,rear,edge);
  const roof: Pane = (x,t,d=0) => {
    const roll = (2*t-1)**2;
    const w = (apex ? .627 : retro ? .647 : .677) - roll * (apex ? .05 : .02);
    return [
      x*w, h-(apex ? .052 : .022)*roll - (retro ? .026 : .049)*x**4 + d,
      mix(apex ? -.515 : retro ? -.33 : -.441, apex ? .206 : retro ? .281 : .402,t),
    ];
  };
  body.patch(retro ? paint : composite,24,14,(u,v)=>roof(2*u-1,v));
  // All four panes share their corners at the actual shoulder surface.
  // Extending the lower edge a few mm into it closes the curved sill.
  function rise(base: Point, cap: Point, t: number, d: number, face: number): Point {
    const crown = Math.sin(Math.PI*t);
    return [
      mix(base[0],cap[0],t) + base[0]*(.033*crown + d),
      mix(base[1]-.009,cap[1],t) + (apex ? .079 : retro ? .023 : .035)*crown + d*.64,
      mix(base[2],cap[2],t) + d*face,
    ];
  }
  for (const s of sides) {
    const pane: Pane = (u,t,d=0)=>rise(top(s*edge,mix(rear,nose,u)), roof(s,u),t,d,0);
    // The separate tinted material uses RGB for pane UV and orientation
    // (side, windscreen, rear). The ceramic border follows dents exactly.
    glazing.patch((u,v)=>[u,v,0,2],26,14,pane);
    for (const v of [0,.951]) body.patch(recess,26,2,(u,t)=>pane(u,v+.049*t,.009));
    body.patch(satin,26,1,(u,t)=>pane(u,.023+.018*t,.013));
    body.patch(paint,4,14,(u,t)=>roof(s*(1-.092*u),t,.004));
    const rearPost = apex ? .194 : retro ? .318 : .255;
    for (const v of [0,1]) {
      const depth = v ? .049 : rearPost;
      const post = (u: number,t: number) => {
        const tSize = v ? 1.18-.32*t : 1-.29*t+(apex ? .075 : .021)*Math.cos(t*Math.PI*2);
        return mix(v,1-v,u*depth*tSize);
      };
      body.patch(recess,2,14,(u,t)=>pane(post(1+u*.084,t),t,.011));
      body.patch(paint,6,14,(u,t)=>pane(post(u,t),t,.015+.009*Math.sin(u*Math.PI)));
    }
    // Fixed quarter light separated by a slim B post at the latch edge.
    body.patch(carbon,3,12,(u,v)=>{
      const t=.027+.943*v;
      const z = mix(apex ? -.391 : retro ? -.482 : -.435, apex ? -.328 : -.168,t);
      const a=pane(0,t), b=pane(1,t);
      return pane((z-a[2]+u*(retro ? .028 : .041))/(b[2]-a[2]),t,.014);
    });
    if (retro) {
      // A small sliding vent inset in the fixed polycarbonate pane.
      for (const end of [0,1]) {
        body.patch(satin,1,4,(u,v)=>pane(.51+.207*end+.009*u,.178+.488*v,.012));
        body.patch(satin,6,1,(u,v)=>pane(.51+.216*u,.178+.488*end+.023*v,.012));
      }
    }
    mirror(body,paint,pane(.866,.085),s,apex,retro);

    const base = s>0 ? nose : rear;
    const wind: Pane = (x,t,d=0)=>{
      const z = base + s*(1-x*x)*(s>0 ? .186 : .143);
      return rise(top(x*edge,z),roof(x,s>0 ? 1 : 0),t,d,s);
    };
    glazing.patch((u,v)=>[u,v,s>0 ? 1 : 2,2],32,16,(u,v)=>wind(2*u-1,v));
    for (const t of [0,.944]) body.patch(recess,32,2,(u,v)=>wind(2*u-1,t+.056*v,.007));
    for (const edge of sides) {
      const w = s>0 ? .067 : apex ? .148 : .202;
      body.patch(recess,2,16,(u,v)=>wind(edge*(1-w-.024*u),v,.01));
      body.patch(paint,6,16,(u,v)=>wind(edge*(1-u*w),v,.016));
    }
    if (s>0) {
      for (const x of [-.405,.387]) wiper(body,wind,x);
    } else {
      const brakeLine = apex ? .911 : .925;
      body.patch(carbon,10,1,(u,v)=>wind(.575*(u-.5),brakeLine-.022+.091*v,.011));
      body.patch(tail,10,1,(u,v)=>wind(.515*(u-.5),brakeLine+.04*v,.016));
      if (apex) continue;
      // The red car has thin vents in the hatch, while the V10 carries
      // six full-width folded blades above the engine bay.
      const n = retro ? 9 : 6;
      for (let i=0;i<n;i++) {
        const t = .058+.798*i/n;
        const leaf = (u: number,v: number,d: number) => {
          const x = (2*u-1)*(retro ? .648 : .776);
          return wind(x,t+v*(retro ? .043 : .114) + (retro ? 0 : .064*Math.abs(x)),d);
        };
        body.patch(retro ? recess : carbon,20,3,(u,v)=>leaf(u,v,.014+(retro ? .008 : .026)*(1-v)));
        body.patch(retro ? carbon : satin,20,1,(u,v)=>leaf(u,0,mix(.008,retro ? .022 : .04,v)));
      }
    }
  }

  if (!apex && !retro) {
    // Low raised ram-air inlet, tapering into a centre rib over the glass.
    const duct: Pane = (x,t,d=0)=>roof(x*(.268-.09*t),.66-.66*t,
      (.094+.039*t)*(1-x**6)+d);
    body.patch(carbon,18,8,(u,v)=>duct(u*2-1,v));
    body.patch(grille,18,3,(u,v)=>{
      const p=duct(u*2-1,0);
      p[1] = mix(roof((u*2-1)*.268,.66)[1],p[1],v);
      return p;
    });
    body.patch(satin,18,1,(u,v)=>duct(u*2-1,v*.05,.004));
    body.fin(carbon,0,.098,[[h-.051,-.44],[h+.112,-.44],[.795,-.82],[.502,-1.683],[.45,-1.548]]);
  }
}

/** The wiper blade and its spring follow the windshield curvature.
 * Separate rubber, stainless spine and articulated arms keep a profile
 * from the low chase and bonnet cameras. */
function wiper(body: Coachwork, glass: Pane, x: number) {
  const blade = (u: number,v: number,d: number) =>
    glass(x+(u-.5)*.765,.088+.045*u+.018*Math.sin(u*Math.PI)+v,d);
  body.patch(recess,24,2,(u,v)=>blade(u,-.009+.018*v,.006));
  body.patch(carbon,24,4,(u,v)=>blade(u,.01*Math.cos(Math.PI*v),.006+.009*Math.sin(Math.PI*v)));
  body.patch(satin,20,1,(u,v)=>blade(.046+.908*u,-.003+.005*v,.016));
  const boss = (u: number,v: number,r: number,d: number) =>
    glass(x+.326+Math.cos(2*Math.PI*u)*r*v,.03+Math.sin(2*Math.PI*u)*r*v,d);
  body.patch(recess,16,3,(u,v)=>boss(u,v,.032,.009+.016*(1-v**4)));
  body.patch(satin,6,1,(u,v)=>boss(u,v,.012,.026));
  const heel = glass(x+.326,.03,.018), elbow = glass(x+.149,.069,.033);
  tube(body,carbon,.012,heel,elbow,.009);
  tube(body,carbon,.009,elbow,blade(.495,0,.019),.006);
  for (const s of sides) {
    body.patch(carbon,6,2,(u,v)=>blade(.451+.098*u,s*(.013-.005*v),.012+.019*v));
    body.patch(satin,9,1,(u,v)=>blade(.5+s*.315*u,.005*v,.024-.009*u*u));
  }
  body.patch(carbon,6,4,(u,v)=>blade(.451+.098*u,-.008+.016*v,.031+.002*Math.sin(v*Math.PI)));
}

function mirror(body: Coachwork, paint: Finish, anchor: Point, s: number, apex: boolean, retro: boolean) {
  const y = anchor[1] + (retro ? .056 : .084), z = anchor[2]-.104;
  const x = retro ? 1.013 : 1.035;
  const cap: Pane = (u,r,d=0) => {
    const curve = (t:number)=>Math.sign(t)*Math.abs(t)**(apex ? .776 : retro ? .58 : .692);
    const a = curve(Math.cos(2*Math.PI*u)), b = curve(Math.sin(2*Math.PI*u));
    return [s*(x+.142*a*r),y+.069*b*r+.013*a*r,z+d-.048*a*r];
  };
  const mount: Point = [s*(x-.044),y-.052,z+.049];
  const shoulder: Point = [s*(x-.116),y-.068,z+.056];
  tube(body,carbon,.032,anchor,shoulder,.023);
  tube(body,carbon,.023,shoulder,mount,.032);
  tube(body,satin,.03,anchor,[anchor[0]+s*.037,anchor[1]+.004,anchor[2]-.012],.022);
  if (!retro) tube(body,satin,.012,[anchor[0],anchor[1],anchor[2]+.052],[s*(x-.012),y-.052,z+.033]);

  // The upper shell returns over the black gasket. A moulded, fluted
  // repeater wraps the outer corner on each of the two modern models.
  const cover = (u: number,v: number,d=0) => {
    const a = .5*Math.PI*v;
    return cap(u,Math.sin(a)*(1+d),.124*Math.cos(a)+d*.11);
  };
  body.patch(carbon,44,12,(u,v)=>cover(u,v));
  body.patch(paint,26,10,(u,v)=>cover(.008+u*.484,.014+.846*v,.016));
  body.patch(satin,24,2,(u,v)=>cover(.008+.484*u,.86+.025*v,.015*(1-v)));
  if (!retro) {
    body.patch(recess,20,5,(u,v)=>cover(-.047+.086*v,.215+.674*u,.021));
    body.patch(alloy,20,3,(u,v)=>cover(-.029+.05*v,.23+.63*u,.028));
    for (let i=0;i<13;i++) body.patch([.53,.579,.606,3],2,4,(u,v)=>
      cover(-.021+.032*v,.247+(i+.84*u)*.046,.035+.008*Math.sin(Math.PI*v)));
  }
  // Polished return, rubber seal, recessed edge and convex mirror.
  body.patch(recess,44,1,(u,v)=>cap(u,1-.076*v,-.014*v));
  body.patch(satin,44,1,(u,v)=>cap(u,.924-.042*v,-.014+.004*v));
  body.patch(carbon,44,1,(u,v)=>cap(u,.882-.044*v,-.01+.016*v));
  body.patch([.376,.421,.449,3],44,6,(u,v)=>cap(u,.838*v,-.008+.014*v*v));
}
