import { plantLevels } from "./plantLod";
import type { Mesh, ShaderMaterial } from "../babylon";
import type { RenderQuality } from "../render/quality";
import { random } from "./county/palette";
import { Finish, type Tint } from "./sceneryMesh";
import { arch, Branches, offset, type Path } from "./branches";

type Species = "tree" | "sapling" | "shrub";
function grow(species: Species, lod: number, street: boolean) {
  const slim = species === "sapling", shrub = species === "shrub";
  const g = new Branches();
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
  const g = new Branches(), rng = random(137);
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
  const size = species==="shrub" || species==="hedge" ? .47 : species==="sapling" ? .69 : 1;
  plantLevels(base,quality,2,[0,43*size,94*size],lod=>{
    const detail = species==="hedge" ? hedge(lod) : grow(species,lod,street);
    return detail.mesh(base.getScene(),base.name+".boughs."+lod,mat);
  });
}
