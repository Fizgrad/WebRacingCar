import type { Tint } from "../sceneryMesh";
import { tint, zinc } from "./palette";
import type { Building, WindowStyle } from "./signs";

/** Projecting ceramic sills on the gable walls. The proportions follow
 * windowsGLSL. Local X follows the wall and -Z points into the street. */
export function sills(g: Building, width: number, columns: number, floors: number,
  wall: Tint, type: WindowStyle = false, projected = -1) {
  const bay = width/columns;
  const dye = wall[0]*9.1+wall[2]*6.61;
  const style = dye-Math.floor(dye);
  const w = (type==="curtain" ? .443 : type ? .442 : .245+style*.108)*bay+.085;
  const h = type==="curtain" ? .409 : type ? .363 : .253+(1-style)*.08;
  const ledge = tint(wall,.89), recess = tint(wall,.56);
  for (let row=0;row<floors;row++) {
    const y = (row+.536-h)*3.04-.037;
    for (let i=0;i<columns;i++) {
      if (i===projected) continue;
      const x=(i+.5)*bay-width/2, a=x-w,b=x+w;
      // Tiled outer lip, drip edge and shaded underside share one mesh.
      g.quad(ledge,[a,y,0],[b,y,0],[b,y-.019,-.208],[a,y-.019,-.208]);
      g.quad(ledge,[a,y-.019,-.208],[b,y-.019,-.208],[b,y-.112,-.208],[a,y-.112,-.208]);
      g.quad(recess,[a,y-.112,-.208],[b,y-.112,-.208],[b,y-.112,0],[a,y-.112,0]);
      for (const u of [a,b]) {
        g.quad(ledge,[u,y,0],[u,y-.019,-.208],[u,y-.112,-.208],[u,y-.112,0]);
      }
    }
  }
}

export function downpipe(g: Building, x: number, height: number) {
  const tube = tint(zinc,1.19);
  g.pipe(tube,[[x,.08,.046],[x,.21,-.107],[x,height-.18,-.107],[x,height-.047,.05]],.068,7);
  for (let y=.42;y<height;y+=3.04) {
    g.box(zinc,x,y,-.099,.163,.083,.178);
  }
}
