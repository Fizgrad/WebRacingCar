import type { Mesh, ShaderMaterial } from "../babylon";
import type { RenderQuality } from "../render/quality";
import { Branches, arch, offset } from "./branches";
import { plantLevels } from "./plantLod";
import { random } from "./county/palette";
import { Finish, type Tint, type Vertex } from "./sceneryMesh";

/** Pine needles form little fans at the ends of lifted twigs. Retain
 * these tips while simplifying the wood and combining the inner sprays. */
function pine(lod: number) {
  const g = new Branches(), rng = random(9284);
  const trunk = (t: number): Vertex => [
    .087*Math.sin(5*t)-.19*t*t,5.47*t-.21,.108*Math.sin(8*t)*t+.145*t,
  ];
  g.wood(trunk,.12,.012,lod ? 8 : 17,lod ? 6 : 11,true);
  for (let i=0;i<47;i++) {
    const f = i/46, angle = i*2.4+.51*rng();
    const root = trunk(.193+.76*f);
    const span = (.99+.72*rng())*(1.-.887*f)**.62;
    const head = offset(root,angle,span,(rng()-.62)*.43+.275*f);
    const branch = arch(root,head,(rng()-.5)*.26,-.23*span);
    const r = .04-.028*f;
    g.wood(branch,r,.007,lod ? 2 : 4,lod ? 3 : 5);
    for (let j=0;j<7;j++) {
      const a = angle+(j%2 ? 1 : -1)*(.3+.98*rng());
      const l = (.29+.23*rng())*(1.-.56*f);
      const start = branch(.317+.112*j);
      const end = offset(start,a,l,(.16+.65*rng())*l);
      const path = arch(start,end,.16*Math.sin(j+i),-.071*span);
      const tint = .67*f+.33*rng();
      const leaf: Tint = [.142+.156*tint,.267+.218*tint,.157+.114*tint];
      if (lod===2 && j%2) continue;
      if (lod<2) g.wood(path,r*.36,.004,lod ? 1 : 2,3);
      const size = (.161+.39*l)*(lod===2 ? 1.25 : 1);
      g.needles(leaf,path,a,size,.22*Math.sin(i+j));
      if (lod<2) g.needles(leaf,path,a,size*.88,1.15);
      if (lod) continue;
      // Thin outer tufts bend upwards, exposing some of the branch tips.
      for (let k=0;k<4;k++) {
        const tip = path(.55+.15*k);
        for (let b=0;b<11;b++) {
          const turn = b*2.4+k;
          const side = turn+Math.PI/2;
          const reach = .083+.054*Math.sin(b*1.97+k+angle);
          const top = offset(tip,turn,reach,.095+.048*Math.sin(turn*2.32));
          g.triangle(leaf,offset(tip,side,-.009,0),offset(tip,side,.009,0),top,.71,1.31);
        }
      }
    }
  }
  return g;
}

/** A thicket of recurved canes and smaller shoots at the foot of
 * a slope. Open space between the stems lets the ground show through. */
function thicket(lod: number) {
  const g = new Branches(), rng = random(5371);
  for (let i=0;i<5;i++) {
    const x = .39*Math.sin(i*2.14), z = (i-2)*.71;
    const r = .58 + .167*Math.sin(i*3.63), h = .67 + .24*Math.cos(i*1.77+2);
    for (let j=0;j<12;j++) {
      const dir = j*2.4+i+.43*Math.sin(2.71*j);
      const reach = r*(.525+.469*rng());
      const base: Vertex = [x+.112*Math.sin(dir),-.183,z+.084*Math.cos(dir)];
      const head = offset(base,dir,reach,h*(.61+.62*rng()));
      const cane = arch(base,head,.35*Math.cos(i+j),.262*h);
      if (lod<2) g.wood(cane,.009,.002,lod ? 2 : 5,3);
      if (j%2===0) {
        // Low shoots open under the older arched canes.
        const foot = cane(.176), a = dir+.64;
        const low = arch(foot,offset(foot,a,reach*.83,.082+.066*Math.sin(i+j)),.19,.134);
        if (!lod) g.wood(low,.006,.0015,3,3);
        for (let k=0;k<3;k++) {
          const tip = low(.33+.31*k);
          if (lod) {
            if (k===1) g.spray([.168,.302,.111],tip,a,.154,.61);
          } else for (let b=0;b<4;b++) {
            g.blade([.173,.337,.126,Finish.enamel],tip,a+b*2.4,.103+.012*k,.28*Math.cos(b+k),.15);
          }
        }
      }
      for (let k=0;k<5;k++) {
        const t = .306+.173*k, tip = cane(t);
        const amount = .496+.19*Math.sin(i*3.71)+.28*rng()+.257*t;
        const tint: Tint = [.069+.197*amount,.189+.257*amount,.087+.064*amount,Finish.enamel];
        if (lod===2 && k%2) continue;
        if (lod || k===1) g.spray(tint,tip,dir+k*2.4,lod===2 ? .287 : lod===1 ? .19 : .12,.487);
        if (!lod) {
          for (let b=0;b<7;b++) {
            const a = dir+2.4*b+.74*k+.183*j;
            const l = .064+.062*(.5+.5*Math.sin(b*1.49+j*2.1));
            g.blade(tint,tip,a,l,.61*Math.cos(3.67*b+j),.21*Math.sin(b+j));
          }
          if (k===4 && j%4===0) {
            const bloom = offset(tip,dir,.032,.08);
            for (let b=0;b<5;b++) {
              const a = b*Math.PI*.4;
              g.triangle([.927,.884,.744,Finish.cloth],offset(bloom,a-.46,.033,.013),
                offset(bloom,a+.46,.033,.009),bloom,1,.784);
            }
          }
        }
      }
    }
  }
  return g;
}

export function woodlandLevels(conifer: Mesh, brush: Mesh, leaf: ShaderMaterial, quality: RenderQuality) {
  const scene = conifer.getScene();
  plantLevels(conifer,quality,1,[0,39,91],lod=>pine(lod).mesh(scene,"pine.sprays."+lod,leaf));
  plantLevels(brush,quality,1,[0,23,57],lod=>thicket(lod).mesh(scene,"bramble.canopy."+lod,leaf),123);
}
