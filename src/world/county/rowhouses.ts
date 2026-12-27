import { Finish, type Tint } from "../sceneryMesh";
import { amber, cream, jade, pane, red, slate, tile, tint, zinc } from "./palette";
import type { Building } from "./signs";

const stone: Tint = [.298,.236,.215];
const iron: Tint = [.297,.338,.35,Finish.metal];
const clay: Tint = [.65,.305,.195];
const glass: Tint = [.253,.416,.468,Finish.cloth];
const blue: Tint = [.249,.403,.539];

export type Front = "tile" | "walkup" | "gallery" | "bay" | "atrium";

export interface House {
  id: number;
  front: Front;
  wall: Tint;
  trim: Tint;
  floors: number;
  lobby: number;
  height: number;
  columns: number;
}

function fascia(g: Building, color: Tint, x: number, y: number, z: number, w: number, h: number) {
  const a = x-w/2, b = x+w/2;
  g.quad(color,[a,y,z],[b,y,z],[b,y+h,z],[a,y+h,z]);
}

/** Kuizhou's dark stone commercial podiums have tall reflective windows
 * and deep projecting pilasters. The street lights pick out the cornice. */
export function marquee(g: Building, house: House, near: boolean) {
  const { id, lobby } = house;
  const sign = [27,29,9,6,15,12,28,19][id%8];
  const height = lobby-.36;
  g.bays(stone,[-5.92,.13,-.12],[5.92,.13,-.12],height,6,2,"curtain");
  for (const side of [-1,1]) {
    const x = side*6.04;
    g.bays(stone,[x,.13,.13],[x,.13,8.97],height,5,2,"curtain");
    g.sign(sign,side*6.11,3.94,4.52,6.94,.92,true,-side*Math.PI/2);
    g.box(stone,side*5.85,height/2,-.29,.43,height,.78);
    if (near) {
      for (const z of [1.83,5.32,8.82]) g.box(stone,side*6.09,height/2,z,.29,height,.234);
      g.box(zinc,side*1.94,1.65,-.66,.11,3.3,.12);
      g.box(amber,side*.226,1.42,-.59,.064,.64,.07);
    }
  }
  for (const x of [-3.94,-1.96,1.96,3.94]) {
    if (near) g.box(stone,x,height/2,-.28,.295,height,.59);
    else fascia(g,stone,x,0,-.575,.295,height);
  }
  g.box(stone,0,3.9,-.38,11.82,1.19,.59);
  g.sign(sign,0,3.91,-.72,7.32,1.02,true);
  g.panel("window",pane,0,1.55,-.52,3.64,3.08);
  g.box(zinc,0,3.17,-.86,7.13,.16,1.8);
  fascia(g,amber,0,3.13,-1.77,7.12,.073);
  g.box(stone,0,lobby-.34,4.04,12.21,.6,10.48);
  fascia(g,amber,0,lobby-.31,-1.23,12.2,.105);
}

function awning(g: Building, x: number, y: number, z: number, width: number, dye: Tint) {
  const a = x-width/2, b = x+width/2;
  g.quad(dye,[a,y,.04],[b,y,.04],[b,y-.29,z],[a,y-.29,z]);
  fascia(g,dye,x,y-.44,z,width,.15);
}

/** Narrow roll-up shops flank a stairwell in older blocks. Painted boards
 * and blue fabric canopies survive at the same height in the middle LOD. */
export function laneShops(g: Building, house: House, near: boolean) {
  const { id, trim } = house;
  const door = id%2 ? -1.07 : .81;
  g.panel("barred",slate,door,1.47,-.11,1.94,2.84);
  if (near) {
    g.box(trim,door,3,-.27,2.11,.18,.72);
    fascia(g,blue,door+.53,2.11,-.19,.42,.23);
    fascia(g,tile,door+.53,2.19,-.203,.31,.045);
  }
  for (const side of [-1,1]) {
    const sign = (id*7 + (side < 0 ? 8 : 19))%32;
    const w = 4.84-side*door, x = (door+side*6.92)/2;
    const closed = sign%4 === 1;
    g.panel(closed ? "shutter" : "window",closed ? zinc : pane,x,1.61,-.17,w,2.96);
    g.sign(sign,x,3.65,-.37,w,.94,sign%3 === 0);
    const color = [blue,jade,blue,slate,red][sign%5];
    if (!closed) awning(g,x,3.09,-1.54,w,color);
    const end = side*6.061;
    // Service lanes often face the end of a shop. Continue the fascia
    // and the shutter or barred window around the return.
    if (closed || sign%3 === 0) {
      g.sign(sign,end,3.65,2.86,5.06,.94,false,-side*Math.PI/2);
      g.bays(iron,[end,.14,.35],[end,.14,5.41],2.97,2,1,"display");
    } else {
      g.bays(trim,[end,1.07,.69],[end,1.07,4.24],1.97,1,1,"grille");
    }
    if (near) {
      g.box(iron,x,3.62,-.13,w+.09,1.12,.39);
      g.box(trim,x,.083,-.29,w+.13,.166,.88);
      g.box(zinc,x+side*(w*.5+.05),1.63,-.11,.116,3.21,.33);
      g.box(zinc,end,1.98,6.1,.17,3.96,.14);
      if (!closed) {
        fascia(g,color,x,.13,-.19,w,.58);
        for (const s of [-1,1]) {
          g.box(zinc,x+s*.81,1.53,-.21,.072,2.76,.082);
          fascia(g,cream,x+s*.11,1.23,-.234,.055,.52);
        }
        if (sign%3 === 0) g.panel("shutter",zinc,x,2.68,-.307,w,.68);
        else fascia(g,cream,x,2.38,-.254,w,.058);
      }
    }
  }
  g.box(trim,0,4.49,4.22,12.23,.36,10.14);
}

/** Paired enclosed balconies, cages over the windows, white drainpipes
 * and wall-mounted air conditioners like those in Baotaping and Xinzhu. */
export function walkup(g: Building, house: House, near: boolean) {
  const { id, lobby, floors, height: h, wall, trim } = house;
  const depth = h-lobby, z = id%2 ? -1.26 : -.94;
  g.bays(tint(wall,.83),[-1.35,lobby,.018],[1.35,lobby,.018],depth,1,floors);
  for (const side of [-1,1]) {
    const x = side*3.63;
    g.bays(wall,[x-2.29,lobby,z],[x+2.29,lobby,z],depth,2,floors,"grille");
    for (const s of [-1,1]) {
      const edge = x+s*2.29;
      g.quad(trim,[edge,lobby,z],[edge,lobby,.086],[edge,h,.086],[edge,h,z]);
    }
    g.quad(trim,[x-2.29,lobby,z],[x+2.29,lobby,z],[x+2.29,lobby,.08],[x-2.29,lobby,.08]);
    if (near) g.box(tile,side*1.12,(lobby+h)/2,-.098,.116,depth,.147);
    if (!near) continue;
    for (let i=0; i<floors; i++) {
      const y = lobby+i*3.04;
      fascia(g,trim,x,y,z-.04,4.62,.229);
      if ((i+id+side)%3 === 0) {
        g.box(tile,side*.66,y+.74,-.258,.83,.57,.49);
        g.panel("factory",slate,side*.76,y+.74,-.52,.46,.39);
      }
      if (i < 4 && (id+side*2+i)%3 !== 0) awning(g,x,y+2.93,z-.38,4.64,i%2 ? blue : zinc);
    }
  }
  if (id%3 === 0) {
    g.box(trim,0,h+.16,4.02,12.3,.39,10.58);
    g.box(wall,0,h+1.31,4.19,3.45,2.12,4.28);
    g.box(iron,0,h+2.4,4.19,4.3,.12,5.45);
  } else pitched(g,house);
}

function pitched(g: Building, house: House) {
  const { height: h, wall, id } = house;
  const roof = id%2 ? blue : iron, ridge = h+1.29;
  const z = 4.18, a = -1.38, b = 9.31, w = 6.2;
  g.quad(roof,[-w,h,a],[w,h,a],[w,ridge,z],[-w,ridge,z]);
  g.quad(tint(roof,.91),[-w,h,b],[w,h,b],[w,ridge,z],[-w,ridge,z]);
  for (const x of [-6,6]) g.triangle(wall,[x,h,.075],[x,h,9.025],[x,ridge,z]);
  g.box(roof,0,ridge,z,12.46,.21,.26);
  g.box(wall,0,h-.12,a+.72,12.34,.24,1.44);
}

/** Long access galleries with drying racks and occasional laundry. */
export function gallery(g: Building, house: House, near: boolean) {
  const { id, lobby, floors, height: h, wall, columns, trim } = house;
  const z = -1.29, depth = h-lobby;
  g.bays(wall,[-5.95,lobby,.035],[5.95,lobby,.035],depth,columns,floors,"grille");
  for (let j=0; j<floors; j++) {
    const y = lobby + j*3.04;
    g.quad(tile,[-6,y,.08],[6,y,.08],[6,y,z],[-6,y,z]);
    fascia(g,trim,0,y-.08,z,12,.81);
    fascia(g,iron,0,y+.91,z,12,.105);
    if (!near) continue;
    for (const x of [-6,6]) g.quad(trim,[x,y,z],[x,y,.08],[x,y+.91,.08],[x,y+.91,z]);
    if (j<4 && (j+id)%3 !== 0) {
      const x = (j+id)%2 ? -3 : 3;
      g.box(zinc,x,y+2.47,z-.07,3.56,.054,.047);
      for (const i of [-1,0,1]) {
        const u = x+i*.99, v = y+1.41+.24*i;
        const [r,gc,b]=[tile,red,jade][(i+id+j+1)%3];
        g.quad([r,gc,b],[u-.4,v,z-.22],[u+.43,v,z-.19],
          [u+.39,y+2.49,z-.069],[u-.39,y+2.49,z-.073]);
      }
    }
  }
  for (let i=0; i<=columns; i++) {
    const x = (i/columns-.5)*11.88;
    if (near) g.box(trim,x,(h+lobby)/2,z,.146,depth,.146);
    else fascia(g,trim,x,lobby,z-.067,.146,depth);
  }
  pitched(g,house);
}

/** Paired projecting windows with splayed corners. One strip per facet
 * carries all storeys, including the warm apartment lights at dusk. */
export function bayWindows(g: Building, house: House, near: boolean) {
  const { id, height: h, lobby, floors, wall, trim } = house;
  const depth = h-lobby, z = id%2 ? -1.28 : -.94;
  g.bays(trim,[-1.39,lobby,.012],[1.39,lobby,.012],depth,1,floors);
  for (const x of [-3.67,3.67]) {
    const a = x-1.39, b = x+1.39;
    g.bays(wall,[a,lobby,z],[b,lobby,z],depth,1,floors,true);
    for (const side of [-1,1]) {
      const u = x+side*2.25, v = x+side*1.39;
      g.bays(wall,[u,lobby,.08],[v,lobby,z],depth,1,floors,true);
      g.quad(trim,[u,lobby,.08],[x,lobby,.08],[x,lobby,z],[v,lobby,z]);
      if (near) g.box(trim,v,(h+lobby)/2,z,.09,depth,.09);
    }
    if (near) for (let i=0; i<floors; i++) {
      const y = lobby+3.04*i;
      fascia(g,tile,x,y,z-.04,2.86,.265);
      for (const side of [-1,1]) {
        const u = x+side*2.28, v = x+side*1.43;
        g.quad(tile,[u,y,.06],[v,y,z-.04],[v,y+.265,z-.04],[u,y+.265,.06]);
      }
    }
  }
  g.box(trim,0,h+.08,3.9,12.3,.41,10.74);
  for (const x of [-3.67,3.67]) {
    g.box(wall,x,h+.81,3.01,4.38,1.15,6.61);
    g.box(id%2 ? clay : trim,x,h+1.45,3,4.76,.18,7.01);
  }
}

/** Recessed glazed panel, off-centre stair core and stepped penthouse. */
export function atrium(g: Building, house: House, near: boolean) {
  const { height: h, lobby, floors, columns, wall, trim, id } = house;
  const side = id%2 ? 1 : -1, x = side*3.93, depth = h-lobby;
  g.bays(wall,[-5.93,lobby,-.043],[5.93,lobby,-.043],depth,columns,floors,"curtain");
  g.box(trim,x,(h+lobby)*.5,-.49,3.75,depth,1.24);
  g.bays(glass,[x-1.42,lobby,-1.14],[x+1.42,lobby,-1.14],depth,1,floors,true);
  g.box(trim,-side*5.81,(h+lobby)*.5,-.27,.34,depth,.84);
  if (near) {
    for (let j=1; j<floors; j++) fascia(g,trim,-side*1.93,lobby+j*3.04,-.09,7.93,.21);
    for (const i of [-1,0,1]) g.box(cream,side*(i*2-1.99),(h+lobby)*.5,-.21,.124,depth,.64);
    fascia(g,amber,x+side*1.62,lobby,-1.135,.08,depth);
  }
  g.box(trim,0,h,4.02,12.3,.55,10.55);
  g.box(glass,side*1.51,h+.87,3.47,8.48,1.35,7.31);
  g.box(wall,side*1.51,h+1.64,3.47,8.87,.23,7.76);
  g.box(trim,x,h+2.05,2.26,3.75,.72,4.86);
}
