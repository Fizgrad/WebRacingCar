import { Building } from "./signs";
import { plaster, slate, soot, step, tint, zinc } from "./palette";
import type { Tint } from "../sceneryMesh";

// Local -Z is the road face. All paving shares the slope of the original
// section and the same end cuts at crossings and driveway openings.
export function sidewalk(near:boolean) {
  const g=new Building();
  const stone: Tint = [.531,.517,.489];
  const tactile: Tint = [.813,.578,.246];
  g.box(tint(step,.64),0,-.028,0,12.13,.221,4.86);
  const kerb=12.13/15;
  for(let j=0;j<15;j++) {
    const x=(j-7)*kerb, shade=.881+.148*Math.sin(j*17);
    const a=x-kerb*.492, b=x+kerb*.492;
    const block=tint(plaster,shade);
    g.quad(block,[a,-.139,-2.432],[b,-.139,-2.432],[b,.117,-2.432],[a,.117,-2.432]);
    g.quad(tint(block,1.2),[a,.117,-2.432],[b,.117,-2.432],[b,.14,-2.41],[a,.14,-2.41]);
    g.quad(block,[a,.14,-2.41],[b,.14,-2.41],[b,.14,-2.089],[a,.14,-2.089]);
    if (!near) continue;
    for (const u of [a,b])g.quad(step,[u,.08,-2.43],[u,.137,-2.41],[u,.137,-2.09],[u,.08,-2.09]);
    g.quad(step,[a,.139,-2.089],[b,.139,-2.089],[b,.08,-2.089],[a,.08,-2.089]);
  }
  if (!near) {
    g.box(stone,0,.091,.175,12.129,.027,4.485);
    g.box(tactile,0,.11,-.71,12.127,.016,.41);
    return g;
  }
  // Staggered granite slabs including half-stones at the ends. The ochre
  // guidance strip has four raised ribs cast into each tile.
  for(let j=0;j<11;j++) {
    const strip=j===3, z=-2.082+.41*(j+.5);
    const stepX=strip?kerb*.5:kerb;
    const shift=!strip && j%2 ? .5 : 0;
    for (let i=0; i<(strip?30:15)+shift; i++) {
      const a=-6.061+Math.max(0,(i-shift)*stepX);
      const b=Math.min(6.061,-6.07+(i+1-shift)*stepX);
      const value=.91+.078*Math.sin(13.7*j+8.11*i)+.071*Math.cos(28.23*i);
      const base=j===0 || j===9?tint(slate,1.377):strip?tactile:stone;
      g.quad(tint(base,value),[a,.105,z-.201],[b,.105,z-.201],[b,.105,z+.201],[a,.105,z+.201]);
      g.quad(tint(base,.69),[a,.082,z-.201],[b,.082,z-.201],[b,.105,z-.201],[a,.105,z-.201]);
      if(strip)for(let k=0;k<4;k++){
        const v=z+(k-1.5)*.093;
        g.box(tint(base,value*1.14),(a+b)/2,.111,v,b-a-.054,.014,.037);
      }
    }
  }
  // Cast-iron inspection cover, lifting eyes, non-slip tread and a
  // recessed storm grate. No additional drivable collision edges.
  const x=3.29, z=.459;
  g.disc(soot,[x,.106,z],.384,.009,"y",28);
  g.disc(slate,[x,.111,z],.345,.008,"y",28);
  g.disc(soot,[x,.114,z],.295,.005,"y",28);
  for(let i=-4;i<=4;i++) {
    const w=Math.sqrt(.277**2-(i*.061)**2);
    g.box(slate,x,.118,z+i*.061,2*w,.008,.022);
  }
  for(const side of [-1,1])g.box(soot,x+.317*side,.117,z,.032,.005,.09);
  g.box(soot,-3.172,.107,-1.88,.798,.011,.387);
  for(let j=-7;j<=7;j++)g.box(slate,-3.172+.051*j,.119,-1.88,.026,.016,.365);
  for(const s of [-1,1])g.box(zinc,-3.172,.123,-1.88+.185*s,.8,.019,.023);
  g.groupUV(0,-1); // Mark paving for shared street shadows.
  return g;
}
