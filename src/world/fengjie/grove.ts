import { Mesh, VertexData, type Scene, type ShaderMaterial } from "../../babylon";
import type { Tint } from "../sceneryMesh";

// Bake a handful of one-metre silhouettes once, then rotate and resize them
// when streaming. Trunks and crowns share a single draw per tile.
const palette: Tint[] = [
  [.226, .404, .202], [.302, .445, .186], [.161, .328, .212], [.224, .404, .202], [.235, .391, .132],
  [.199, .354, .164], [.147, .293, .197], [.264, .395, .154], [.192, .354, .211], [.291, .442, .181],
  [.206, .365, .201], [.195, .349, .143],
];
export const windbreakTree = 8;
export const riverTree = 10;
export const bankScrub = 11;
export const orchardTree = 4;
export function crownRadius(type: number) {
  if (type===2 || type===3 || type===9) return type===2 ? .551 : .614;
  if (type===windbreakTree) return .393;
  return type===orchardTree ? .545 : .427;
}
const trunk: Tint = [.278, .196, .139];
type TreeVertex = [x: number, y: number, z: number, nx: number, ny: number, nz: number,
  red: number, green: number, blue: number, u: number, v: number];
const tau = 2 * Math.PI;

function shape(type: number, lod: number, variant: number, tier: number) {
  const bush = type === bankScrub || (type >= 5 && type < windbreakTree);
  const width = (bush ? .8 : crownRadius(type)) * (.956 + .057*variant);
  const leaf = palette[type];
  const vertices: TreeVertex[] = [], indices: number[] = [];
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number,
    shade: number, tint = leaf, u = -1, v = -1) => {
    vertices.push([x,y,z,nx,ny,nz,tint[0]*shade,tint[1]*shade,tint[2]*shade,u,v]);
    return vertices.length-1;
  };

  const phase = variant*2.4;
  if (!bush && tier === 2 && lod === 0) {
    // Taper three forks into the foliage, keeping the same buried root
    // and the same collider as the distant triangular trunk.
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
    let leader = ring(0,-.21,0,type === riverTree ? .055 : .037);
    for (let i=0;i<4;i++) {
      const a = phase+i*2.4, y = .173+.061*i;
      const x = .017*Math.sin(a), z = .011*Math.cos(a);
      const split = ring(x,y,z,.022-.003*i);
      connect(leader,split);
      leader = split;
      const bend = ring(x+width*.22*Math.sin(a-.17),y+.14,z+width*.22*Math.cos(a-.17),.011);
      connect(split,bend);
      connect(bend,ring(width*.62*Math.sin(a),y+.23,width*.62*Math.cos(a),.004));
    }
    connect(leader,ring(.036,.76,.046,.005));
  } else if (!bush) {
    const stem = vertex(.018,.631,.012,.376,.911,.171,.854,trunk);
    for (let i=0; i<3; i++) {
      const a = i*tau/3, s = Math.sin(a), c = Math.cos(a);
      const radius = type===riverTree ? .056 : .033;
      vertex(s*radius,-.21,c*radius,s,0,c,.68,trunk);
      indices.push(1+i,1+(i+1)%3,stem);
    }
    if (!lod) {
      for (const side of [-1,1]) {
        const a = vertex(-.03,.16,0,0,.35,1,.66,trunk);
        const b = vertex(.03,.16,0,0,.35,1,.77,trunk);
        const tip = vertex(side*width*.65,.51,side*.12,0,.35,1,.81,trunk);
        indices.push(a,b,tip);
      }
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
    } else if (tier===2 && lod<2) {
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
      bough(3,1.31,.76,-.41,.69,.42,.53);
      bough(4,1.62,.89,-.35,.88,-.47,-.53);
    }
    return { vertices, indices };
  }

  const base = bush ? -.26 : type===windbreakTree ? .23 : .156;
  const layered = tier===2 && lod<2 && !bush;
  const r = width*(layered ? .825 : 1.206);
  bough(0,phase,r,base,1.06,.61*width,0);
  bough(1,phase+1.54,r*.968,base+.04,1.02,-.58*width,.055);
  if (!bush) bough(2,phase+.67,r,.38,1,r*1.98,0,true);
  if (!bush && lod < 2) {
    bough(3,phase+2.34,r*.89,base-.037,.865,.43*width,-.34*width);
    if (!lod && (type===windbreakTree || type===riverTree)) {
      bough(4,phase+.73,r*.74,base,.732,-.24*width,.49*width);
    }
  }
  if (tier > 0 && (lod === 0 || tier === 2 && lod === 1)) {
    // Overlapping side sprays close the dark gaps beneath the pitched
    // crown. Each higher setting keeps the first two at identical angles.
    const count = layered ? (lod ? 14 : 22) : tier === 2 ? (lod ? 4 : 5) : 2;
    for (let j=0;j<count;j++) {
      const angle = phase+.41+j*2.4+(layered ? .34*Math.sin(j*2.8+type) : 0);
      const t = .5+.5*Math.sin(j*4.2+type);
      if (layered) {
        // The crown fans out into irregular shelves. Shorter outer twigs
        // interrupt the skyline without enlarging the canopy envelope.
        const spread = width*(.858-.29*t+.083*Math.sin(angle+type));
        const bottom = base+.049+.448*t;
        const top = Math.min(1.05,bottom+.24+.127*Math.cos(angle)**2);
        bough(j+5,angle,width*(.36+.15*t),bottom,top,-.29*width,spread);
        if (!lod) {
          bough(j+6,angle-.19,width*.221,bottom+.04,top-.048,-.226*width,spread+.132*width);
          bough(j+7,angle+.21,width*.193,bottom-.022,bottom+.133,.176*width,spread+.054*width);
        }
      } else {
        bough(j+5,angle,width*(.53+.14*t),base+.056+.21*t,.72+.23*t,
          width*(.19-.33*t),width*(.55+.11*Math.sin(angle)));
      }
    }
    if (type === orchardTree && tier === 2 && !lod) {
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
  return [0,1,2,3].map(lod => palette.map((_, type) =>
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

  constructor(private readonly shapes: Tree[][], private readonly sparse: Tree[][]) {}

  plant(x: number, y: number, z: number, h: number, type: number, angle: number, sparse = false, grade = 0) {
    const styles = (sparse ? this.sparse : this.shapes)[type];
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
        colors[n*4+3] = 1;
        branch[n*2] = a[9];
        branch[n*2+1] = a[10];
        uvs[n*2] = y;
        uvs[n*2+1] = h;
        n++;
      }
    }
    const mesh = new Mesh("fengjie.grove",scene);
    data.applyToMesh(mesh);
    mesh.isPickable = false;
    mesh.alphaIndex = -15;
    mesh.material = material;
    return mesh;
  }
}
