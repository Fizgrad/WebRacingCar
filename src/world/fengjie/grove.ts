import { Mesh, VertexData, type Scene, type ShaderMaterial } from "../../babylon";
import type { Tint } from "../sceneryMesh";

// Bake a handful of one-metre silhouettes once, then rotate and resize them
// when streaming. Trunks and crowns share a single draw per tile.
const palette: Tint[] = [
  [.226, .404, .202], [.302, .445, .186], [.161, .328, .212], [.224, .404, .202], [.235, .391, .132],
  [.199, .354, .164], [.147, .293, .197], [.264, .395, .154], [.192, .354, .211], [.291, .442, .181],
  [.206, .365, .201], [.195, .349, .143], [.365,.442,.168],
];
export const windbreakTree = 8;
export const riverTree = 10;
export const bankScrub = 11;
export const riverGrass = 12;
export const orchardTree = 4;
export function crownRadius(type: number) {
  if (type===2 || type===3 || type===9) return type===2 ? .551 : .614;
  if (type===windbreakTree) return .393;
  return type===orchardTree ? .545 : .427;
}
const trunk: Tint = [.278, .196, .139];
type TreeVertex = [x: number, y: number, z: number, nx: number, ny: number, nz: number,
  red: number, green: number, blue: number, u: number, v: number, layer: number];
const tau = 2 * Math.PI;

function shape(type: number, lod: number, variant: number, tier: number) {
  const bush = type === bankScrub || (type >= 5 && type < windbreakTree);
  const width = (bush ? .8 : crownRadius(type)) * (.956 + .057*variant);
  const leaf = palette[type];
  const vertices: TreeVertex[] = [], indices: number[] = [];
  // 0 survives every tile swap. 1 is the middle canopy and 2 the
  // close shoots. Keep each triangle in one layer, even on the trunk.
  let layer = 0;
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number,
    shade: number, tint = leaf, u = -1, v = -1) => {
    vertices.push([x,y,z,nx,ny,nz,tint[0]*shade,tint[1]*shade,tint[2]*shade,u,v,layer]);
    return vertices.length-1;
  };

  const phase = variant*2.4;
  if (type===riverGrass) {
    // A fan of leaves with darker folded bases. The first few blades
    // silhouette the tussock from afar. Add seed stems only in reach.
    const counts = tier===2 ? [6,15,33] : tier===1 ? [3,5,7] : [2,3,4];
    for (let i=0;i<counts[2-lod];i++) {
      layer = i<counts[0] ? 0 : i<counts[1] ? 1 : 2;
      const turn = i*2.4+phase;
      const u = Math.sin(turn), v = Math.cos(turn);
      const x = .57*Math.sin(3.16*turn), z = .19*Math.cos(.61*turn);
      const h = .71+.22*Math.cos(i*3.78);
      const radius = (tier===2 ? .076 : .135)-.014*layer;
      const a = vertex(x-radius*v,-.22,z+radius*u,u,.24,v,.46);
      const b = vertex(x+radius*v,-.22,z-radius*u,u,.24,v,.54);
      if (tier<2) {
        const tip = vertex(x+.389*u,h,z+.389*v,u,.81,v,1.21);
        indices.push(a,b,tip);
        continue;
      }
      const c = vertex(x+.126*u-radius*v*.73,h*.57,z+.126*v+radius*u*.73,u,.54,v,.91);
      const d = vertex(x+.126*u+radius*v*.73,h*.57,z+.126*v-radius*u*.73,u,.54,v,.99);
      const tip = vertex(x+.397*u,h,z+.397*v,u,.81,v,1.21);
      indices.push(a,b,c,b,d,c,c,d,tip);
      if (layer>0 && i%4===0) {
        const straw: Tint = [.749,.652,.401];
        const k = vertex(x+.157*u,h+.05,z+.157*v,u,.48,v,.83,straw);
        const l = vertex(x+.157*u+.046*v,h+.05,z+.157*v-.046*u,u,.48,v,1.,straw);
        const m = vertex(x+.23*u,h+.28,z+.23*v,u,.51,v,1.27,straw);
        indices.push(c,d,k,k,l,m);
      }
    }
    return { vertices, indices };
  }
  if (!bush) {
    const stem = vertex(.018,.631,.012,.376,.911,.171,.854,trunk);
    const sides = tier===2 ? 6 : 3;
    for (let i=0; i<sides; i++) {
      const a = i*tau/sides, s = Math.sin(a), c = Math.cos(a);
      const radius = type===riverTree ? .056 : .033;
      vertex(s*radius,-.21,c*radius,s,0,c,.68,trunk);
      indices.push(1+i,1+(i+1)%sides,stem);
    }
  }

  function forks() {
    if (tier<2) {
      for (const side of [-1,1]) {
        const a = vertex(-.03,.16,0,0,.35,1,.66,trunk);
        const b = vertex(.03,.16,0,0,.35,1,.77,trunk);
        const tip = vertex(side*width*.65,.51,side*.12,0,.35,1,.81,trunk);
        indices.push(a,b,tip);
      }
      return;
    }
    // The central stem is shared with the far tree. Add a tapered
    // collar and a curved fork, rooted inside that same stem.
    const ring = (x: number,y: number,z: number,r: number) => {
      const start = vertices.length;
      for (let i=0;i<5;i++) {
        const a = phase+i*tau/5, s = Math.sin(a), c = Math.cos(a);
        vertex(x+r*s,y,z+r*c,s,.14,c,.67+.11*Math.cos(a*2),trunk);
      }
      return start;
    };
    const connect = (a: number,b: number) => {
      for (let i=0;i<5;i++) {
        const j = (i+1)%5;
        indices.push(a+i,a+j,b+i, a+j,b+j,b+i);
      }
    };
    for (let i=0;i<4;i++) {
      const a = phase+i*2.4, y = .173+.061*i;
      const x = .018*(y+.21)/.841, z = .012*(y+.21)/.841;
      const split = ring(x,y,z,.022-.003*i);
      const bend = ring(x+width*.22*Math.sin(a-.17),y+.14,z+width*.22*Math.cos(a-.17),.011);
      connect(split,bend);
      connect(bend,ring(width*.62*Math.sin(a),y+.23,width*.62*Math.cos(a),.004));
    }
  }

  // Fixed, inclined branches instead of camera-facing billboards. Retain the
  // main fork and a broad pitched crown when seen from across the valley.
  function bough(i: number, angle: number, radius: number, bottom: number, top: number,
    lean: number, offset: number, cap = false) {
    const s = Math.sin(angle), c = Math.cos(angle);
    const tile = (variant+i+type)%4;
    const k = vertices.length;
    for (const up of [0,1]) for (const side of [-1,1]) {
      const along = radius*side, across = offset + lean*(up-.5);
      const x = c*along + s*across, z = c*across - s*along;
      const y = (cap ? bottom+.092*Math.sin(side+variant+up) : up ? top : bottom) + side*.024;
      const slope = cap ? .18 : (up ? .92 : -.43);
      const shade = cap ? .73 : .61+.59*up;
      vertex(x,y,z,x/width,slope,z/width,shade,leaf,
        ((tile&1)+.5+.49*side)*.5, ((tile>>1)+.01+.98*up)*.5);
    }
    if (cap) {
      // Fold the upper spray over the fork. A flat lid would turn into
      // a horizontal line when seen edge-on from the road.
      const peak = vertex(.046,top,-.032,0,1,0,1.22,leaf,(tile%2+.5)*.5,((tile>>1)+.5)*.5);
      indices.push(k,k+1,peak, k+1,k+3,peak, k+3,k+2,peak, k+2,k,peak);
    } else if (tier===2) {
      // A convex centre gives the branch depth when viewed edge-on.
      // Keep all corners at the original extents for the distant LOD.
      const depth = offset + Math.sign(offset || 1)*radius*.43;
      const x = s*depth, z = c*depth;
      const peak = vertex(x,bottom+(top-bottom)*.55,z,x/width,.21,z/width,1.03,
        leaf,(tile%2+.5)*.5,((tile>>1)+.5)*.5);
      indices.push(k,k+1,peak, k+1,k+3,peak, k+3,k+2,peak, k+2,k,peak);
    } else {
      indices.push(k,k+1,k+2, k+2,k+1,k+3);
    }
  }

  if (type === bankScrub) {
    // A low, uneven skirt along the contour and shorter sprays cascading
    // downhill. Their roots sit behind the cut face, not on a shelf.
    bough(0,.04,1.36,-.43,.98,.25,-.09);
    bough(1,.26,1.12,-.52,.57,.59,-.48);
    bough(2,-.61,.94,-.35,.79,-.69,-.22);
    if (!lod) {
      layer = 2;
      bough(3,1.31,.76,-.41,.69,.42,.53);
      bough(4,1.62,.89,-.35,.88,-.47,-.53);
    }
    return { vertices, indices };
  }

  const base = bush ? -.26 : type===windbreakTree ? .23 : .156;
  const layered = tier===2 && !bush;
  const r = width*(layered ? .954 : 1.206);
  bough(0,phase,r,base,1.06,.61*width,0);
  bough(1,phase+1.54,r*.968,base+.04,1.02,-.58*width,.055);
  if (!bush) bough(2,phase+.67,r,.38,1,r*1.98,0,true);

  function sprays(start: number, end: number, fine = false) {
    for (let j=start;j<end;j++) {
      const angle = phase+.41+j*2.4+(layered ? .34*Math.sin(j*2.8+type) : 0);
      const t = .5+.5*Math.sin(j*4.2+type);
      if (layered) {
        const spread = width*(.858-.29*t+.083*Math.sin(angle+type));
        const bottom = base+.049+.448*t;
        const top = Math.min(1.05,bottom+.24+.127*Math.cos(angle)**2);
        if (fine) {
          bough(j+6,angle-.19,width*.221,bottom+.04,top-.048,-.226*width,spread+.132*width);
          bough(j+7,angle+.21,width*.193,bottom-.022,bottom+.133,.176*width,spread+.054*width);
        } else bough(j+5,angle,width*(.36+.15*t),bottom,top,-.29*width,spread);
      } else {
        bough(j+5,angle,width*(.53+.14*t),base+.056+.21*t,.72+.23*t,
          width*(.19-.33*t),width*(.55+.11*Math.sin(angle)));
      }
    }
  }

  // A coarser model is an exact prefix of the finer mesh. The shader
  // has already clipped the extra shoots when streaming drops a layer.
  if (tier===2) sprays(0,bush ? 1 : 5);
  if (lod<2) {
    layer = 1;
    if (!bush) bough(3,phase+2.34,r*.89,base-.037,.865,.43*width,-.34*width);
    if (tier===2) sprays(bush ? 1 : 5,bush ? 4 : 14);
  }
  if (!lod) {
    layer = 2;
    if (!bush) forks();
    if (type===windbreakTree || type===riverTree) {
      bough(4,phase+.73,r*.74,base,.732,-.24*width,.49*width);
    }
    if (tier===2) {
      sprays(bush ? 4 : 14,bush ? 5 : 22);
      if (!bush) sprays(0,22,true);
    } else if (tier===1) sprays(0,2);
    if (type === orchardTree && tier === 2) {
      // Small groups of navel oranges hang low on the outside of the
      // orchard canopy. Tangent leaves shelter the tops of the fruit.
      const citrus: Tint = [.99,.519,.088];
      for (let i=0; i<9; i++) {
        const a = phase+i*2.4, s = Math.sin(a), c = Math.cos(a);
        const x = width*.86*s, z = width*.86*c, y = .49+.15*Math.cos(2*a);
        const top = vertex(x,y+.024,z,0,1,0,1.34,citrus);
        const foot = vertex(x,y-.024,z,0,-1,0,.64,citrus);
        for (let j=0;j<4;j++) {
          const u = Math.sin(a+j*tau/4), v = Math.cos(a+j*tau/4);
          const k = vertex(x+.023*u,y,z+.023*v,u,.08,v,1.16,citrus);
          const next = j===3 ? k-3 : k+1;
          indices.push(k,next,top, k,next,foot);
        }
      }
    }
  }
  return { vertices, indices };
}

type Tree = ReturnType<typeof shape>;

export function forestShapes(tier = 0) {
  return [0,1,2].map(lod => palette.map((_, type) =>
    [0,1,2].map(variant => shape(type, lod, variant,tier))));
}

interface Plant {
  x: number; y: number; z: number; h: number; angle: number; tree: Tree; grade: number;
}

/** Write straight into the final buffers. Per-tree CPU work is a rotation
 * and translation, with no per-vertex allocation or normal recalculation. */
export class Grove {
  private readonly plants: Plant[] = [];
  private size = 0;
  private count = 0;

  constructor(private readonly shapes: Tree[][]) {}

  plant(x: number, y: number, z: number, h: number, type: number, angle: number, grade = 0) {
    const styles = this.shapes[type];
    const tree = styles[Math.floor(Math.abs(angle)*styles.length/tau)%styles.length];
    this.size += tree.vertices.length;
    this.count += tree.indices.length;
    this.plants.push({ x,y,z,h,angle,tree,grade });
  }

  mesh(scene: Scene, material: ShaderMaterial) {
    if (!this.size) return;
    const data = new VertexData();
    const positions = data.positions = new Float32Array(this.size*3);
    const normals = data.normals = new Float32Array(this.size*3);
    const colors = data.colors = new Float32Array(this.size*4);
    const uvs = data.uvs = new Float32Array(this.size*2);
    const branch = data.uvs2 = new Float32Array(this.size*2);
    // All branches and the stem must cross an LOD boundary together.
    // Store the root in tile coordinates before rotating or bending foliage.
    const roots = data.uvs3 = new Float32Array(this.size*2);
    const indices = data.indices = this.size < 65536 ? new Uint16Array(this.count) : new Uint32Array(this.count);
    let n = 0, k = 0;
    for (const { x,y,z,h,angle,tree,grade } of this.plants) {
      const s = Math.sin(angle), c = Math.cos(angle), light = .99 + .126*Math.cos(5*angle);
      const warmth = .092*Math.sin(2.47*x+1.46*z);
      const red = light*(1+warmth), blue = light*(1-warmth);
      for (const i of tree.indices) indices[k++] = n+i;
      for (const a of tree.vertices) {
        positions[n*3] = x + h*(c*a[0] + s*a[2]);
        positions[n*3+1] = y + h*(a[1]+grade*a[2]);
        positions[n*3+2] = z + h*(c*a[2] - s*a[0]);
        normals[n*3] = c*a[3] + s*a[5];
        normals[n*3+1] = a[4];
        normals[n*3+2] = c*a[5] - s*a[3];
        colors[n*4] = red*a[6];
        colors[n*4+1] = light*a[7];
        colors[n*4+2] = blue*a[8];
        colors[n*4+3] = a[11];
        branch[n*2] = a[9];
        branch[n*2+1] = a[10];
        uvs[n*2] = y;
        uvs[n*2+1] = h;
        roots[n*2] = x;
        roots[n*2+1] = z;
        n++;
      }
    }
    const mesh = new Mesh("fengjie.grove",scene);
    data.applyToMesh(mesh);
    mesh.isPickable = false;
    mesh.material = material;
    return mesh;
  }
}
