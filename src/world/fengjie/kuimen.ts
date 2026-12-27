import { Props } from "../props";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";

const white: Tint = [.93,.915,.858];
const granite: Tint = [.64,.624,.58];
const dark: Tint = [.203,.246,.27];
const stripe: Tint = [.204,.517,.696,Finish.metal];
const stay: Tint = [.162,.417,.66,Finish.metal];
const blue: Tint = [.093,.303,.546,Finish.metal];
const yellow: Tint = [.98,.586,.087,Finish.metal];
const zinc: Tint = [.57,.601,.607,Finish.metal];
const silver: Tint = [.807,.822,.801,Finish.metal];
const glass: Tint = [1,.889,.693,Finish.lamp];

type Cast = (start: Vertex, end: Vertex, width: number) => void;

// The two faces of the crossbeam are read from opposite directions.
// Rasterise once with the game's Chinese font and merge contiguous strokes
// into strips on the concrete. No external image or lettering atlas needed.
function inscription(g: Props, towers: number[]) {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  const w = canvas.width = 384, h = canvas.height = 88;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.font = '900 80px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';
  c.textAlign = "center";
  c.textBaseline = "middle";
  [..."夔门大桥"].forEach((glyph,k) => c.fillText(glyph,(k+.5)*w/4,h/2));
  const pixels = c.getImageData(0,0,w,h).data;
  const red: Tint = [.823,.119,.074,Finish.enamel];
  for (let row=0; row<h; ++row) {
    let start = -1;
    for (let i=0; i<=w; ++i) {
      if (i<w && pixels[(row*w+i)*4+3]>107) {
        if (start<0) start=i;
        continue;
      }
      if (start<0) continue;
      for (const center of towers) for (const d of [-1,1]) {
        const a = d*(start-w/2)*.037, b = d*(i-w/2)*.037;
        const y = 29.2+(h/2-row)*.036, z = center+d*2.682;
        g.quad(red,[a,y,z],[b,y,z],[b,y-.036,z],[a,y-.036,z]);
      }
      start=-1;
    }
  }
}

// Octagonal cuts on the corners catch light on both the sloping legs
// and the broad concrete pier. Each ring is [height, centre, width, depth].
function shaft(g: Props, z: number, tint: Tint, rings: number[][]) {
  const rows = rings.map(([y,x,w,d]) => {
    const a = w/2, b = d/2, r = Math.min(.54,w*.106);
    return [[-a+r,-b],[a-r,-b],[a,-b+r],[a,b-r],[a-r,b],[-a+r,b],[-a,b-r],[-a,-b+r]]
      .map(([u,v]):Vertex=>[x+u,y,z+v]);
  });
  for (let k=1;k<rows.length;k++) {
    const p=rows[k-1], q=rows[k];
    for (let j=0;j<8;j++) {
      const n=(j+1)%8;
      g.quad(tint,p[j],p[n],q[n],q[j],j%2 ? .944 : 1);
    }
  }
  const top=rows[rows.length-1];
  for (let i=1;i<7;i++) g.triangle(tint,top[0],top[i],top[i+1]);
}

// Deck coordinates, metres. Retain the game's road elevation and the
// two existing foundations 460 m apart. The socket is outside the lane.
function tower(g: Props, z: number, depth: number, cast: Cast) {
  shaft(g,z,granite,[[-depth-3,0,26.8,10],[-14,0,26.8,10],[-7,0,31.8,8.2],[-3,0,32.4,8.2]]);
  shaft(g,z,[.439,.421,.373],[[-depth-.1,0,26.95,10.21],[-depth+1.43,0,26.95,10.21]]);
  g.box(dark,0,-2.61,z,31.64,1.04,7.51);
  g.box(white,0,-1.33,z,32.66,1.61,7.78);
  for (const side of [-1,1]) {
    const tx = (y:number) => side*(14.36-y*.113);
    const planes = [-.58,10,45,93,105];
    const width = (y:number) => 5.18-y*.014;
    shaft(g,z,white,planes.map(y=>[y,tx(y),width(y),6.4-.014*y]));
    cast([tx(0),0,z],[tx(105),105,z],4.68);
    const x = side*10.17;
    for (const dir of [-1,1]) {
      // Blue pinstripes sit on the recessed faces of the pylons.
      g.beam(stripe,[tx(0)+side*2.59,0,z+dir*1.39],[tx(105)+side*1.855,105,z+dir*1.39],.105,.226);
      for (let j=0;j<16;j++) {
        const along = dir*(31+11.5*j);
        const y=42+3.96*j;
        const foot: Vertex = [x,.29,z+along];
        const head: Vertex = [tx(y),y,z+dir*(2.98-y*.007)];
        const at = (v:number):Vertex => [x+v*(head[0]-x),.29+v*(y-.29),foot[2]+v*(head[2]-foot[2])];
        const t=1/(y-.29);
        cast(foot,head,.226);
        g.pipe(stay,[at(t),at(1-1.12*t)],.122,10);
        g.pipe(zinc,[foot,at(1.92*t)],.198,10);
        g.pipe(silver,[at(1.78*t),at(1.91*t)],.219,10);
        g.pipe(dark,[at(1.91*t),at(2.03*t)],.162,10);
        g.pipe(zinc,[at(1-1.76*t),head],.224,10);
        g.pipe(silver,[at(1-1.77*t),at(1-1.65*t)],.261,10);
        g.box(granite,x,.274,foot[2],.814,.682,1.32);
        g.box(dark,x,.613,foot[2],.729,.103,1.08);
      }
    }
    // Upper opening narrows to a small arch below the common head.
    for (const d of [-1,1]) {
      const a: Vertex = [0,95.6,z+d*2.66], b: Vertex = [side*3.12,95.6,z+d*2.66];
      const c: Vertex = [side*2.04,92.47,z+d*2.66];
      g.quad(white,a,b,c,[0,94.09,z+d*2.66]);
    }
    g.box(silver,side*2.63,106.94,z,.18,3.74,.18);
    g.disc([1,.064,.026,Finish.enamel],[side*2.63,108.95,z],.204,.39);
    g.box(zinc,side*11.76,1.02,z,1.34,2.23,5.64);
  }
  g.box(white,0,100.04,z,5.588,9.21,5.323);
  g.box(stripe,0,105.29,z,8.78,.551,5.58);
  g.box(white,0,29.19,z,21.13,5.17,5.25);
  g.box(granite,0,26.55,z,20.47,.19,4.93);
  cast([-11,29.19,z],[11,29.19,z],5.16);
  for(const d of [-1,1]) {
    g.box(zinc,0,31.81,z+d*2.447,19.81,.146,.317);
    g.box(silver,0,32.81,z+d*2.447,19.81,.061,.058);
    for(let j=-9;j<=9;j++)g.box(zinc,j,32.28,z+d*2.447,.05,1.04,.05);
  }
}

// Curved outreach arm, cast luminaire, seal, glass lens and service door.
function lamp(g: Props, x:number, s:number, side:number) {
  g.turn(silver,[x,0,s],[[.04,.212],[.26,.212],[.28,.16],[1.04,.145],[1.23,.117],[7.4,.081]],"y",10);
  g.disc(zinc,[x,1.11,s],.162,.171,"y",10);
  g.box(zinc,x-side*.143,.664,s,.033,.46,.164);
  const arm: Vertex[] = [[x,7.33,s]];
  for(let j=1;j<=7;j++) {
    const t=j*1.244/7;
    arm.push([x-side*1.46*(1-Math.cos(t)),7.33+1.46*Math.sin(t),s]);
  }
  arm.push([x-side*1.994,9.068,s]);
  g.pipe(silver,arm,.084,9);
  g.place(x-side*2.21,9.08,s,0,()=>{
    g.soft(blue,0,.066,0,1.344,.327,.548,.56,12,6);
    g.soft(dark,0,-.055,0,1.236,.172,.523,.44,12,5);
    g.soft(glass,-side*.043,-.128,0,1.063,.164,.42,.67,12,5);
  });
}

// Local Z runs along the carriageway. The concrete traffic face and
// pedestrian railing are separated by the anchorage / maintenance walk.
export function kuimen(g: Props, length:number, half:number, height:number, cast:Cast,
  light:(v:Vertex)=>void) {
  const pylons = [-230,230];
  inscription(g,pylons);
  for (const z of pylons) tower(g,z,height,cast);
  const end=length/2;
  for(const side of [-1,1]) {
    const base=side*(half+.36), outer=side*(half+2.08);
    g.box(granite,side*(half+.91),-.246,0,2.61,.626,length);
    g.box(white,outer,-.12,0,.38,.79,length);
    g.box(stripe,outer+.192*side,-.172,0,.072,.193,length);
    g.box(dark,side*(half-.24),-.678,0,1.16,.67,length);
    g.box(granite,side*(half-1.14),-1.73,0,.63,2.46,length);
    g.box(white,side*(half-1.16),-2.97,0,.901,.125,length);
    const profile=[[.33,-.094],[.33,.125],[.198,.456],[.184,.614],[.148,.648],[-.157,.648],[-.157,-.094]];
    for(let j=1;j<profile.length;j++) {
      const point=(k:number,s:number):Vertex=>[base-side*profile[k][0],profile[k][1],s];
      g.quad(j===1?granite:white,point(j-1,-end),point(j-1,end),point(j,end),point(j,-end));
    }

    // Seal the cross section at both abutments.
    for(const z of [-end,end]) for(let j=1;j<profile.length;j++) {
      const point=(k:number):Vertex=>[base-side*profile[k][0],profile[k][1],z];
      g.triangle(granite,[base,.29,z],point(j-1),point(j));
    }
    for(const h of [.41,1.23]) g.pipe(blue,[[outer,h,-end],[outer,h,end]],.055,8);
    const bays=Math.ceil(length/3.9), pitch=length/bays;
    for(let i=0;i<bays;i++) {
      const z=-end+i*pitch, paint=i%2?yellow:blue;
      g.box(paint,base,.814,z,.193,.444,.143);
      g.box(paint,base,.671,z,.292,.079,.222);
      g.box([.982,.671,.215,Finish.enamel],base-side*.114,.846,z,.046,.112,.124);
      for(const h of [.77,.971]) {
        const mid = z+pitch*.5;
        g.pipe(yellow,[[base,h,z],[base,h,mid]],.068,9);
        g.pipe(blue,[[base,h,mid],[base,h,z+pitch]],.068,9);
      }
      g.box(blue,outer,.738,z,.116,1.12,.132);
      for(let j=1;j<10;j++)g.box(zinc,outer,.808,z+j*pitch/10,.033,.826,.039);
      if(i%3===0) {
        if(side>0) g.box(granite,0,-1.58,z,2*half+1.15,2.36,.431);
        g.box(dark,side*(half+1.78),-.561,z,.18,.313,.21);
      }
    }
    for (let a=-end+9;a<end;a+=42) {
      lamp(g,base+side*.476,a,side);
      cast([base,0,a],[base,8.76,a],.205);
      light([base-side*1.734,8.972,a]);
    }
  }
}
