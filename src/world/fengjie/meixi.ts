import { ROAD, type SceneryBodies } from "../../physics/scenery";
import { Finish, type SceneryMesh, type Tint } from "../sceneryMesh";
import type { Road } from "./network";

const vermilion: Tint = [.898,.153,.102,Finish.metal];
const red: Tint = [.803,.099,.073,Finish.metal];
const oxide: Tint = [.596,.072,.057,Finish.metal];
const weathered: Tint = [.521,.498,.448];
const stone: Tint = [.727,.706,.66];
const edge: Tint = [.879,.858,.8];
const shade: Tint = [.42,.425,.414];
const rail: Tint = [.431,.446,.443,Finish.metal];
const reflector: Tint = [.982,.62,.19,Finish.enamel];

// Distances along the bridge start at Shicheng Middle Road. In the map
// the water spans stations 86–361, off centre between the two approaches.
const centre = 223.5, halfSpan = 144, depth = 4.8;
const k = Math.acosh(1.5);
const upper = (s: number) => -3.7-57.6*(Math.cosh(k*s/halfSpan)-1)/.5;

// Each rib has four continuous tubular chords. Sweep the sections normal
// to the tangent, including at the springings where the slope is steepest.
function rib(g: SceneryMesh, side: number, far: boolean) {
  const sides = far ? 5 : 8, steps = far ? 56 : 112;
  for (const lateral of [-1,1]) {
    if (far && lateral<0) continue;
    const x = side*(4.6+lateral);
    for (const offset of [0,depth]) {
      const radius = far ? .66 : .49;
      g.surface(lateral>0 ? vermilion : red,sides,steps,(i,j) => {
        const s = halfSpan*(2*j/steps-1), angle = 2*Math.PI*i/sides;
        const slope = -115.2*k/halfSpan*Math.sinh(k*s/halfSpan);
        const dy = radius*Math.sin(angle)/Math.hypot(1,slope);
        return [x+radius*Math.cos(angle),upper(s)-offset+dy,s-dy*slope];
      });
    }
    // A Warren web connects the two chord levels on both exposed faces.
    const panels = far ? 28 : 56;
    for (let i=0;i<panels;i++) {
      const a = halfSpan*(2*i/panels-1), b = halfSpan*(2*(i+1)/panels-1);
      const mid = (a+b)/2;
      const apex: [number,number,number] = [x,upper(mid)-depth,mid];
      g.beam(red,[x,upper(a),a],apex,far ? .41 : .239);
      g.beam(red,apex,[x,upper(b),b],far ? .41 : .239);
      if (far || lateral<0) continue;
      g.box(oxide,side*4.6,upper(a),a,2,.32,.32);
      g.box(oxide,side*4.6,apex[1],mid,2,.32,.32);
    }
  }
}

// Open steel bents rest on the top chords, tapering to short bearings
// at the crown. The concrete caps carry the longitudinal deck girders.
function bent(g: SceneryMesh, s: number, far: boolean) {
  const base = upper(s), top = -2.53;
  g.box(shade,0,-2.18,s,14.1,.74,1.7);
  for (const side of [-1,1]) {
    const x = side*4.6;
    if (top-base < 2.7) {
      g.box(oxide,x,(base+top)/2,s,2.6,top-base,1.42);
      continue;
    }
    g.box(red,x,base+.24,s,2.78,.51,2.46);
    const bays = Math.ceil((top-base)/5.8), pitch = (top-base)/bays;
    for (const sign of [-1,1]) {
      const z = s+sign*.88;
      if (far) {
        g.box(red,x+side,(top+base)/2,z,.61,top-base,.53);
        continue;
      }
      for (const u of [x-1,x+1]) {
        const seat = upper(z)-.2;
        g.box(red,u,(seat+top)/2,z,.36,top-seat,.36);
      }
      for (let j=0;j<bays;j++) {
        const y = base+j*pitch, a = j%2 ? -.88 : .88;
        if (j) {
          g.box(red,x,y,z,2.29,.193,.21);
          g.box(red,x+sign,y,s,.19,.19,1.82);
        }
        g.beam(oxide,[x+sign,y,s+a],[x+sign,y+pitch,s-a],.135);
      }
    }
  }
  if (!far) for (let y=base+5.4;y<top-1;y+=10.8) {
    g.box(oxide,0,y,s,7.3,.25,.26);
  }
}

function mainSpan(g: SceneryMesh, far: boolean) {
  for (const side of [-1,1]) {
    rib(g,side,far);
    const foot = side*halfSpan;
    // The two spread footings land just inland of the sampled water line.
    for (const x of [-4.6,4.6]) {
      g.box(weathered,x,-68.6,foot,5.8,11,8.6);
      g.box(shade,x,-71.56,foot,5.93,2.92,8.74);
      g.box(stone,x,-64.01,foot,5.94,1.64,8.74);
      g.box(shade,x,-63.05,foot,5.28,.58,7.92);
      g.box(red,x,-62.25,foot,3.65,1.13,4.7);
      g.box(oxide,x,-61.62,foot,3.82,.27,4.95);
    }
  }
  for (let i=-8;i<=8;i++) bent(g,i*18,far);
  // Lateral ties and diagonals are visible when looking up from the river.
  for (let i=-14;i<=14;i++) {
    const z = i*halfSpan/14, y = upper(z)-depth;
    g.box(red,0,y,z,far ? 11.2 : 7.2,.47,.47);
    if (far || i===14) continue;
    const next = (i+1)*halfSpan/14;
    for (const side of [-1,1]) {
      g.beam(oxide,[side*3.6,y,z],[-side*3.6,upper(next)-depth,next],.221);
    }
  }
}

export function meixi(g: SceneryMesh, road: Road, bodies?: SceneryBodies) {
  const far = !bodies;
  const { half, apron } = road;
  const length = road.length-2*apron, mid = road.length/2;
  const { x,y,z,yaw } = road.at(mid);
  g.place(0,0,centre-mid,0,()=>mainSpan(g,far));
  // Only the approaches stand on concrete piers. Each pair extends into
  // the hillside. The eastern approach runs much further up the valley.
  for (const station of [35,57,390,413,436,459,482]) {
    const t = station-mid;
    g.box(stone,0,-2.48,t,14.3,1.27,3.48);
    g.box(shade,0,-3.19,t,12.72,.29,2.97);
    for (const u of [-4.22,4.22]) {
      g.box(stone,u,-38.1,t,2.13,70,2.52);
      g.box(weathered,u,-3.84,t,2.34,1.16,2.72);
      if (!far) for (const sign of [-1,1]) {
        g.box(weathered,u+sign*1.064,-38.1,t,.032,68.2,.45);
      }
    }
  }
  // The 13 m carriageway stays on the road mesh. Two raised walks
  // extend the deck to 17.5 m between the outside edges.
  g.box(stone,0,-.34,0,17.5,.6,length);
  for (const u of [-6,-3,0,3,6]) {
    g.box(shade,u,-1.247,0,1.43,1.28,length);
    g.box(stone,u,-1.877,0,1.88,.24,length);
  }
  for (const side of [-1,1]) {
    const outer = side*8.48, curb = side*(half+.32), walk = side*(half+1.125);
    g.box(stone,walk,.073,0,2.25,.26,length);
    g.box(edge,curb,.232,0,.64,.15,length);
    g.box(edge,outer,.333,0,.48,.29,length);
    for (const h of [.622,.924,1.295]) g.box(rail,outer,h,0,.127,.121,length);
    for (let a=-length/2+.52;a<length/2;a+=far ? 8 : 4) {
      g.box(stone,outer,.87,a,.28,1.04,.235);
      if (!far) {
        g.box(rail,outer,1.375,a,.324,.063,.283);
        g.box(reflector,curb-side*.327,.221,a,.028,.09,.22);
      }
    }
    // The asphalt collider stops at the kerb. A wheel that climbs it
    // still needs a surface all the way to the outside railing.
    bodies?.box(x+walk*Math.cos(yaw),y+.073,z-walk*Math.sin(yaw),2.25,.26,length,yaw)
      .setCollisionGroups(ROAD);
    bodies?.box(x+curb*Math.cos(yaw),y+.155,z-curb*Math.sin(yaw),.64,.305,length,yaw);
    bodies?.box(x+outer*Math.cos(yaw),y+.767,z-outer*Math.sin(yaw),.42,1.31,length,yaw);
  }
}
