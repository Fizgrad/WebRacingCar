import type { Scene, ShaderMaterial } from "../babylon";
import { Finish, SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

const steel: Tint = [0.226, 0.228, 0.256];
const cream: Tint = [0.893, 0.829, 0.641];
const plank: Tint = [0.361, 0.232, 0.153];
const rust: Tint = [0.591, 0.213, 0.092];

/** Use the same geometry for an intact billboard and its detached parts.
 * The board sits in front of its uprights, not intersecting them. */
export function billboard(piece?: number) {
  const sign = new SceneryMesh();
  for (const side of [-1, 1]) {
    if (piece === undefined || piece === side) {
      sign.box(plank, 1.68 * side, 1.92, .235, .168, 3.84, .165);
      sign.beam(plank, [1.68 * side, .09, 1.13], [1.68 * side, 2.51, .235], .136);
    }
    if (!piece) sign.box(steel, 0, 3.27 + side * .89, 0, 5.053, .091, .272);
  }
  if (!piece) {
    sign.box(cream, 0, 3.27, 0, 4.99, 1.71, .186);
    for (let k = -4; k <= 4; k++) {
      sign.box(k % 2 ? rust : plank, k * .47, 3.253, -.106, .272, 1.32 - .19 * Math.abs(k), .014);
    }
  }
  return sign;
}

/** Small streamable groups. Each group has one ground-level pivot, so
 * turning a billboard also turns its legs and braces. */
export function fieldProps(scene: Scene, foliage: ShaderMaterial, solid: ShaderMaterial) {
  const guide = new SceneryMesh();
  // A weathered, double-sided delineator with a recessed amber cat's-eye.
  const rubber: Tint = [.081,.084,.096];
  guide.box([.82,.81,.754], 0,.568,0, .159,1.136,.103);
  guide.box(rubber, 0,.088,0, .176,.176,.119);
  guide.box(rubber, 0,.909,0, .163,.277,.109);
  for (const face of [-1,1]) {
    guide.box([.385,.361,.305],0,.906,.057*face,.097,.195,.009);
    guide.box([1,.485,.122,Finish.lamp],0,.906,.064*face,.073,.165,.009);
  }
  const tower = new SceneryMesh();
  const drums = new SceneryMesh();
  const straw = new SceneryMesh();
  for (const side of [-1, 1]) {
    for (const z of [-1, 1]) {
      const leg: Vertex = [side * 1.48, 0, z * 1.48];
      const top: Vertex = [side * 0.87, 6, z * 0.87];
      tower.beam(steel, leg, top, 0.21);
      tower.beam(steel, leg, [-side * 0.87, 6, z * 0.87], 0.073);
      tower.beam(steel, leg, [side * 0.87, 6, -z * 0.87], 0.073);
    }
  }
  const ring = (g: SceneryMesh, c: Tint, y: number, r0: number, h: number, r1 = r0) => {
    const point = (j: number, r: number, dy: number): Vertex =>
      [r * Math.sin(j * Math.PI / 8), y + dy, r * Math.cos(j * Math.PI / 8)];
    for (let j = 0; j < 16; j++) {
      g.quad(c, point(j, r0, 0), point(j + 1, r0, 0), point(j + 1, r1, h), point(j, r1, h));
    }
  };
  ring(tower, steel, 5.42, 0.86, 0.75, 1.89);
  ring(tower, rust, 6.17, 1.89, 2.332);
  ring(tower, steel, 8.5, 2.153, 0.94, 0);
  for (const y of [6.2, 6.83, 8.37]) ring(tower, cream, y, 1.925, 0.088);
  // One reusable body per drum / bale so a stack can scatter on impact.
  ring(drums, rust, 0, 0.325, 0.933);
  for (const y of [0, .933]) ring(drums, steel, y, .325, 0, 0);
  for (const y of [0.21, 0.659, 0.901]) ring(drums, steel, y, 0.343, 0.046);
  for (let j = 0; j < 18; j++) {
    const point = (k: number, u: number, r = 0.702): Vertex =>
      [u, 0.687 + r * Math.cos(k * Math.PI / 9), r * Math.sin(k * Math.PI / 9)];
    const hay: Tint = [0.764, 0.612, 0.308];
    straw.quad(hay, point(j, -0.69), point(j, 0.69), point(j + 1, 0.69), point(j + 1, -0.69), 0.93 + 0.15 * Math.sin(j * 5));
    for (const d of [-1, 1]) {
      straw.triangle(hay, point(j, d * 0.69), point(j + 1, d * 0.69), point(0, d * 0.69, 0), 1, 0.61);
      straw.quad(plank, point(j, d * 0.43, 0.713), point(j + 1, d * 0.43, 0.713), point(j + 1, d * 0.48, 0.713), point(j, d * 0.48, 0.713));
    }
  }
  return {
    guide: proto(scene, solid, guide, "guide", 217),
    tower: proto(scene, solid, tower, "tower", 485), billboard: proto(scene, solid, billboard(), "billboard", 287),
    drums: proto(scene, solid, drums, "drums", 139), bales: proto(scene, solid, straw, "hay", 189),
    ...vergePlants(scene, foliage),
  };
}

function proto(scene: Scene, material: ShaderMaterial, g: SceneryMesh, name: string, maxDistance: number) {
  const mesh = g.mesh(scene, name + ".proto", material);
  mesh.isVisible = false;
  mesh.addLODLevel(maxDistance, null);
  return mesh;
}

/** A broken stretch of brambles, with dark roots buried in the bank.
 * Neighbouring clumps share one silhouette beyond the leafy LOD. */
export function brambles(scene: Scene, foliage: ShaderMaterial) {
  const near = new SceneryMesh(), far = new SceneryMesh();
  for (let i = 0; i < 5; i++) {
    const x = .39*Math.sin(i*2.14), z = (i-2)*.71;
    const r = .58 + .167*Math.sin(i*3.63), h = .67 + .24*Math.cos(i*1.77+2);
    const warm = .51 + .47*Math.sin(i*2.33+.7);
    const leaf: Tint = [.172+.143*warm, .338+.119*warm, .131+.053*warm];
    const point = (angle: number, spread: number, rise: number): Vertex => {
      const reach = r*spread*(1+.109*Math.cos(angle*3+i));
      return [x+reach*Math.cos(angle), h*(rise+.105*Math.sin(angle*2+i)), z+reach*Math.sin(angle)];
    };
    near.surface(leaf,5,4,(j,k) => point(j*2*Math.PI/5+i+(k%2)*.33,
      [.72,1,.92,.57,.01][k],[-.64,.19,.61,.885,1.04][k]), (_,k) => .44+.204*k);
    if (i%2 === 0) far.surface(leaf,4,2,(j,k) => {
      const [u,v,w] = point(j*Math.PI/2+i+.35*k,[.8,1.18,.24][k],[-.64,.38,1.01][k]);
      return [u,v,.87*z+1.35*(w-z)];
    }, (_,k) => .41+.4*k);
  }
  const mesh = proto(scene,foliage,near,"bramble",151);
  const small = far.mesh(scene,"bramble.far",foliage);
  small.isVisible = false;
  small.parent = mesh;
  mesh.addLODLevel(39,small);
  return mesh;
}

/** Tall riverside grasses. Staggered fans taper towards the ends of the
 * patch. A few upright blades carry bent, sun-bleached seed heads. */
export function meadowGrass(scene: Scene, material: ShaderMaterial) {
  const grass = new SceneryMesh(), distant = new SceneryMesh();
  for (let i = 0; i < 30; i++) {
    const angle = i*2.4, radius = Math.sqrt(i/29);
    const z = 2.35*radius*Math.sin(angle)+.04;
    const x = .92*radius*Math.cos(angle)+.13*Math.sin(2.55*z)+.063;
    const h = (.72+.107*Math.sin(i*4.61))*(1-.22*radius*radius);
    const gold = .5+.5*Math.cos(i*4.19+z);
    const leaf: Tint = [.296+.17*gold, .452+.072*gold, .173+.042*gold];
    for (let j = 0; j < 5; j++) {
      const stem = j === 0 && i%3 === 0;
      const a = i*1.63+j*2.4, c = Math.cos(a), s = Math.sin(a);
      const u = x+.096*c, v = z+.096*s;
      const w = stem ? .036 : .054+.014*Math.cos(j+i);
      const reach = stem ? .088 : .24+.114*Math.sin(a*3.4);
      const y = h*(stem ? 1.06 : .81+.15*Math.cos(a*2.3));
      const tip: Vertex = [u+reach*c+.046,y,v+reach*s];
      grass.triangle(leaf,[u-w*s,-.124,v+w*c],[u+w*s,-.124,v-w*c],tip,.52,1.28);
      // Keep every tuft in place, using two broader blades past the near band.
      if (j === 1 || j === 3) {
        distant.triangle(leaf,[u-.14*s,-.124,v+.14*c],[u+.14*s,-.124,v-.14*c],tip,.52,1.28);
      }
      if (stem) {
        const plume: Tint = [.809,.736,.446];
        const point = (d: number, rise: number, width: number): Vertex =>
          [tip[0]+d*c-width*s, y+rise, tip[2]+d*s+width*c];
        const crest = point(.089,.051,.014), low = point(.097,-.012,-.019);
        grass.triangle(plume,tip,low,crest,.83,1.16);
        grass.triangle(plume,crest,low,point(.193,-.067,.005),1.04,1.19);
        grass.triangle(plume,tip,point(.061,.014,.048),point(.134,-.09,.067),.88,1.1);
      }
    }
  }
  const mesh = proto(scene,material,grass,"meadow-grass",82);
  const small = distant.mesh(scene,"meadow-grass.far",material);
  small.isVisible = false;
  small.parent = mesh;
  mesh.addLODLevel(34,small);
  return mesh;
}

/** The county's roadside needs just the low vegetation, without the
 * equipment and sign meshes used on the other tracks. */
export function vergePlants(scene: Scene, foliage: ShaderMaterial) {
  const flowers = proto(scene,foliage,wildflowers(true),"wildflowers",82);
  const simple = wildflowers(false).mesh(scene,"wildflowers.far",foliage);
  simple.isVisible = false;
  simple.parent = flowers;
  flowers.addLODLevel(19,simple);
  // Narrow irregular ribbons for the flat metre immediately beyond the
  // shoulder. Keep the bases below the sampled grade between triangles.
  const tufts = new SceneryMesh();
  for (let i = 0; i < 49; i++) {
    const z = 2.87*Math.sin(i*4.19), x = .56*Math.cos(i*2.4)+.063*Math.sin(z*2.3);
    const h = (.247+.101*Math.sin(5*x+z*1.72)+.083*Math.sin(i*.97))*(1-.049*z*z);
    const leaf: Tint = i%3 ? [.387,.462,.201] : [.593,.547,.269];
    for (let j=0; j<3; j++) {
      const c = Math.cos(i+j*2.4), s = Math.sin(i+j*2.4);
      const u = x+.064*c, v = z+.079*s, top: Vertex = [u+.093*c,h*(1+.29*s),v+.158*s];
      tufts.triangle(leaf,[u-.037*s,-.078,v+.037*c],[u+.037*s,-.078,v-.037*c],top,.52,1.27);
      if (j===1 && i%6===0) {
        tufts.triangle([.934,.801,.514],[top[0]-.017,top[1]-.015,top[2]],
          [top[0]+.017,top[1]-.015,top[2]],[top[0]+.017,top[1]+.096,top[2]+.02]);
      }
    }
  }
  return {
    flowers,
    tufts: proto(scene, foliage, tufts, "verge-tufts", 68),
  };
}

/** A small stand of field daisies. The same heads, heights and lean
 * survive the change to the distant mesh. */
function wildflowers(close: boolean) {
  const g = new SceneryMesh();
  for (let i=1; i<=72; i++) {
    const angle = i*2.39, radius = Math.sqrt(i);
    const x = .204*radius*Math.cos(angle) + .18*Math.sin(i*3.52);
    const z = .131*radius*Math.sin(angle) + .194*Math.cos(4*x);
    const h = (.316+.138*Math.sin(i*4.13))*(1.253-.01*i+.22*Math.cos(x*5-z));
    const leaf: Tint = i%4 ? [.287,.431,.169] : [.462,.537,.237];
    const tip: Vertex = [x+.064,h,z+.017];
    for (let j=0;j<(close ? 5 : 3);j++) {
      const a = angle+j*2.4, s = Math.sin(a), c = Math.cos(a);
      const w = close ? .014 : .026;
      const rise = h*(.63+.23*Math.sin(i+j*3.51));
      const top: Vertex = [x+.16*c,rise,z+.16*s];
      const base: Vertex = [x,-.08,z];
      const u: Vertex = [x+.056*c-w*s,rise*.8,z+.056*s+w*c];
      const v: Vertex = [x+.056*c+w*s,rise*.8,z+.056*s-w*c];
      g.triangle(leaf,base,u,v,.69,.98);
      g.triangle(leaf,v,u,top,.98,1.23);
    }
    if ((i%3 && i%11) || h<.154) continue;
    const petal: Tint = i%11===0 ? [.904,.535,.62,Finish.cloth]
      : i%2 ? [1,.82,.382,Finish.cloth] : [.98,.97,.9,Finish.cloth];
    const c = Math.cos(angle), s = Math.sin(angle);
    const center: Tint = [.944,.613,.109,Finish.cloth];
    const r = .048+.013*Math.cos(i*2.81);
    const tilt = .42+.35*Math.sin(i*.735);
    const point = (a:number, reach:number, width:number, lift:number): Vertex => {
      const dx = r*(Math.cos(a)*reach-Math.sin(a)*width);
      const dz = r*(Math.sin(a)*reach+Math.cos(a)*width);
      return [tip[0]+dx,h+r*lift+tilt*(c*dz-s*dx),tip[2]+dz];
    };
    if (close) {
      g.beam(leaf,[x,-.057,z],tip,.006);
      const rim = (j:number) => point(angle+j*Math.PI/5,.28,0,.11);
      for (let j=0;j<10;j++) {
        const a = angle+(j+.5)*Math.PI/5;
        const lift = .33+.13*Math.cos(i*2.3+j*4.1);
        const l = point(a,.79,-.207,lift);
        const v = point(a,.79,.207,lift);
        g.quad(petal,rim(j),l,v,rim(j+1),.96+.071*Math.cos(a));
        g.triangle(petal,l,v,point(a,1,0,lift+.015),.992,1.07);
        g.triangle(center,rim(j),rim(j+1),point(a,0,0,.24),.85,1.2);
      }
    } else {
      g.triangle(leaf,[x-.011,-.037,z],[x+.011,-.037,z],tip,.59,1.07);
      for (let j=0;j<5;j++) {
        const a = j*Math.PI*.4;
        g.triangle(petal,point(a,.89,0,.31),point(a+Math.PI*.4,.89,0,.31),tip,1.02,.72);
      }
    }
  }
  return g;
}
