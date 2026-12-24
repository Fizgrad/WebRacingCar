import { Finish, type Tint } from "../sceneryMesh";
import { balcony, cooling, shop } from "./facades";
import { cream, jade, pane, plaster, slate, step, tile, tint, zinc } from "./palette";
import { Building } from "./signs";
import type { TownBlock } from "./town";

export type Quarter = "lane" | "avenue" | "river";
const ceramic: Tint = [.875,.853,.785,Finish.enamel];
const ochre: Tint = [.698,.526,.355];
const porcelain: Tint = [.88,.891,.853];
const oldWalls: Tint[] = [tile, [.73,.7,.636], ceramic, [.67,.696,.698], [.755,.698,.58], tint(tile,.87)];
const newWalls: Tint[] = [ceramic, [.834,.756,.636], porcelain, [.83,.813,.738], [.751,.778,.756]];
const deep: Tint = [.184,.284,.295];
const cap: Tint = [.588,.289,.20];

export function quarterOf(block?: TownBlock): Quarter {
  if (!block) return "lane";
  if (block.riverside || (block.center.x < -1650 && block.half >= 5)) return "river";
  return block.half >= 6 ? "avenue" : "lane";
}

export function parcelsIn(span: number) {
  return Math.min(4, Math.max(1, Math.floor((span+1)/13.6)));
}

export function homeId(index: number, rank: number, flipped: boolean, offset: number) {
  return (rank * 5 + index * 3 + (flipped ? 7 : 0) + offset) % 16;
}

/** A 12 m shopfront is one unit of a stepped residential row. A glass
 * commercial floor follows the shops on the river and in the new district. */
function levels(quarter: Quarter, id: number) {
  const storeys = { lane: [5,6,4,6,7,5], avenue: [7,8,6,9,6,7], river: [5,8,6,10,7,4] }[quarter];
  const floors = storeys[id % storeys.length];
  const lobby = quarter === "river" ? 8.32 : 4.74;
  return { floors, lobby, height: lobby + 3.04 * floors };
}

export function homeHeight(quarter: Quarter, id: number) {
  return levels(quarter, id).height;
}

function gableColumns(quarter: Quarter, id: number) {
  return (quarter === "lane" ? 2 : 3) + Number(id%3 === 1);
}

/** Ten triangles inside the detailed footprint keep a street legible
 * beyond shop-sign distance. Shared floors and colours survive the fade. */
export function houseOutline(g: Building, quarter: Quarter, id: number) {
  const old = quarter === "lane";
  const { floors, height } = levels(quarter,id);
  const wall = old ? oldWalls[id%oldWalls.length] : newWalls[id%newWalls.length];
  const count = floors + (quarter === "river" ? 3 : 2);
  for (const s of [-1,1]) {
    const z = 4.5+s*4.24, x = s*5.82;
    g.bays(wall,[-5.82,-1.9,z],[5.82,-1.9,z],height+1.9,3+id%2,count,s < 0 && !old);
    g.bays(tint(wall,.965),[x,-1.9,.26],[x,-1.9,8.74],height+1.9,gableColumns(quarter,id),count,id%4 === 3);
  }
  g.quad(step,[-5.82,height,.26],[5.82,height,.26],[5.82,height,8.74],[-5.82,height,8.74]);
}

function shops(g: Building, id: number, near: boolean, quarter: Quarter) {
  const river = quarter === "river";
  for (const side of [-1,1]) {
    const sign = id*2 + (side < 0 ? 1 : 0);
    const x = side * 3;
    if (near) shop(g, x, 5.839, sign, true, river ? 0 : [0,2,3,0,4,3,2][sign%7]);
    else {
      g.panel("window", sign%3 === 1 ? tint(zinc,.63) : pane, x,1.65,-.18,5.47,2.93);
      g.sign(sign,x,3.84,-.48,5.74,1.09,sign%3 === 0);
    }
    // The same shop turns the corner onto the side street. Wrap the
    // glass at podium level, keeping the end of the wall for utilities.
    const end = side*6.054;
    const depth = river ? 8.42 : 5.62 + sign%3;
    if (quarter !== "lane" || sign%3 !== 0) {
      g.bays(deep,[end,.026,.22],[end,.026,depth],3.16,3,1,true);
      g.sign(sign,end,3.84,(depth+.22)/2,depth-.22,1.09,sign%3 === 0,-side*Math.PI/2);
      if (near) {
        g.box(zinc,side*6.08,3.18,(depth+.22)/2,.33,.13,depth-.12);
        g.box(cream,side*6.034,1.67,depth,.211,3.33,.29);
      }
    }
    if (river) {
      g.bays(ochre,[end,4.71,.1],[end,4.71,8.97],3.17,3,1,true);
      if (near) for (const z of [.19,3.07,6.,8.86]) g.box(ochre,end,6.29,z,.37,3.31,.18);
    }
  }
  g.box(step,0,4.54,4.5,12.16,.24,9.68);
  if (river) {
    g.panel("factory", tint(pane,1.46),0,6.32,-.16,11.78,3.21);
    for (const i of [-2,-1,0,1,2]) g.box(ochre,i*2.93,6.32,-.29,.18,3.31,.55);
    g.box(ochre,0,8.04,4.12,12.19,.42,10.13);
    g.box(porcelain,0,8.28,4.1,12.26,.156,10.28);
    if (near) {
      g.box(cream,0,4.53,-.88,12,.16,1.75);
      g.box(deep,0,4.54,-1.73,12,.16,.13);
    }
  }
}

export function shopHouse(quarter: Quarter, id: number, near: boolean) {
  const g = new Building();
  const { height: h, lobby, floors } = levels(quarter, id);
  const old = quarter === "lane", river = quarter === "river";
  const wall = old ? oldWalls[id%oldWalls.length] : newWalls[id%newWalls.length];
  const trim = old ? (id%2 ? tile : plaster) : id%3 ? ochre : tint(wall,.75);
  const bay = old && id%2 ? 1.16 : .72;
  g.box(wall,0,(h-2.45)/2,4.55,12,h+2.45,8.95);
  g.box(tint(step,.83),0,.65,4.52,12.04,5.11,9.11);
  shops(g,id,near,quarter);
  // Regular stair openings on the gables. Enclosed bays and deeper
  // balconies face the street, with the utility risers between them.
  g.bays(wall,[-5.94,lobby,9.061],[5.94,lobby,9.061],h-lobby,4,floors);
  for (const side of [-1,1]) {
    const x = 6.026*side, u = 3.93*side;
    g.bays(tint(wall,.965),[x,lobby,.19],[x,lobby,8.95],h-lobby,gableColumns(quarter,id),floors,id%4 === 3);
    if (id%3 !== 1) {
      const z = id%3 === 2 ? (old ? 4.57 : 6.02) : .36;
      g.box(trim,x,(h+lobby)*.5,z,.27,h-lobby,.46);
    }
    g.box(trim,side*5.83,lobby+(h-lobby)/2,-.18,.34,h-lobby,.68);
    const enclosed = (!old && id%4 !== 1) || (side < 0) === (id%2 === 0);
    const depth = enclosed ? bay : .26;
    g.box(wall,u,(h+lobby)/2,.12-depth/2,3.45,h-lobby,depth);
    g.bays(wall,[u-1.715,lobby,.09-depth],[u+1.715,lobby,.09-depth],h-lobby,1,floors,enclosed);
    if (near) {
      for (let j = 0; j <= floors; j++) {
        const y = lobby + j*3.04;
        g.box(enclosed ? porcelain : trim,u,y,-depth*.54,3.62,.148,depth+.41);
        if (old && !enclosed && j < 4 && (j+id)%3 !== 0) {
          const sheet = j%2 ? jade : tint(cap,1.12);
          g.quad(sheet,[u-1.51,y+2.83,-.23],[u+1.51,y+2.83,-.23],
            [u+1.51,y+2.61,-1.06],[u-1.51,y+2.61,-1.06]);
          g.box(sheet,u,y+2.56,-1.065,3.06,.147,.064);
        }
      }
      g.box(old ? zinc : trim,side*1.915,(h+lobby)*.5,-.137,.096,h-lobby,.108);
    }
  }
  const paired = !old && (id%4 === 0 || id%4 === 2);
  const core = paired && id%4 === 0 ? trim : tint(wall,.942);
  g.bays(core,[-1.83,lobby,.028],[1.83,lobby,.028],h-lobby,paired ? 2 : 1,floors,!old && !paired);
  if (near) {
    if (old || id%3 === 2) balcony(g,0,lobby+1.52,true,id);
    if (old || id%2) cooling(g,id%2 ? -1.43 : 1.38,lobby+3.23);
    // The lower grilles and air conditioners vary from flat to flat.
    for (let i=0; i < Math.min(floors,5); i++) {
      const y = lobby + (i+.5)*3.04;
      if (old && i < 3) g.panel("barred",pane,0,y,-.038,2.31,1.9);
      if ((i+id)%3 === 0) {
        const u = (i%2 ? 1 : -1)*1.68;
        g.box(tint(porcelain,.89),u,y-1.08,-.274,.83,.535,.44);
        g.panel("factory",slate,u-.086,y-1.08,-.506,.476,.365);
      }
    }
  }
  const terracotta = !river && id%3 === 2;
  g.box(terracotta ? cap : trim,0,h+.18,4.18,12.28,.47,10.02);
  g.box(porcelain,0,h+.48,4.15,12.35,.155,10.14);
  const stair = id%2 ? -2.22 : 2.22;
  const width = 3.85 + (id%3)*.86, z = 3.38 + (id%4)*.81;
  g.box(wall,stair,h+1.53,z,width,2.21,3.65);
  g.box(terracotta ? cap : trim,stair,h+2.72,z,width+.35,.23,3.97);
  if (old && id%3 === 0) {
    g.disc(zinc,[-stair,h+1.5,5.92],.89,2,"y",8);
  } else if (id%4 === 1) {
    g.box(trim,-stair,h+1.06,5,2.66,1.1,2.05);
    g.box(cream,-stair,h+1.65,5,2.89,.15,2.22);
  }
  return g;
}

export function terraceHeight(id: number, tall: boolean) {
  return ((tall ? 15 : 8) + [2,4,0,6,1][id])*3.03;
}

/** Second row on the next terrace, set back behind the street shops. */
export function terrace(id: number, tall: boolean, near: boolean) {
  const g = new Building();
  const wall = newWalls[id], h = terraceHeight(id,tall), floors = Math.round(h/3.03);
  g.box(step,0,-.58,0,16.12,5.91,10.1);
  g.box(wall,0,h*.5,0,16,h,10);
  for (const side of [-1,1]) {
    const z = side*5.053, x = side*8.061;
    g.bays(wall,[-7.8,0,z],[7.8,0,z],h,5,floors,true);
    g.bays(tint(wall,.94),[x,0,-4.74],[x,0,4.74],h,3,floors);
    g.box(id%2 ? ochre : tile,side*6.95,h/2,0,.48,h,10.82);
    g.box(wall,0,h/2,z,.74,h,.49);
    if (near) for (let j=1; j<floors; j++) g.box(tile,0,j*3.03,z,15.86,.158,.67);
  }
  g.box(cream,0,h,0,16.35,.46,10.45);
  g.box(wall,0,h+1.52,0,6.75,3.16,5.42);
  g.box(id%2 ? cap : step,0,h+3.21,0,7.1,.25,5.9);
  return g;
}
