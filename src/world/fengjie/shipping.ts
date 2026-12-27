import type { Scene, ShaderMaterial } from "../../babylon";
import type { Vec2 } from "../../track/spline";
import { Props, rubber, steel, tau } from "../props";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";
import { shippingLane } from "./channel";

const red: Tint = [.652,.111,.067];
const rust: Tint = [.523,.192,.091];
const black: Tint = [.101,.114,.119];
const green: Tint = [.111,.274,.222];
const white: Tint = [.921,.899,.816];
const silver: Tint = [.727,.776,.775,Finish.metal];
const windowPane: Tint = [.062,.141,.178,Finish.cloth];
const lamp: Tint = [.992,.891,.673,Finish.lamp];

function hull(g:Props, w:number, l:number, h:number, paint:Tint) {
  // Sections from the square transom to the flared bow, including the
  // submerged part so the waterline survives a small amount of roll.
  const sections = [[-1,.74,0],[-.98,.925,0],[-.91,1,0],[.59,1,0],
    [.714,.982,.014],[.81,.88,.09],[.9,.623,.189],[.965,.32,.28],[1,.021,.32]];
  const profile = [[-1.69,.81],[.21,.925],[.47,.956],[h-.23,.994],[h,1]];
  const band = [rust,red,paint,black];
  const point = (i:number,j:number,side:number):Vertex=>{
    const [z,b,r]=sections[i], [y,s]=profile[j];
    return [side*w*b*s,y+r*Math.max(0,y),l*z-Math.max(0,z-.66)*1.57*(h-y)];
  };
  for(let i=1;i<sections.length;i++) {
    for(const d of [-1,1])for(let j=1;j<profile.length;j++) {
      g.quad(band[j-1],point(i-1,j-1,d),point(i,j-1,d),point(i,j,d),point(i-1,j,d));
    }
    g.quad(green,point(i-1,4,1),point(i,4,1),point(i,4,-1),point(i-1,4,-1));
  }
  for(const i of [0,sections.length-1])for(let j=1;j<profile.length;j++){
    g.quad(band[j-1],point(i,j,1),point(i,j,-1),point(i,j-1,-1),point(i,j-1,1));
  }
  for (const d of [-1,1]) {
    for (const dy of [.43,.95]) {
      const points = sections.map((_,i):Vertex=>{
        const [x,y,z]=point(i,4,d);
        return [x*.964,y+dy,z];
      });
      g.pipe(silver,points,.051,5);
    }
    for(let j=0;j<sections.length;j++){
      const [x,y,z]=point(j,4,d);
      g.box(silver,x*.964,y+.46,z,.076,.95,.076);
    }
    for(let z=-l*.86; z<l*.58; z+=2.5)g.box(white,d*w*.964,h+.46,z,.064,.95,.064);
    for(let z=-l*.87; z<l*.59; z+=l*.31){
      const x=d*(w+.052);
      g.beam(steel,[x,h,z],[x,h-.64,z],.056);
      g.pipe(rubber,Array.from({length:14},(_,k):Vertex=>
        [x,h-.91+.39*Math.cos(k*tau/14),z+.39*Math.sin(k*tau/14)]),.141,6,true);
    }
  }
}

function house(g:Props,w:number,l:number,y:number,z:number,trim:Tint,lit=false) {
  g.box(white,0,y+1.24,z,w*2,2.48,l*2);
  g.box(black,0,y+2.45,z,w*2+.54,.097,l*2+.54);
  g.box(trim,0,y+2.601,z,w*2+.68,.212,l*2+.69);
  const bays=Math.round(2*l/1.254), width=2*l/bays;
  for (const d of [-1,1]) {
    for(let j=0;j<bays;j++){
      const a=z-l+(j+.5)*width;
      g.box(steel,d*(w+.018),y+1.552,a,.071,1.222,width-.124);
      g.box(lit && j%4===1?lamp:windowPane,d*(w+.049),y+1.561,a,.061,1.091,width-.226);
    }
    for(let j=-3;j<=3;j++) {
      g.box(windowPane,j*w/3.69,y+1.61,z+d*l,w/3.69-.09,1.19,.12);
    }
  }
}

// Flared windscreen and a projecting sun visor above the wheelhouse.
function wheelhouse(g:Props,w:number,l:number,y:number,z:number,trim:Tint) {
  const deck=y+.817, head=y+2.395;
  g.box(white,0,y+.406,z,2*w,.822,2*l);
  g.box(steel,0,deck,z,2*w+.135,.097,2*l+.125);
  g.box(black,0,head,z+.22,2*w+.735,.188,2*l+1.27);
  g.box(trim,0,head+.169,z+.22,2*w+.763,.172,2*l+1.28);
  for (const side of [-1,1]) {
    const front=(t:number,top:number): Vertex=>
      [(w+.244*top)*t,deck+top*(head-deck),z+side*(l+(side>0?.521:.137)*top)];
    const flank=(t:number,top:number): Vertex=>
      [side*(w+.244*top),deck+top*(head-deck),z+l*t+(.192+.329*t)*top];
    for(const edge of [front,flank]){
      const panes=edge===front?9:5;
      g.quad(windowPane,edge(-1,0),edge(-1,1),edge(1,1),edge(1,0));
      for(let i=0;i<=panes;i++) {
        const x=i*2/panes-1;
        g.beam(white,edge(x,0),edge(x,1),i===0||i===panes?.178:.089);
      }
    }
    g.box(green,side*(w-.22),y+.58,z+l+.079,.354,.345,.14);
    g.box(white,side*(w-.22),y+.363,z+l+.083,.343,.082,.141);
    g.box(white,side*(w-.22),y+.794,z+l+.083,.343,.081,.141);
    for(const t of [-.62,-.22,.22,.62]) {
      const glass=front(t,.213);
      glass[2]+=.086*side;
      const mount=front(t+.049,.913);
      mount[2]+=.086*side;
      g.beam(black,glass,mount,.041);
    }
  }
}

function lifeRing(g:Props, x:number,y:number,z:number) {
  g.surface([.969,.314,.089],8,24,(i,j)=>{
    const a=tau*i/8,b=tau*j/24, r=.393+.107*Math.cos(a);
    return [x+.109*Math.sin(a),y+r*Math.cos(b),z+r*Math.sin(b)];
  },undefined,true);
  for(const d of [-1,1]) {
    g.box(white,x,y+d*.393,z,.232,.211,.15);
    g.box(white,x,y,z+d*.393,.232,.15,.211);
  }
}

function mast(g:Props,y:number,z:number) {
  g.turn(white,[0,y,z],[[0,.19],[3.68,.082],[4.42,.073]],"y",8);
  g.box(white,0,y+2.04,z,3.7,.104,.126);
  for(const side of [-1,1]){
    g.disc(side>0?red:green,[side*1.78,y+2.21,z],.147,.34,"y",8);
    g.beam(steel,[side*1.78,y+2,z],[0,y+.631,z],.056);
    g.box(black,side*2.28,y+1.02,z,.043,2.21,.043);
  }
  g.disc(lamp,[0,y+4.43,z],.134,.243);
  g.disc(silver,[0,y+.312,z+1.66],.586,.73);
  g.box(white,0,y+1.05,z+1.66,2.57,.24,.26);
}

export function ferry() {
  const g=new Props();
  hull(g,4.22,17,1.63,red);
  for(let j=0;j<2;j++){
    const y=1.63+2.73*j;
    house(g,3.43,11-j*.85,y,-2,red,true);
    for(const s of [-1,1]){
      g.box(white,s*3.89,y+2.61,-2,.72,.227,23.89);
      g.box(red,s*4.247,y+2.669,-2,.057,.139,23.931);
      g.box(steel,s*4.08,y+.461,-2,.041,.052,23.06);
      for (const v of [-9,6.49]) lifeRing(g,s*4.198,y+.68,v);
      for(let i=0;i<34;i++)g.box(silver,s*4.08,y+.514,-13.15+i*.677,.037,.975,.044);
      g.box(silver,s*4.08,y+1,-2,.064,.055,23.06);
      for(let i=-6;i<=6;i++)g.box(white,s*4.08,y+1.29,-2+i*1.882,.087,2.63,.082);
    }
  }
  wheelhouse(g,3.39,2.36,7.09,5.22,red);
  g.box(green,0,7.038,-4.27,7.144,.182,14.79);
  for(const d of [-1,1]){
    g.disc(black,[d*2.25,7.77,-9.25],.492,1.87);
    g.disc(red,[d*2.25,7.945,-9.25],.51,.473);
    g.box(silver,d*3.94,7.61,-2,.076,.074,23.34);
    for(let i=-6;i<=6;i++)g.box(white,d*3.94,7.187,-2+i*1.882,.073,.88,.073);
  }
  mast(g,9.81,4.54);
  return g;
}

function freighter() {
  const g = new Props();
  hull(g,6.37,35,2.18,black);
  house(g,5.23,5.44,2.18,-25.54,green,true);
  house(g,4.77,4.83,4.883,-25.5,white);
  wheelhouse(g,5.85,2.97,7.585,-23.4,green);
  mast(g,10.29,-24.5);
  for(const side of [-1,1]) {
    lifeRing(g,side*6.2,2.926,-20.5);
    const x=side*3.82;
    g.disc(black,[x,8.16,-29.49],.589,4.34,"y",10);
    g.disc(red,[x,9.23,-29.49],.615,.551,"y",10);
    g.box(green,side*5.44,2.78,2.01,.28,1.48,39.12);
    for(let i=-17;i<22;i+=2)g.box(steel,side*5.646,2.79,i,.195,1.314,.164);
    g.disc(black,[x,2.905,26],.38,1.193,"y",10);
    g.disc(steel,[x,3.461,26],.454,.148,"y",10);
  }
  // Three tarpaulins over a raised hold. Each hoop is visible along
  // the length of the cargo well even from the bridge deck.
  for(let j=0;j<3;j++) {
    const z=-11+j*13;
    g.soft(j===1?[.188,.337,.305]:[.219,.326,.403],0,3.287,z,10.586,2.17,12.69,.341,16,8);
    for(let k=-3;k<=3;k++){
      const s=z+k*1.88;
      g.pipe(steel,[[-5.4,3.4,s],[-4.88,4.14,s],[-3.2,4.35,s],[0,4.42,s],
        [3.2,4.35,s],[4.88,4.14,s],[5.4,3.4,s]],.048,5);
    }
  }
  return g;
}

export function riverTraffic(scene:Scene, finish:ShaderMaterial, water:ShaderMaterial) {
  const lane=shippingLane();
  const prototypes=[freighter().mesh(scene,"fengjie.freighter",finish),
    ferry().mesh(scene,"fengjie.passenger",finish)];
  const boats=[470,2025,4020,5860,7770,9410,11270,12910,14642,16270].map((offset,i)=>{
    const halfLength=i%2?17:35;
    const source=prototypes[i%2];
    const mesh=i<2 ? source : source.clone("fengjie.vessel."+i);
    mesh.isVisible=false;
    return {offset,mesh,halfLength,distance:0};
  });
  const wakes=Array<number>(8).fill(0);
  water.setArray4("vessels",wakes);
  function follow(view:Vec2, seconds:number) {
    for (const boat of boats) {
      const {x,z,yaw}=lane.position(boat.offset+seconds*4.32);
      boat.distance = Math.hypot(x-view.x,z-view.z);
      boat.mesh.position.set(x,.047*Math.sin(seconds*1.77+boat.offset),z);
      boat.mesh.rotation.set(.002*Math.sin(seconds*.89),yaw,.006*Math.cos(seconds*1.23+boat.offset));
      boat.mesh.isVisible=boat.distance<760;
    }
    boats.sort((a,b)=>a.distance-b.distance);
    for(let i=0;i<2;i++) {
      const {mesh,halfLength}=boats[i];
      wakes[4*i]=mesh.position.x;
      wakes[4*i+1]=mesh.position.z;
      wakes[4*i+2]=Math.sin(mesh.rotation.y)*halfLength;
      wakes[4*i+3]=Math.cos(mesh.rotation.y)*halfLength;
    }
  }
  return {follow,dispose:()=>boats.forEach(b=>b.mesh.dispose())};
}
