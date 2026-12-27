import type { Mesh, ShaderMaterial } from "../babylon";
import type { RenderQuality } from "../render/quality";
import { random } from "./county/palette";
import { plantLevels } from "./plantLod";
import { Finish, SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

type Habitat = "grass" | "meadow" | "shoulder";

interface Tuft {
  x: number;
  z: number;
  h: number;
  turn: number;
  tone: number;
  plume: boolean;
}

/** Every distance samples the same tussocks, including the tall flowering
 * stems. Stay inside the planting envelope tested by the road generator. */
function patch(kind: Habitat) {
  const rng = random(283741);
  const tufts: Tuft[] = [];
  const count = kind==="grass" ? 154 : kind==="shoulder" ? 64 : 62;
  for (let i=0;i<count;i++) {
    const turn = i*2.4 + rng()*.35;
    const radius = Math.sqrt((i+.15)/count);
    const z = (kind==="grass" ? 5.09 : kind==="shoulder" ? 2.77 : 2.03)*radius*Math.sin(turn);
    const reach = kind==="grass" ? 1.38 : kind==="shoulder" ? .404 : .752;
    const x = (kind==="grass" ? 1.53 : 0)+reach*radius*Math.cos(turn)+.058*Math.sin(3*z);
    const scale = kind==="grass" ? .341 : kind==="shoulder" ? .264 : .587;
    const bed = .84+.21*Math.sin(z*2.31+x)+.15*Math.cos(z*1.29-4.08*x);
    const h = scale*(.62+.76*rng())*bed*(1-.33*radius**4);
    const tone = .53*rng()+.44*(.5+.5*Math.sin(x*2.31+z*1.68));
    const plume = h>.71*scale && rng()<(kind==="meadow" ? .36 : .146);
    tufts.push({ x,z,h,turn,tone,plume });
  }
  return tufts;
}

/** A blade curls away from its sheath and turns edge-on at its tip.
 * Shorter inner shoots stand upright, older blades bend under their weight. */
function blade(g: SceneryMesh, tuft: Tuft, j: number, lod: number) {
  const { x,z,turn,tone,h } = tuft;
  const a = turn+j*2.399;
  const age = .5+.5*Math.cos(j*1.94+turn);
  const c = Math.cos(a), s = Math.sin(a);
  const green = .61*tone+.39*age;
  const tint: Tint = age>.89 && tone>.61 ? [.512,.448,.219,Finish.wood] :
    [.139+.195*green,.319+.163*green,.111+.076*green];
  const width = (.007+.007*age)*(lod===2 ? 3.32 : lod ? 1.64 : 1);
  const reach = (.31+.66*age)*Math.min(.53,h);
  const height = h*(1.056-.77*age);
  const point = (t: number, side: number): Vertex => {
    const d = .03+.077*age+.019*Math.sin(a*3.56)+reach*(.36*t+.64*t*t);
    const lift = -.099*(1-t)+height*t+1.18*h*age*t*(1-t);
    const w = width*side*(1-t*t);
    const twist = a+.75*t;
    return [x+c*d-w*Math.sin(twist),lift,z+s*d+w*Math.cos(twist)];
  };
  let l = point(0,-1), r = point(0,1);
  const segments = lod===2 ? 1 : lod ? 2 : 4;
  for (let k=1;k<segments;k++) {
    const t = k/segments;
    const u = point(t,-1), v = point(t,1);
    g.quad(tint,l,r,v,u,.48+t*.66);
    l = u;
    r = v;
  }
  g.triangle(tint,l,r,point(1,0),lod===2 ? .55 : .97,1.28);
}

/** The fine aristae radiate from a curved rachis. Their warm, paper-thin
 * hairs catch backlight along the bank, even when the roots are in shade. */
function panicle(g: SceneryMesh, tuft: Tuft, lod: number) {
  const {x,z,h,tone,turn} = tuft;
  const c = Math.cos(turn), s = Math.sin(turn);
  const seed: Tint = [.608+.17*tone,.527+.15*tone,.311+.144*tone,Finish.lamp];
  const stem: Tint = [.457,.484,.221,Finish.wood];
  const axis = (t: number, w=0): Vertex => {
    const lean = .148*t*t+.34*Math.max(0,t-.91);
    return [x+c*lean*h-s*w, h*(1.19*t-.66*Math.max(0,t-.95)**2)-.06*(1-t),z+s*lean*h+c*w];
  };
  const sections = lod ? 2 : 5;
  const width = lod===2 ? .012 : lod===1 ? .006 : .003;
  for (let i=0;i<sections;i++) {
    const a = i/sections, b = (i+1)/sections;
    g.quad(stem,axis(a,-width),axis(a,width),axis(b,width),axis(b,-width),.68+.39*b);
  }
  const n = lod===2 ? 3 : lod ? 8 : 23;
  for (let i=0;i<n;i++) {
    const t = i/n;
    const a = turn+2.39*i;
    const reach = Math.min(.11,h*.169)*(1-.67*t);
    const w = (lod===2 ? .024 : lod ? .012 : .006)*(1-.49*t);
    const base = axis(.933+.293*t);
    const point = (u: number, side: number): Vertex => [
      base[0]+u*(Math.cos(a)*reach+.034*c)-side*w*Math.sin(a),
      base[1]+u*(reach+.044),
      base[2]+u*(Math.sin(a)*reach+.034*s)+side*w*Math.cos(a)];
    g.triangle(seed,point(.35,-1),point(.35,1),point(1,0),.89,1.21);
    g.triangle(seed,point(.35,-1),point(.35,1),base,.89,.702);
  }
}

export function meadowLevels(base: Mesh, mat: ShaderMaterial, quality: RenderQuality, kind: Habitat) {
  const tufts = patch(kind);
  const limit = kind==="shoulder" ? 62 : 74;
  plantLevels(base,quality,1,kind==="meadow" ? [0,27,53] : [0,19,41],lod=>{
    const g = new SceneryMesh();
    for (const tuft of tufts) {
      for (let j=0;j<(lod===2 ? 3 : lod ? 7 : 13);j++) blade(g,tuft,j,lod);
      if (tuft.plume) panicle(g,tuft,lod);
    }
    return g.mesh(base.getScene(),base.name+".blades."+lod,mat);
  },limit);
}
