import { RawTexture, type Scene } from "../babylon";

/** One seamless patch of earth, about 1.8 m across. RG encode the slope
 * of the topmost surface, B its height, A the exposed mineral and its
 * colour variation. The whole tile has one mip chain, shared by the
 * terrain and the unpaved strip of each road. */
export function soilPixels() {
  const size = 512, mask = size-1;
  const height = new Float32Array(size*size);
  const packed = new Uint8ClampedArray(4*size*size);
  const at = (x: number,z: number) => (x&mask)+(z&mask)*size;
  let state = 27981;
  const random = () => (state = (Math.imul(1664525,state)+1013904223)>>>0)/4294967296;

  // The finer octaves break up the tops of the crumbs, while shallow
  // depressions collect moisture between clusters of stones.
  for (let i=0;i<height.length;i++) height[i] = .244+.108*random();
  for (const [stride,scale] of [[32,.134],[8,.086],[4,.072],[2,.065]]) {
    const corners = new Float32Array(size*size/(stride*stride));
    for (let i=0;i<corners.length;i++) corners[i] = scale*(random()-.5);
    const side = size/stride;
    for (let z=0;z<size;z++) {
      const v = (z%stride)/stride;
      const row = Math.floor(z/stride)*side, next = (row+side)%corners.length;
      for (let x=0;x<size;x++) {
        const u = (x%stride)/stride;
        const a = Math.floor(x/stride), b = (a+1)%side;
        height[x+z*size] += (1-v)*((1-u)*corners[row+a]+u*corners[row+b])
          + v*((1-u)*corners[next+a]+u*corners[next+b]);
      }
    }
  }
  // Split shale has flat, tipped faces and two or three chipped edges.
  // Work in toroidal coordinates so even a large stone can cross a tile.
  for (let i=0;i<6100;i++) {
    const x = size*random(), z = size*random();
    const a = random()*Math.PI, c = Math.cos(a), s = Math.sin(a);
    const r = 1.2+random()**3*(i<320 ? 13 : 4.8);
    const w = r*(.41+.56*random());
    const base = height[at(Math.round(x),Math.round(z))];
    const lift = Math.min(.83,base+.12+.019*r+.16*random());
    const tilt = .174*(random()-.5), chip = .57+.62*random();
    const tone = 83+172*random();
    for (let j=Math.ceil(z-r);j<=z+r;j++) for (let k=Math.ceil(x-r);k<=x+r;k++) {
      const u = ((k-x)*c+(j-z)*s)/r, v = ((j-z)*c-(k-x)*s)/w;
      const rim = Math.max(Math.abs(u),Math.abs(v),Math.abs(.87*u+.58*v),Math.abs(v-.48*u)*chip);
      if (rim>1) continue;
      const h = lift+u*tilt+.023*(random()-.5)-.08*rim*rim-.69*Math.max(0,rim-.69);
      const p = at(k,j);
      if (h<=height[p]) continue;
      height[p] = h;
      packed[4*p+3] = tone*(1-.41*rim**4);
    }
  }
  for (let z=0;z<size;z++) for (let x=0;x<size;x++) {
    const i = at(x,z);
    packed[4*i] = 128+267*(height[at(x-1,z)]-height[at(x+1,z)]);
    packed[4*i+1] = 128+267*(height[at(x,z-1)]-height[at(x,z+1)]);
    packed[4*i+2] = 255*height[i];
  }
  return {size,pixels:new Uint8Array(packed.buffer)};
}

export function soilTexture(scene: Scene) {
  const {size,pixels} = soilPixels();
  const tile = RawTexture.CreateRGBATexture(pixels,size,size,scene,true,false);
  tile.name = "fengjie.soil";
  tile.wrapU = tile.wrapV = RawTexture.WRAP_ADDRESSMODE;
  tile.anisotropicFilteringLevel = 8;
  return tile;
}
