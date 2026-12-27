import type { Mesh, ShaderMaterial } from "../babylon";
import type { RenderQuality } from "../render/quality";
import { random } from "./county/palette";
import { Finish, SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

const bark: Tint = [.29,.225,.171];
const lime: Tint = [.29,.225,.171,Finish.wood];
const tau = Math.PI*2;
type Species = "tree" | "sapling" | "shrub";
type Path = (t: number) => Vertex;

function offset(p: Vertex, angle: number, length: number, height: number): Vertex {
  return [p[0]+Math.sin(angle)*length,p[1]+height,p[2]+Math.cos(angle)*length];
}

/** All three levels sample the same curved limbs and branching points.
 * Forks emerge from inside the parent instead of meeting at a single hub. */
function arch(a: Vertex, b: Vertex, bend: number, lift: number): Path {
  return t => {
    const d = t*(1-t)*4, x = b[0]-a[0], z = b[2]-a[2];
    return [a[0]+t*x+bend*d*z, a[1]+t*(b[1]-a[1])+lift*d, a[2]+t*z-bend*d*x];
  };
}

class Broadleaf extends SceneryMesh {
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

  /** A blade folds along its midrib. The narrow end droops below the
   * shoulders. Alternate sides of the stem and vary the pitch and roll. */
  blade(tint: Tint, bud: Vertex, angle: number, size: number, tilt: number, roll: number) {
    const shoulder = offset(bud,angle,.31*size,(.31*tilt+.1)*size);
    const fore = offset(bud,angle,.68*size,(.68*tilt+.14)*size);
    const tip = offset(bud,angle,size,tilt*size);
    // The midrib runs along v=0, all the way from bud to tip.
    this.groupUV(0,0);
    for (const sign of [-1,1]) {
      const side = angle+sign*Math.PI/2;
      const left = offset(shoulder,side,.215*size,(sign*roll-.08)*size);
      const right = offset(fore,side,.198*size,(sign*roll-.11)*size);
      this.quad(tint,bud,left,right,tip,1+sign*.062);
      this.uvs!.push(0,0,.31,sign,.68,sign,1,0);
    }
  }
}

function grow(species: Species, lod: number, street: boolean) {
  const slim = species === "sapling", shrub = species === "shrub";
  const g = new Broadleaf();
  const rng = random(shrub ? 377 : slim ? 493 : street ? 824 : 37);
  const scale = shrub ? .44 : slim ? .69 : 1;
  const count = shrub ? 8 : slim ? 10 : 15;
  const trunk: Path = t => [.088*Math.sin(7*t)-.26*t*t,
    -.24+t*(shrub ? .82 : 4.97),.059*Math.sin(12*t)+.099*t];
  g.wood(trunk,scale*.194,.014,lod ? 8 : 19,lod ? 7 : 14,true,street);
  for (let i=0;i<count;i++) {
    const f = i/(count-1), angle = i*2.4+.44*rng();
    const base = trunk((shrub ? .21 : slim ? .255 : .332)+f*.55+.026*rng());
    const span = scale*(1.44+.41*rng())*Math.sqrt(1-.97*f*f);
    const height = shrub ? .29+.43*f : (slim ? 1.74+2.8*f : 2.49+2.03*f)+.33*rng();
    const tip = offset(base,angle,span,height-base[1]);
    const main = arch(base,tip,.39*rng()-.205,scale*(.32-.37*rng()));
    const radius = (.095-.056*f)*scale;
    g.wood(main,radius,.011*scale,lod ? 3 : 7,lod ? 4 : 7);
    for (let j=0;j<6;j++) {
      const sprout = main(.44+.11*j), side = j%2 ? -1 : 1;
      const dir = angle+side*(.39+1.25*rng());
      const end = offset(sprout,dir,scale*(.37+.29*rng()),scale*(-.23+.96*rng()));
      const secondary = arch(sprout,end,side*.13,-.089*scale);
      const shade = .51+.47*f+.32*rng();
      if (lod<2) g.wood(secondary,.34*radius,.004*scale,lod ? 1 : 3,lod ? 3 : 4);
      // Keep the branch layout independent of the leaf tessellation.
      const tips = random(2517+i*973+j*327);
      for (let k=0;k<7;k++) {
        const root = secondary(.28+.119*k);
        const a = dir+k*2.4+tips()*.39;
        const delta = scale*(.259+.226*tips());
        const head = offset(root,a,delta,delta*(tips()*1.9-.53));
        const stem = arch(root,head,0,-.059*scale);
        const amount = shade*(.83+.44*tips());
        const leaf: Tint = [.088+.195*amount,.21+.235*amount,.096+.076*amount,Finish.enamel];
        if (lod===2 && k%2) continue;
        if (lod) {
          const r = scale*(lod===2 ? .319 : .219);
          g.spray(leaf,stem(.69),a,r,.73*Math.sin(4.17*k+i));
          continue;
        }
        g.wood(stem,.007*scale,.002*scale,2,3);
        const blades = random(i*313+j*43+k);
        for (let l=0;l<17;l++) {
          const direction = a+(l%2 ? 1 : -1)*(.43+.91*blades());
          const reach = scale*(.129+.121*blades());
          g.blade(leaf,stem(.112+.055*l),direction,reach,blades()-.58,.36*blades()-.18);
        }
      }
    }
  }
  return g;
}

/** Keep the original planting bed footprint. Its boxwood is pruned
 * into an uneven hedge with some new shoots above the cut. */
function hedge(lod: number) {
  const g = new Broadleaf(), rng = random(137);
  const curb: Tint = [.36,.342,.293];
  g.box([.227,.176,.123],0,.014,0,2.21,.283,.98);
  for (const side of [-1,1]) {
    g.box(curb,side*1.12,.025,0,.08,.32,1.08);
    g.box(curb,0,.025,side*.5,2.16,.32,.08);
  }
  for (let i=0;i<132;i++) {
    const x = (i%22-10.5)*.087, z = (Math.floor(i/22)-2.5)*.131;
    const h = .53+.097*Math.cos(x*4+z)+.18*rng();
    const stem = arch([x,.14,z],[x+.23*x,h,z*1.39],rng()-.5,.08);
    if (!lod) g.wood(stem,.013,.003,2,3);
    const tone = .26+rng()*.74;
    const leaf: Tint = [.111+.197*tone,.311+.247*tone,.12+.054*tone,Finish.enamel];
    if (!lod) {
      for (let j=0;j<17;j++) {
        const dir = i*2.4+j*2.39;
        g.blade(leaf,stem(.19+.05*j),dir,.085+.043*Math.sin(i*2.361+j),.18+.31*Math.sin(i+j*3.48),.095);
      }
    } else if (lod===1 || i%2===0) {
      g.spray(leaf,stem(.61),i*2.4,.252,.34);
      if (lod===1) g.spray(leaf,stem(.857),i*2.4+.78,.143,.86);
    }
  }
  return g;
}

/** These are shared by every street instance. Switch only when the
 * quality preset changes, preserving transforms and physics handles. */
export function detailedBroadleaf(base: Mesh, mat: ShaderMaterial, species: Species | "hedge", quality: RenderQuality,
  street = false) {
  const scene = base.getScene();
  const simple = base.getLODLevels().find(l => l.mesh)!;
  const levels: Mesh[] = [];
  let enabled = false;
  const update = () => {
    if (enabled === (quality.tier===2)) return;
    enabled = !enabled;
    if (enabled) {
      base.removeLODLevel(simple.mesh!);
      const size = species==="shrub" || species==="hedge" ? .47 : species==="sapling" ? .69 : 1;
      for (const [lod,distance] of [0,43,94].entries()) {
        if (!levels[lod]) {
          const detail = species==="hedge" ? hedge(lod) : grow(species,lod,street);
          const model = detail.mesh(scene,base.name+".boughs."+lod,mat);
          model.parent = base;
          model.isVisible = false;
          levels.push(model);
        }
        base.addLODLevel(distance*size,levels[lod]);
      }
    } else {
      for (const level of levels) base.removeLODLevel(level);
      base.addLODLevel(simple.distanceOrScreenCoverage,simple.mesh);
    }
  };
  update();
  const observer = scene.onBeforeRenderObservable.add(update);
  base.onDisposeObservable.addOnce(()=>scene.onBeforeRenderObservable.remove(observer));
}
