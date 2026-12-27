import { Building } from "../county/signs";
import { amber, pane, slate, soot, tile, zinc } from "../county/palette";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";

const porcelain: Tint = [.88,.88,.824];
const ink: Tint = [.105,.119,.155,Finish.metal];
const screen: Tint = [.035,.043,.044];
const vermilion: Tint = [.8,.118,.086,Finish.enamel];
const yellow: Tint = [.932,.62,.123,Finish.enamel];
const stop: Tint = [1.12,.075,.039,Finish.lamp];
const silk: Tint = [.945,.092,.065,Finish.lamp];
const reflector: Tint = [.962,.91,.754,Finish.lamp];
const sides = [-1,1];

// Successive bays drop towards the ends of the canopy. Ridge caps turn
// upwards past the white gable walls, following the Fengjie station roof.
function roof(g: Building, x: number, span: number, h: number, depth: number) {
  g.box(porcelain,x,h-.24,0,span,.48,depth*2);
  g.box(slate,x,h-.47,0,span,.15,depth*2+.18);
  g.box(ink,x,h+1.67,0,span,.71,.59);
  g.box(slate,x,h+1.99,0,span+.12,.13,.73);
  for (const face of sides) {
    const lip = depth+.38;
    const left = x-span/2, right = x+span/2;
    const eave = (x0: number, u: number): Vertex =>
      [x0,h+1.9-2.42*u+.62*u*u,face*u*lip];
    for (const s of sides) {
      const end = x+s*(span/2-.092);
      g.quad(porcelain,[end,h-.37,0],[end,h-.37,depth*face],
        [end,h+.45,depth*face],[end,h+2.085,0]);
      g.beam(porcelain,[end,h+2.05,0],[end,h+.343,face*depth],.208,.545);
      g.beam(ink,[end,h+2.336,0],[end,h+.576,face*depth],.14,.346);
      g.beam(ink,[end,h+.576,face*depth],[end,h+.821,face*(depth+.621)],.148,.36);
      g.quad(porcelain,[end,h-.36,face*depth],[end,h+.57,face*depth],
        [end,h+.801,face*(depth+.61)],[end,h+.06,face*(depth+.38)]);
    }
    for (let i=0;i<4;i++) {
      const a=i/4, b=a+.25;
      g.quad(i%2 ? ink : slate,eave(left,a),eave(right,a),eave(right,b),eave(left,b));
    }
    g.box(ink,x,h+.061,face*lip,span,.233,.23);
    g.box(slate,x,h-.027,face*(lip+.098),span,.069,.089);
    for (let j=1;j<span*2;j++) {
      const rib=left+j*.5;
      g.beam(ink,eave(rib,0),eave(rib,.5),.054);
      g.beam(ink,eave(rib,.5),eave(rib,1),.054);
    }
  }
}

function lanterns(g: Building, x: number, z: number) {
  g.box(ink,x,6.38,z+1.034,.095,.113,2.401);
  g.box(vermilion,x,5.004,z,.067,2.808,.065);
  for (let i=0;i<3;i++) {
    const h=5.914-i*.819;
    g.soft(silk,x,h,z,.826,.619,.774,.81,9,5);
    g.box(yellow,x,h-.296,z,.246,.117,.251);
    g.box(yellow,x,h+.296,z,.246,.117,.251);
  }
  g.box(vermilion,x,3.751,z,.116,.479,.121);
}

function island(g: Building, x: number) {
  // Kerb and armoured nose. The black and yellow stripes are aligned
  // with the protective face, well behind the temporary barriers.
  g.box(slate,x,.141,0,1.481,.351,15.31);
  g.box(tile,x,.299,0,1.445,.099,15.29);
  g.box(yellow,x,.604,-7.041,1.48,.934,1.267);
  for (let j=0;j<4;j++) {
    const a=x-.722+.315*j;
    g.quad(ink,[a,.168,-7.68],[a+.154,.168,-7.68],[a+.474,1.064,-7.68],[a+.32,1.064,-7.68]);
  }
  g.box(ink,x,1.194,-7.141,.26,.274,.26);
  g.turn(amber,[x,1.338,-7.141],[[0,.096],[.16,.096],[.188,0]],"y",8);
  g.box(slate,x,1.008,-4.91,.471,1.395,.494);
  g.box(yellow,x,1.484,-4.919,.49,.418,.519);
  g.box(ink,x,2.323,-4.83,.116,1.587,.131);
  g.box(ink,x,3.169,-4.884,.585,.792,.183);
  g.disc(stop,[x,3.245,-4.993],.198,.046,"z",10);
  if (Math.abs(x) === 21) return;
  // Glazed ticket cabin with a projecting window sill and a metal cap.
  g.box(tile,x,1.024,.68,1.38,1.393,3.079);
  g.box(pane,x,2.339,.68,1.319,1.263,3.027);
  g.box(slate,x,1.661,.68,1.513,.143,3.227);
  g.box(ink,x,3.014,.68,1.715,.194,3.386);
  g.box(tile,x,3.151,.68,1.765,.094,3.448);
  g.box(vermilion,x,.943,.68,1.39,.182,3.089);
  for (const s of sides) for (const z of [-.79,.625,2.149]) {
    g.box(zinc,x+s*.644,2.316,z,.094,1.242,.094);
  }
}

function lane(g: Building, x: number) {
  const z = Math.abs(x) < 9 ? -5.61 : -4.89;
  const top = Math.abs(x) === 18 ? 6.58 : 6.97;
  for (const s of sides) {
    g.box(ink,x+s*1.451,top-.666,z,.086,1.256,.084);
    g.box(ink,x+s*1.451,top-.071,z+.32,.098,.097,.712);
  }
  g.box(screen,x,top-1.091,z,4.044,1.081,.264);
  g.tablet(Math.abs(x)===6 || Math.abs(x)===18 ? "tollETC" : "tollClosed",x-.519,top-1.091,z-.142,2.649,.851);
  for (const s of sides) {
    g.beam(stop,[x+.964,top-1.091+.336*s,z-.157],[x+1.639,top-1.091-.336*s,z-.157],.151,.05);
  }
  // The gates remain down across both inbound and outbound lanes.
  g.box(tile,x,1.351,-5.042,5.77,.181,.128);
  for (let j=0;j<7;j++) g.box(vermilion,x-2.436+j*.812,1.351,-5.042,.408,.19,.142);
  g.box(soot,x,6.103,1.2,1.77,.125,.476);
  g.box(reflector,x,6.031,1.2,1.554,.037,.342);
}

function closure(g: Building) {
  // Interlocking water barriers. Use bevelled shoulders and a bright
  // reflector on each unit so the closure stays legible at night.
  const w = 43.5/29;
  for (let j=-14;j<=14;j++) {
    const x=j*w, tint=j%2 ? tile : vermilion;
    g.box(tint,x,.49,8.18,w-.025,1.02,.56);
    g.box(j%2 ? vermilion : reflector,x,.77,8.47,w-.2,.14,.03);
    g.box(tint,x,.135,-8.72,w-.021,.307,.56);
    g.box(tint,x,.613,-8.72,w-.033,.656,.287);
    for (const s of sides) {
      g.quad(tint,[x-.5*w+.01,.287,-8.72+s*.28],[x+.5*w-.01,.287,-8.72+s*.28],
        [x+.5*w-.018,.645,-8.72+s*.143],[x-.5*w+.018,.645,-8.72+s*.143]);
      g.box(slate,x+s*.336,.572,-8.906,.253,.092,.04);
    }
    g.box(j%2 ? vermilion : reflector,x,.79,-8.872,w-.222,.139,.032);
    g.box(tint,x,.967,-8.72,.152,.052,.153);
  }
  for (const x of [-9,0,9]) {
    for (const s of sides) g.box(slate,x+s*1.217,1.277,-8.405,.074,2.451,.074);
    g.box(tile,x,1.954,-8.475,3.669,1.231,.094);
    g.tablet("tollClosed",x,1.954,-8.531,3.529,1.106);
  }
}

/** Local +Z points out of town, with the islands on six-metre centres.
 * All signs and structures use the existing county material in one mesh. */
export function tollBooth(): Building {
  const g = new Building();
  for (const x of [-21,-15,-9,-3,3,9,15,21]) {
    island(g,x);
    for (const z of [-3.616,4.236]) {
      g.box(porcelain,x,3.816,z,.599,7.632,.623);
      g.box(slate,x,1.016,z,.684,2.032,.694);
      g.box(slate,x,6.213,z,.77,.371,.799);
    }
    lanterns(g,x,-5.64);
  }
  g.box(slate,0,6.486,0,42.94,.684,8.927);
  for (const x of [-18,-12,-6,0,6,12,18]) lane(g,x);
  for (const s of sides) {
    // Twin fixtures on the ends of the concrete walls light the forecourt.
    const x = 22*s;
    g.box(slate,x,4.91,-16,.195,9.82,.195);
    for (const k of sides) {
      const u = x + k*1.78;
      g.beam(zinc,[x,8.14,-16],[u,9.37,-16],.132,.122);
      g.box(slate,u,9.41,-16,1.35,.19,.42);
      g.box(reflector,u,9.301,-16,1.23,.08,.36);
    }
    roof(g,s*18.492,6,8.065,4.48);
    roof(g,s*12.181,6.619,9.282,4.824);
    g.box(porcelain,s*18.492,7.132,0,5.912,1.294,8.962);
    g.box(porcelain,s*12.181,7.818,0,6.602,2.116,9.661);
    g.tablet("tollRoad",s*12.181,8.078,-4.842,5.828,1.337);
  }
  roof(g,0,17.761,10.549,5.338);
  g.box(porcelain,0,8.44,0,17.751,3.36,10.679);
  g.tablet("tollName",0,8.417,-5.352,17.239,2.955);
  closure(g);
  return g;
}
