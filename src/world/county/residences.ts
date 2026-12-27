import { Finish, type Tint } from "../sceneryMesh";
import { balcony, cooling, shop } from "./facades";
import { cream, jade, pane, plaster, slate, step, tile, tint, zinc } from "./palette";
import { atrium, bayWindows, gallery, laneShops, marquee, walkup, type Front, type House } from "./rowhouses";
import { Building } from "./signs";
import { condenser, hood, oriel } from "./casements";
import { downpipe, sills } from "./sills";
import { houseDetails } from "./shopDetails";
import { returnShade } from "./shopFittings";
import type { TownBlock } from "./town";

export type Quarter = "lane" | "avenue" | "river" | "baima";
const ceramic: Tint = [.875,.853,.785,Finish.enamel];
const ochre: Tint = [.698,.526,.355];
const porcelain: Tint = [.88,.891,.853];
const oldWalls: Tint[] = [tile, [.73,.7,.636], ceramic, [.67,.696,.698], [.755,.698,.58], tint(tile,.87)];
const newWalls: Tint[] = [ceramic, [.834,.756,.636], porcelain, [.83,.813,.738], [.751,.778,.756]];
const galleryWalls: Tint[] = [tile,[.762,.745,.692],[.718,.775,.7],cream];
const walkupWalls: Tint[] = [[.807,.805,.786],[.788,.763,.657],[.717,.766,.792],ceramic];
const shopStone: Tint[] = [[.598,.355,.281],[.552,.436,.378],[.655,.464,.393]];
const deep: Tint = [.184,.284,.295];
const cap: Tint = [.588,.289,.20];

export function quarterOf(block?: TownBlock): Quarter {
  if (block?.lowRise) return "baima";
  if (!block || block.center.x > 6900) return "lane";
  if (block.riverside || (block.center.x < -1650 && block.half >= 5)) return "river";
  return block.half >= 6 ? "avenue" : "lane";
}

export function parcelsIn(span: number) {
  return Math.min(4, Math.max(1, Math.floor((span+1)/13.6)));
}

// Each district reuses sixteen resident meshes. Resolve the location and
// seed identically for the street and its distant counterpart.
export function homeId(index: number, rank: number, flipped: boolean, offset: number, block?: TownBlock) {
  const name = block?.road.name;
  const street = name ? name.charCodeAt(0) + 3*name.charCodeAt(name.length-1) : 0;
  const id = (rank * 5 + index * 3 + (flipped ? 7 : 0) + offset + street) % 16;
  if (!block || block.lowRise) return id;
  // Baotaping and the old downtown have concrete walk-ups on contour rows.
  // West of Qingshui, keep the taller estate towers behind lower retail rows.
  if (block.center.x > 6900) return [0,1,2,3,4,5,7,9,10,13,15,2,0,1,5,7][id];
  if (block.center.x < -1650) return [0,1,2,3,5,9,12,13,15,2,6,3,5,9,13,15][id];
  if (quarterOf(block) === "river") return id < 3 ? id+3 : id;
  return id;
}

const fronts: Record<Quarter, Front[]> = {
  lane: ["walkup","walkup","gallery","tile","walkup","gallery","tile","tile",
    "bay","walkup","tile","atrium","tile","gallery","bay","walkup"],
  avenue: ["walkup","gallery","tile","walkup","bay","tile","atrium","tile",
    "atrium","bay","tile","walkup","bay","tile","tile","gallery"],
  river: ["walkup","walkup","gallery","tile","bay","tile","atrium","bay",
    "atrium","bay","tile","atrium","bay","tile","atrium","tile"],
  // Along Baima's bank, narrow shops share the ground floor with the
  // stair door. Use the pitched versions of the walk-up and open gallery.
  baima: ["gallery","walkup","walkup","gallery","walkup","gallery","gallery","walkup",
    "walkup","gallery","walkup","walkup","gallery","walkup","walkup","gallery"],
};
const storeys: Record<Quarter, number[]> = {
  lane: [5,6,4,6,5,6,7,4,6,5,5,7,6,4,5,7],
  avenue: [6,4,7,5,8,6,8,7,10,6,8,5,9,7,6,4],
  river: [5,6,4,5,9,7,9,10,12,6,10,11,8,6,13,7],
  baima: [1,2,1,2,3,1,2,1,2,2,1,3,1,2,2,1],
};

function design(quarter: Quarter, id: number): House {
  const front = fronts[quarter][id], floors = storeys[quarter][id];
  const old = quarter === "lane", glazed = front === "atrium";
  const lobby = glazed || (quarter === "river" && id >= 3) ? 8.32 : 4.74;
  const height = lobby + 3.04 * floors;
  const columns = glazed ? 6 : front === "walkup" || front === "bay" ? 5 : 3+id%2;
  let wall = old ? oldWalls[id%oldWalls.length] : newWalls[id%newWalls.length];
  let trim = old ? (id%2 ? tile : plaster) : id%3 ? ochre : tint(wall,.75);
  if (front === "walkup") {
    wall = walkupWalls[id%4];
    trim = id%2 ? tint(wall,.84) : [.471,.553,.606];
  } else if (front === "gallery") {
    wall = galleryWalls[id%4];
  } else if (glazed) {
    wall = shopStone[id%3];
    trim = tint(wall,.73);
  }
  return { id, front, floors, height, lobby, wall, trim, columns };
}

// No new profile allocations during streaming.
const homes = {
  lane: fronts.lane.map((_,id) => design("lane",id)),
  avenue: fronts.avenue.map((_,id) => design("avenue",id)),
  river: fronts.river.map((_,id) => design("river",id)),
  baima: fronts.baima.map((_,id) => design("baima",id)),
};

export function shopElevation(quarter: Quarter,id: number): House {
  return homes[quarter][id];
}

export function homeHeight(quarter: Quarter, id: number) {
  // Include the 1.29 m ridge and its metal capping in the small shops'
  // collision hull and silhouette. The residential windows end at the eaves.
  return homes[quarter][id].height + (quarter === "baima" ? 1.395 : 0);
}

function gableColumns(quarter: Quarter, id: number) {
  return (quarter === "lane" || quarter === "baima" ? 2 : 3) + Number(id%3 === 1);
}

function gableStyle(front: Front, id: number) {
  return front === "atrium" ? "curtain" : front === "walkup" || front === "gallery" ? "grille" : id%4 === 3;
}

/** A shell inset inside the detailed footprint keeps a street legible
 * beyond shop-sign distance. Shared floors and colours survive the fade. */
export function houseOutline(g: Building, quarter: Quarter, id: number) {
  const { front, wall, floors, height, lobby, columns } = homes[quarter][id];
  const baseFloor = -(lobby+1.9)/3.04;
  const wide = front === "atrium" ? "curtain" : front === "walkup" || front === "gallery" ? "grille"
    : front === "bay" || (front === "tile" && quarter !== "lane");
  for (const s of [-1,1]) {
    const z = 4.5+s*4.24, x = s*5.82;
    g.bays(wall,[-5.82,-1.9,z],[5.82,-1.9,z],height+1.9,s < 0 ? columns : 4,floors,s < 0 && wide,baseFloor);
    g.bays(tint(wall,.965),[x,-1.9,.26],[x,-1.9,8.74],height+1.9,gableColumns(quarter,id),floors,gableStyle(front,id),baseFloor);
  }
  if (quarter === "baima") {
    const ridge = homeHeight(quarter,id);
    const roof: Tint = id%2 ? [.249,.403,.539] : [.297,.338,.35];
    for (const z of [.26,8.74]) {
      g.quad(roof,[-5.82,height,z],[5.82,height,z],[5.82,ridge,4.18],[-5.82,ridge,4.18],z<4.18 ? 1 : .91);
    }
    for (const x of [-5.82,5.82]) g.triangle(wall,[x,height,.26],[x,height,8.74],[x,ridge,4.18]);
  } else {
    g.quad(front === "walkup" || front === "gallery" ? slate : step,[-5.82,height,.26],[5.82,height,.26],[5.82,height,8.74],[-5.82,height,8.74]);
  }
}

function shops(g: Building, id: number, near: boolean, quarter: Quarter, detailed: boolean) {
  const river = quarter === "river";
  for (const side of [-1,1]) {
    const sign = (id*2 + (side < 0 ? 1 : 0) + (river ? 13 : quarter === "lane" ? 0 : 7))%32;
    const x = side * 3;
    if (near) shop(g, x, 5.839, sign, true, river ? 0 : [0,2,3,0,4,3,2][sign%7],detailed);
    else {
      g.panel(sign%3 === 1 ? "shutter" : "window", sign%3 === 1 ? tint(zinc,.63) : pane, x,1.65,-.18,5.47,2.93);
      g.sign(sign,x,3.84,-.48,5.74,1.09,sign%3 === 0);
    }
    // The same shop turns the corner onto the side street. Wrap the
    // glass at podium level, keeping the end of the wall for utilities.
    const end = side*6.054;
    const depth = river ? 8.42 : 5.62 + sign%3;
    if (quarter === "lane" && sign%3 === 0) {
      g.bays(tint(step,.83),[end,.65,.52],[end,.65,6.47],2.66,2,1,"grille");
    } else {
      g.bays(deep,[end,.026,.22],[end,.026,depth],3.16,3,1,"display");
      g.sign(sign,end,3.84,(depth+.22)/2,depth-.22,1.09,sign%3 === 0,-side*Math.PI/2);
      if (near) {
        if (detailed) g.place(end,0,(depth+.22)/2,-side*Math.PI/2,()=>returnShade(g,depth-.22,sign));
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
    for (const i of [-2,-1,0,1,2]) {
      const x = i*2.93;
      if (near) g.box(ochre,x,6.32,-.29,.18,3.31,.55);
      else g.quad(ochre,[x-.09,4.66,-.58],[x+.09,4.66,-.58],[x+.09,7.98,-.58],[x-.09,7.98,-.58]);
    }
    g.box(ochre,0,8.04,4.12,12.19,.42,10.13);
    g.box(porcelain,0,8.28,4.1,12.26,.156,10.28);
    if (near) {
      g.box(cream,0,4.53,-.88,12,.16,1.75);
      g.box(deep,0,4.54,-1.73,12,.16,.13);
    }
  }
}

export function shopHouse(quarter: Quarter, id: number, near: boolean, tier = 0) {
  const g = new Building();
  const house = homes[quarter][id];
  const { height: h, lobby, floors, wall, trim, front } = house;
  const old = quarter === "lane", river = quarter === "river";
  g.box(wall,0,(h-2.45)/2,4.55,12,h+2.45,8.95);
  g.box(tint(step,.83),0,.65,4.52,12.04,5.11,9.11);
  if (front === "atrium") marquee(g,house,near);
  else if (front === "walkup" || front === "gallery") laneShops(g,house,near);
  else shops(g,id,near,quarter,tier===2);
  g.bays(wall,[-5.94,lobby,9.061],[5.94,lobby,9.061],h-lobby,4,floors);
  for (const side of [-1,1]) {
    const x = 6.026*side;
    const end = tint(wall,.965), columns = gableColumns(quarter,id), glass = gableStyle(front,id);
    g.bays(end,[x,lobby,.19],[x,lobby,8.95],h-lobby,columns,floors,glass);
    if (tier===2 && near) g.place(x,lobby,4.57,-side*Math.PI/2,()=>{
      const span=8.76/columns;
      const projected=front==="atrium" || front==="bay" ? -1 : side>0 ? 0 : columns-1;
      sills(g,8.76,columns,floors,end,glass,projected);
      if (projected>=0) {
        oriel(g,(projected+.5)*span-4.38,span*.901,floors,end);
        const u=side*(4.38-span*.5);
        for (let i=0;i<floors;i++) {
          const choice=(i*9+id+side+2)%7;
          if (choice<3) condenser(g,u,i*3.04+.411,-.126);
          if (choice===4 || choice===1) hood(g,u,i*3.04+2.816,0,span*.79,id%2 ? jade : cap);
        }
      }
      downpipe(g,side*4.37,h-lobby);
    });
    if (front === "atrium" || front === "bay") {
      const z = front === "atrium" ? 5.91 : 2.94;
      const face = side*6.212;
      if (near) g.box(trim,side*6.1,(h+lobby)/2,z,.19,h-lobby,2.35);
      else {
        const rim = side*6.162;
        g.quad(trim,[rim,lobby,z-1.16],[rim,lobby,z+1.16],[rim,h,z+1.16],[rim,h,z-1.16]);
      }
      g.bays(deep,[face,lobby,z-.82],[face,lobby,z+.82],h-lobby,1,floors,true);
    } else if (front === "gallery" || front === "walkup") {
      for (let j=1; j<=floors; j++) {
        const y = lobby+3.04*j;
        const face = side*6.069;
        g.quad(trim,[face,y-.23,.08],[face,y-.23,9],[face,y,9],[face,y,.08]);
        if (near && tier!==2 && j <= 4 && (j+id+side)%3 !== 0) {
          const z = 4.68 + (j%2)*.83;
          g.box(porcelain,side*6.12,y-2.31,z,.24,.546,.95);
          const u = side*6.244;
          g.quad(slate,[u,y-2.52,z-.282],[u,y-2.52,z+.15],[u,y-2.11,z+.15],[u,y-2.11,z-.282]);
        }
      }
    } else if (id%3 !== 1) {
      const z = id%3 === 2 ? (old ? 4.57 : 6.02) : .36;
      g.box(trim,x,(h+lobby)*.5,z,.27,h-lobby,.46);
    }
  }
  if (front === "atrium") atrium(g,house,near);
  else if (front === "bay") bayWindows(g,house,near);
  else if (front === "tile") tiled(g,house,near,old,river);
  else if (front === "walkup") walkup(g,house,near);
  else gallery(g,house,near);
  if (near && tier > 0) houseDetails(g, house, quarter, tier);
  return g;
}

// Tiled stair openings and deeper enclosed bays, with the utility risers between them.
function tiled(g: Building, house: House, near: boolean, old: boolean, river: boolean) {
  const { id, height: h, lobby, floors, wall, trim } = house;
  const bay = old && id%2 ? 1.16 : .72;
  for (const side of [-1,1]) {
    const u = 3.93*side;
    g.box(trim,side*5.83,lobby+(h-lobby)/2,-.18,.34,h-lobby,.68);
    const enclosed = (!old && id%4 !== 1) || (side < 0) === (id%2 === 0);
    const depth = enclosed ? bay : .26;
    g.box(wall,u,(h+lobby)/2,.12-depth/2,3.45,h-lobby,depth);
    g.bays(wall,[u-1.715,lobby,.09-depth],[u+1.715,lobby,.09-depth],h-lobby,1,floors,old && enclosed ? "grille" : enclosed);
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
  const terracotta = river && id%3 === 2;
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
}
