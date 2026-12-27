import { Building } from "./signs";
import { amber, cream, jade, plaster, red, rust, shadow, slate, soot, step, zinc } from "./palette";
import { SceneryMesh, type Tint, type Vertex } from "../sceneryMesh";

/** One low planting bed, with overlapping evergreen mounds around a
 * tree pit. A single instanced mesh serves the whole street. */
export function hedge(near: boolean) {
  const g = new SceneryMesh();
  const foliage: Tint[] = [[.174,.35,.208], [.285,.443,.186], [.329,.49,.232]];
  const heights = [.54,.71,.52,.79,.61];
  if (!near) {
    // Merge the clumps into one scalloped strip with the same high points.
    const profile = [[-.38,0],[-.53,.58],[0,1],[.53,.58],[.38,0]];
    g.surface(foliage[1], 5, 6, (j, k) => {
      const [z, rise] = profile[j];
      if (k === 0 || k === 6) return [k === 0 ? -1.24 : 1.24, .24 + rise*.04, z*.07];
      const i = k - 1;
      return [(i-2)*.39, .04 + rise*(heights[i] + .08), z + .07*Math.cos(2.91*i)];
    }, (j,k) => .48 + .65*profile[j][1] + .09*Math.cos(3*k));
    return g;
  }
  g.box([.28,.26,.21], 0, .025, 0, 2.32, .32, 1.08);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * .39, z = .17 * Math.cos(2.91 * i);
    const h = heights[i];
    g.surface(foliage[i % 3], 5, 3, (j, k) => {
      const a = j * Math.PI * .4 + k * .45 + i;
      const r = [.69,1,.84,.07][k] * (1 + .077 * Math.sin(i + 3 * a));
      return [x + .47*r*Math.sin(a), .12 + h*(k/3 + .058*Math.cos(2*a)), z + .436*r*Math.cos(a)];
    }, (j,k) => .46 + .23*k + .09*Math.sin(j*4.8+i));
  }
  return g;
}

/** The magnolia-style fixtures on Kuizhou West Road have a long arm
 * over the traffic and smaller petals turned back towards the walkway. */
export function magnolia(near: boolean) {
  const g = new Building();
  g.turn(slate,[0,0,0],[[-.24,.184],[.26,.184],[.33,.153],[1.193,.141],[1.39,.093],
    [7.86,.072],[8.49,.051],[8.51,0]],"y",10);
  g.disc(zinc,[0,1.225,0],.162,.096,"y",10);
  g.pipe(slate,[[0,6.33,0],[0,7.01,-.283],[0,7.581,-.668],[0,7.993,-1.18],[0,8.283,-1.911]],.082,8);
  g.pipe(slate,[[0,7.58,0],[0,7.781,-.991],[0,8.288,-1.911]],.058,7);
  g.soft(zinc,0,8.33,-2.22,.455,.229,1.295,.57,10,5);
  g.soft(amber,0,8.195,-2.22,.332,.13,.979,.57,10,5);
  for (const d of [-1,1]) {
    g.pipe(slate,[[0,7.18,0],[.31*d,7.577,.145],[.491*d,7.933,.28],[.531*d,8.454,.36]],.052,7);
    g.soft(cream,.531*d,8.62,.36,.25,.817,.195,.86,8,6);
    if(near) {
      g.soft(amber,.531*d,8.636,.282,.202,.603,.127,.83,8,6);
      g.disc(zinc,[.531*d,8.254,.36],.108,.139,"y",8);
    }
  }
  if (near) {
    g.box(slate,0,.16,0,.443,.16,.44);
    g.box(zinc,0,.749,-.15,.157,.406,.029);
    g.box(slate,0,.749,-.17,.131,.373,.014);
    for(const d of [-1,1])for(const a of [-1,1]) {
      g.disc(zinc,[d*.16,.261,a*.16],.031,.069,"y",6);
    }
    g.disc(zinc,[0,7.4,0],.114,.223,"y",8);
  }
  return g;
}

/** Concrete pole: two crossarms, ceramic insulators, conduit and a sodium lamp.
 * Geometry faces towards the street at local -Z. */
export function pole(kind: number) {
  const g = new Building();
  g.turn(
    plaster,
    [0, 0, 0],
    [
      [-0.4, 0.194],
      [0.33, 0.194],
      [0.34, 0.159],
      [8.78, 0.096],
      [8.78, 0],
    ],
    "y",
    9,
  );
  for (let j = 0; j < 5; j++) g.disc(j % 2 ? soot : cream, [0, 0.49 + j * 0.224, 0], 0.163, 0.221, "y", 9);
  for (const h of [8.43, 7.134]) {
    g.box(slate, 0, h, 0, 0.139, 0.134, 1.86);
    for (const d of [-1, 1]) {
      g.disc(cream, [0, h + 0.134, d * 0.723], 0.09, 0.23, "y", 8);
      g.beam(rust, [0, h - 0.551, 0], [0, h, d * 0.676], 0.067);
    }
  }

  g.box(soot, 0, 3.871, 0.203, 0.431, 0.691, 0.248);
  g.box(zinc, 0, 3.894, 0.303, 0.371, 0.58, 0.123);
  for (let i = 0; i < 4; i++) g.box(i % 2 ? cream : red, -0.023, 1.846 + i * 0.219, -0.134, 0.149, 0.185, 0.047);
  if (kind % 2 === 0) {
    g.pipe(
      zinc,
      [
        [0, 4.328, -0.011],
        [0, 5.289, -0.17],
        [0, 6.025, -0.63],
        [0, 6.427, -1.25],
        [0, 6.53, -2.06],
      ],
      0.067,
      6,
    );
    g.soft(slate, 0, 6.465, -2.304, 0.482, 0.24, 1.153, 0.48, 10, 5);
    g.soft(amber, 0, 6.344, -2.335, 0.369, 0.119, 0.803, 0.52, 10, 4);
  }
  return g;
}
export function lines(g: Building, a: Vertex, b: Vertex, angle: number, cross = false) {
  const dx = Math.cos(angle),
    dz = -Math.sin(angle);
  const wires = cross
    ? [
        [7.39, 0.724],
        [7.41, 0.92],
      ]
    : [
        [8.68, 0.72],
        [8.68, -0.72],
        [7.39, 0.72],
        [7.39, -0.72],
        [7.34, -0.56],
      ];
  for (const [k, [y, x]] of wires.entries()) {
    const p: Vertex[] = [];
    for (let n = 0; n <= 9; n++) {
      const t = n / 9;
      const sag = 4 * t * (1 - t) * (0.54 + 0.21 * (k % 3));
      p.push([a[0] + (b[0] - a[0]) * t + dx * x, a[1] + (b[1] - a[1]) * t + y - sag, a[2] + (b[2] - a[2]) * t + dz * x]);
    }
    g.pipe(soot, p, k === 4 ? 0.032 : 0.022, 4);
  }
}

export function busStop(kind: number) {
  const g = new Building();
  g.disc(zinc,[0,1.838,0],.071,3.789,"y",10);
  g.disc(slate,[0,.308,0],.102,.385,"y",10);
  g.box(zinc,0,3.286,0,1.839,.852,.112);
  for (const d of [-1,1]) {
    g.box(zinc,d*.404,1.882,-.088,.039,1.638,.105);
    g.box(zinc,0,1.88+d*.795,-.076,.839,.031,.139);
    g.disc(soot,[d*.811,3.277,-.09],.022,.028,"z",7);
  }
  g.box(step, 0, 0.09, 0, 0.39, 0.213, 0.431);
  g.box(jade, 0, 3.286, 0, 1.76, 0.78, 0.144);
  g.sign(40 + kind, 0, 3.286, -0.096, 1.69, 0.71);
  g.box(slate, 0, 1.88, 0, 0.821, 1.59, 0.14);
  g.box(cream, 0, 1.88, -0.078, 0.75, 1.49, 0.05);
  for (let j = 0; j < 3; j++) {
    const y=1.259+j*.382;
    g.box(j===1?jade:red,0,y+.222,-.112,.682,.047,.019);
    g.box(slate,0,y,-.114,.611,.011,.023);
    for(let i=-4;i<=4;i++){
      g.box(i===-3?red:slate,i*.071,y+.053,-.119,.024,.125,.018);
    }
  }
  g.sign(51, 0, 2.444, -0.127, 0.71, 0.219);
  return g;
}
export function cycle(cart: boolean) {
  const g = new Building();
  const tire = (x: number, z: number) => {
    const point = (i: number): Vertex => [
      x + 0.329 * Math.cos((i * Math.PI) / 16),
      0.441 + 0.329 * Math.sin((i * Math.PI) / 16),
      z,
    ];
    g.pipe(
      soot,
      Array.from({ length: 32 }, (_, i) => point(i)),
      0.036,
      6,
      true,
    );
    for (let i = 0; i < 16; i += 2) g.beam(zinc, point(i), point(i + 16), 0.011);
    g.disc(rust, [x, 0.441, z], 0.048, 0.13, "z", 6);
  };
  tire(-0.61, 0);
  if (cart) {
    tire(0.62, -0.381);
    tire(0.62, 0.381);
  } else tire(0.62, 0);
  g.pipe(
    jade,
    [
      [0.62, 0.441, 0],
      [0.146, 1, 0],
      [0.032, 0.393, 0],
      [0.62, 0.441, 0],
    ],
    0.046,
    6,
  );

  g.pipe(
    slate,
    [
      [-0.61, 0.44, 0],
      [-0.449, 0.94, 0],
      [0.146, 1, 0],
    ],
    0.044,
    6,
  );
  g.beam(jade, [-0.449, 0.94, 0], [0.032, 0.393, 0], 0.041);
  g.pipe(
    zinc,
    [
      [-0.452, 1.198, -0.282],
      [-0.431, 1.168, 0],
      [-0.452, 1.198, 0.282],
    ],
    0.038,
    6,
  );
  g.box(zinc, -0.434, 1.027, 0, 0.044, 0.28, 0.044);
  g.soft(shadow,.146,1.047,0,.293,.109,.189,.631,10,5);
  g.disc(zinc,[.032,.393,0],.127,.026,"z",18);
  for(const s of [-1,1]){
    g.beam(slate,[.032,.393,s*.02],[.032+s*.081,.393+s*.113,s*.081],.029);
    g.box(soot,.032+s*.081,.393+s*.113,s*.134,.068,.034,.157);
    g.disc(soot,[-.449,1.193,s*.248],.047,.121,"z",10);
    g.beam(zinc,[-.61,.441,s*.053],[-.448,.95,s*.038],.028);
    g.beam(slate,[.037,.393+s*.099,-.036],[.62,.441+s*.044,-.036],.019);
  }
  g.soft(cream,-.515,.917,0,.127,.125,.135,.63,8,4);
  if (cart) {
    g.box(rust, 0.84, 0.629, 0, 1.141, 0.138, 0.847);
    for (const d of [-1, 1]) {
      g.box(jade, 0.84, 0.832, d * 0.409, 1.1, 0.32, 0.055);
      g.box(jade, 0.84 + 0.55 * d, 0.832, 0, 0.055, 0.32, 0.837);
    }
    for (const d of [-1,1]){
      g.box(zinc,.84,.999,d*.409,1.183,.032,.071);
      g.box(red,1.43,.674,d*.313,.03,.097,.128);
      for (const x of [.355,.788,1.334])g.box(slate,x,.841,d*.442,.044,.299,.03);
      for (const x of [.575,1.092]){
        g.box(soot,x,1.088,d*.337,.161,.038,.022);
      }
    }
    for(const x of [.575,1.092]){
      g.box(rust,x,.967,0,.489,.444,.663);
      g.box([.698,.523,.328],x,1.192,0,.513,.031,.694);
    }
    for(let i=0;i<6;i++)for(let j=0;j<4;j++) {
      const x=.399+i*.171,z=-.24+j*.154;
      g.soft([.982,.386+.117*Math.sin(i*53+j),.071],x,1.251,z,.161,.149,.149,.932,7,4);
      if((i+j)%3===1)g.box([.23,.47,.133],x+.016,1.321,z,.088,.016,.036);
    }
  }
  return g;
}
export function bin(green: boolean) {
  const g = new Building();
  g.box(green ? jade : slate, 0, 0.526, 0, 0.657, 0.893, 0.594);
  g.box(soot, 0, 0.99, 0, 0.712, 0.103, 0.648);
  g.box(cream, 0, 0.735, -0.303, 0.261, 0.163, 0.024);
  for (const k of [-1, 1]) g.disc(soot, [0.27 * k, 0.128, 0.173], 0.117, 0.076, "x", 8);
  return g;
}
