import { Finish, type Tint } from "../sceneryMesh";
import { amber, cream, jade, pane, red, shadow, slate, soot, tile, tint, tube, zinc } from "./palette";
import type { House } from "./rowhouses";
import type { Building } from "./signs";
import { shopRoof } from "./roofDetail";
import { glazedEntry, shopFittings } from "./shopFittings";
import type { Quarter } from "./residences";

const painted: Tint = [.235,.352,.461,Finish.enamel];
const stem: Tint = [.205,.369,.177];
const orange: Tint = [.963,.442,.087];
const wood: Tint = [.568,.358,.208];
const rail: Tint = [.386,.368,.351,Finish.metal];
const cartons = [cream,red,jade,painted,tile,orange];

// Slim countertop chillers have a compressor grille below the shelves,
// a fluorescent header and rows of drinks behind the front jambs.
function drinks(g: Building,x: number,z: number,w: number) {
  const front=z-.289;
  g.box(slate,x,1.559,z-.035,w,1.64,.153);
  for (const s of [-1,1]) {
    const u=x+s*(w*.5-.036);
    g.box(red,u,1.559,z-.153,.075,1.64,.278);
    g.box(tile,u,1.584,front,.025,1.264,.021);
  }
  g.box(red,x,2.29,z-.141,w,.184,.295);
  g.box(tube,x,2.192,z-.191,w-.116,.025,.105);
  g.sign(21,x,2.293,front-.015,w-.09,.148,true);
  g.box(zinc,x,.837,z-.144,w,.216,.296);
  for (let i=0;i<4;i++) g.box(slate,x,.783+.038*i,front-.012,w-.181,.019,.014);
  const n=Math.floor((w-.148)/.132);
  for (let r=0;r<4;r++) {
    const y=.956+r*.311;
    g.box(tile,x,y,z-.187,w-.097,.028,.211);
    g.box(cream,x+w*.245,y,front-.015,.091,.056,.019);
    for (let j=0;j<n;j++) {
      const u=x+(j-(n-1)*.5)*.132, v=z-.212;
      const color=[jade,orange,painted,red][(r+Number(j>n/2))%4];
      g.turn(color,[u,y+.014,v],[[0,.049],[.179,.049],[.217,.026],[.243,.026]],"y",6);
      g.disc(r%2 ? cream : tile,[u,y+.14,v],.053,.066,"y",6);
      g.disc(tile,[u,y+.264,v],.03,.028,"y",6);
    }
  }
}

// Keep the products in the window reveals. Steps, vans, carts and the
// shop's door sweep all share the same narrow strip of pavement outside.
function display(g: Building, sign: number, x: number, z: number, width: number, high: boolean) {
  if (high) g.behindGlass(() => cabinet(g,sign,x,z,width,true));
  else cabinet(g,sign,x,z,width,false);
}

function cabinet(g: Building, sign: number, x: number, z: number, width: number, high: boolean) {
  const food = [2,5,7,10,12,18,20,21,22,23,26,29,30].includes(sign);
  const books = sign===11 || sign===13 || sign===17;
  const w = width-.07;
  if (high && (sign===2 || sign===20 || sign===21)) return drinks(g,x,z,w);
  g.box(slate,x,1.559,z,w,1.64,.165);
  g.panel("window",pane,x,1.55,z-.097,w-.076,1.5);
  const lamp = food ? amber : tube;
  g.box(lamp,x,2.283,z-.126,w-.123,.037,.052);
  // Inns keep their glazing free apart from the small vacancy sign.
  if (sign===6 || sign===15) {
    g.sign(54,x,1.621,z-.125,w-.118,.32,true);
    return;
  }
  if (sign===28 || sign===16) {
    for (let i=0;i<2;i++) {
      const y = .803+i*.75;
      g.box(wood,x,y,z-.16,w,.079,.23);
      if (sign===28) flowerBox(g,x,y+.044,z-.188,i);
      else for (let k=-1;k<=1;k++) {
        const u=x+k*w*.29;
        g.disc(cartons[i*3+k+1],[u,y+.309,z-.193],.117,.52,"y",8);
        for (const v of [.075,.56]) g.disc(cream,[u,y+v,z-.193],.133,.031,"y",8);
      }
    }
    return;
  }
  const rows = food ? 2 : 3;
  for (let r=0;r<rows;r++) {
    const y=.827+r*(food ? .642 : .433);
    g.box(wood,x,y,z-.152,w,.077,.23);
    const n = books ? Math.floor(w*9) : 2+(r+sign)%3;
    for (let i=0;i<n;i++) {
      const u=x+(i-(n-1)*.5)*(w-.068)/n;
      const h=(food ? .39 : .228)+.032*((sign+r+2*i)%4);
      const c = cartons[(sign+3*r+i)%cartons.length];
      const d=(w-.127)/n;
      if (high && food) {
        const radius = Math.min(.135,.436*d);
        g.turn(c,[u,y+.04,z-.143],[[0,radius*.83],[.043,radius],[h-.1,radius],[h-.07,radius*.67],[h,radius*.67]],"y",7);
        g.disc(cream,[u,y+h+.04,z-.143],radius*.72,.048,"y",7);
        g.disc(r%2 ? jade : tile,[u,y+h*.56,z-.143],radius+.006,.106,"y",7);
        continue;
      }
      g.box(c,u,y+.036+h/2,z-.153,d-.016,h,.099);
      if (high) {
        g.box(tint(c,1.22),u,y+.026+h,z-.168,d,.051,.139);
        g.box(i%2 ? tile : cream,u,y+h*.57,z-.218,d*.68,.082,.022);
      }
    }
    if (high) g.box(cream,x+w*.24,y,z-.278,.123,.067,.015);
  }
  if (high) {
    for (const s of [-1,1]) g.box(zinc,x+s*(w*.5-.039),1.56,z-.249,.059,1.63,.094);
    g.box(zinc,x,2.355,z-.225,w,.084,.18);
  }
}

// Orange crates fit on the deep step of a produce shop. Their position
// follows the shop sign, so the fruit seller stays a fruit seller on return.
function oranges(g: Building, x: number) {
  g.box(wood,x,.573,-.617,1.27,.632,.395);
  for (const j of [0,1,2]) g.box(tint(wood,.69),x,.42+.176*j,-.825,1.203,.039,.038);
  for (const side of [-1,1]) g.box(wood,x+side*.612,.612,-.812,.061,.68,.083);
  for (let j=0;j<2;j++) for (let i=0;i<7-j;i++) {
    const u=x+(i-3+.5*j)*.173, v=.943+.126*j;
    g.soft(tint(orange,.91+.09*Math.sin(i*4+j)),u,v,-.774+.084*j,.181,.174,.18,1,6,3);
    if (i%3===j) g.triangle(stem,[u,v+.061,-.804],[u+.047,v+.107,-.79],[u+.112,v+.086,-.826]);
  }
}

// Two short cantilever arms curve over an older enamel fascia. The
// running light sits inside the hood, pointing down towards the lettering.
function fasciaLights(g: Building, x: number, w: number, lane: boolean) {
  const y = lane ? 4.18 : 4.46;
  for (const side of [-1,1]) {
    const u=x+side*w*.249;
    g.box(rail,u,y,-.18,.105,.18,.43);
    g.pipe(soot,[[u,y,-.319],[u,y+.157,-.68],[u,y+.145,-.958],[u,y+.051,-1.067]],.027,6);
    g.box(rail,u,y+.046,-1.059,.418,.107,.233);
    g.box(amber,u,y-.012,-1.047,.363,.032,.177);
  }
}

function storefront(g: Building, house: House, quarter: Quarter, high: boolean) {
  const { id,front } = house;
  const lane = front==="walkup" || front==="gallery";
  for (const side of [-1,1]) {
    if (front==="atrium") {
      const sign = [27,29,9,6,15,12,28,19][id%8];
      if (high && side===1) glazedEntry(g,0,.12,-.611,2.29,sign);
      display(g,sign,side*2.94,-.26,1.545,high);
      if (high) display(g,sign,side*4.91,-.26,1.522,true);
      g.beam(zinc,[side*3.35,4.26,-.681],[side*3.35,3.21,-1.67],.044);
      continue;
    }
    const door=id%2 ? -1.07 : .81;
    const sign = lane ? (id*7+(side<0 ? 8 : 19))%32
      : (id*2+Number(side<0)+(quarter==="river" ? 13 : quarter==="lane" ? 0 : 7))%32;
    const w = lane ? 4.84-side*door : 5.84;
    const x = lane ? (door+side*6.92)*.5 : side*3;
    const closed = lane ? sign%4===1 : sign%3===1;
    if (high) shopFittings(g,x,w,sign,lane,closed);
    if (high && sign%3!==0) fasciaLights(g,x,w,lane);
    if (closed) {
      const z=lane ? -.217 : -.335;
      g.box(slate,x,.41,z,w-.56,.091,.075);
      for (const s of [-1,1]) g.box(soot,x+.225*s,.65,z,.13,.071,.065);
      if (high) {
        g.box(cream,x+.051,1.84,z,.532,.72,.043);
        g.box(red,x+.051,2.093,z-.03,.465,.103,.025);
        for (let i=0;i<4;i++) g.box(slate,x+.051,1.94-i*.109,z-.03,.375,.021,.023);
      }
      continue;
    }
    const signTop=lane ? 4.16 : 4.45;
    g.box(shadow,x,signTop,-.334,w,.113,.424);
    if (lane) {
      g.box(amber,x,2.723,-.99,w*.74,.056,.129);
      for (const s of [-1,1]) {
        const u=x+s*(w*.5-.16);
        g.beam(slate,[u,2.24,-.25],[u,2.786,-1.453],.044);
        if (high || s===-1) display(g,sign,x+s*(w*.25+.414),-.3,w*.5-.934,high);
      }
    } else {
      display(g,sign,x-1.88,-.404,1.17,high);
      if (high && (sign===18 || sign===22 || sign===10)) oranges(g,x+1.937);
      else if (high) display(g,sign,x+1.938,-.404,1.135,true);
    }
  }
}

function flowerBox(g: Building, x: number, y: number, z: number, hue: number) {
  g.box(hue%2 ? wood : cream,x,y+.117,z,.83,.234,.205);
  g.box(tint(wood,.62),x,y+.218,z,.87,.055,.243);
  for (let i=0;i<11;i++) {
    const u=x+.318*Math.sin(i*2.4), v=y+.45+.141*Math.cos(i*4);
    g.triangle(stem,[u-.086,y+.22,z+.01],[u+.075,y+.22,z-.055],
      [u+.163*Math.sin(i),v,z-.106],.63,1.34);
    if (i%3===1) g.triangle(hue%2 ? red : orange,[u-.06,v-.11,z-.107],[u+.06,v-.11,z-.113],[u,v+.019,z-.114]);
  }
}

// Projecting metal cages, rain hoods and drying rails follow the actual
// balcony spans. Leave the stair shafts and their cooling units clear.
function flats(g: Building, house: House, old: boolean, high: boolean) {
  const { front, lobby, floors, id, wall, trim } = house;
  const depth = id%2 ? -1.26 : -.94;
  if (front==="atrium") {
    const x=(id%2 ? 1 : -1)*3.93;
    for (const s of [-1,1]) g.box(tile,x+1.48*s,lobby+1.52*floors,-1.19,.124,3.04*floors,.22);
  }
  for (let i=0;i<floors;i++) {
    const y=lobby+3.04*i;
    if (front==="atrium") {
      const x=(id%2 ? 1 : -1)*3.93;
      g.box(trim,x,y+.124,-1.278,3.24,.187,.43);
      if (high) {
        g.box(zinc,x,y+1.68,-1.21,.061,2.88,.11);
        g.box(cream,x,y+2.291,-1.217,2.97,.061,.168);
      }
      continue;
    }
    if (front==="gallery") {
      g.box(wall,0,y+.721,-1.336,11.86,.107,.212);
      g.box(zinc,0,y+.981,-1.36,11.94,.063,.115);
      if (high) {
        for (let k=-15;k<=15;k++) g.box(slate,k*.381,y+.85,-1.369,.029,.185,.063);
        flowerBox(g,(id+i)%2 ? 3 : -3,y+1.015,-1.34,i);
      }
      continue;
    }
    for (const s of [-1,1]) {
      const seed = i*7+id*5+s+2;
      const walk = front==="walkup", bay = front==="bay";
      const x = s*(walk ? 3.63 : bay ? 3.67 : 3.93);
      const enclosed = (!old && id%4!==1) || (s<0)===(id%2===0);
      const z = walk ? depth : bay ? depth-(id%2 ? .02 : 0)
        : .09-(enclosed ? (old && id%2 ? 1.16 : .72) : .26);
      const width = walk ? 4.46 : bay ? 2.65 : 3.18;
      const grille = !bay && seed%3!==0;
      const outer=z-(grille ? .332 : .21);
      g.box(tint(trim,.66),x,y+.344,z-.081,width,.102,.263);
      g.box(tint(wall,1.04),x,y+.435,z-.126,width+.07,.106,grille ? .478 : .311);
      if (i<4 && seed%3===1) flowerBox(g,x+.45*s,y+.49,z-.219,seed);
      if (!high) continue;
      const top=grille ? y+2.51 : y+1.046;
      for (const a of [-1,1]) {
        const u=x+a*(width*.5-.041);
        g.box(zinc,u,(top+y+.48)/2,outer,.043,top-y-.47,.056);
        g.box(zinc,u,top,(z+outer)/2,.06,.071,z-outer);
      }
      g.box(zinc,x,top,outer,width,.064,.071);
      g.box(zinc,x,y+.81,outer,width,.043,.044);
      if (grille) {
        for (let k=-5;k<=5;k++) g.box(rail,x+k*width/12,y+1.51,outer,.029,2.03,.038);
        g.box(zinc,x,y+2.13,outer,width,.044,.046);
      }
    }
  }
}

export function houseDetails(g: Building, house: House, quarter: Quarter, tier: number) {
  storefront(g,house,quarter,tier===2);
  if (tier===2) shopRoof(g,house);
  flats(g,house,quarter==="lane",tier===2);
}
