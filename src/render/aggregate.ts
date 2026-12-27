import { RawTexture, type Scene } from "../babylon";

/** One metre of crushed aggregate. RG encode the slope across each chip,
 * B its reflected light, with deep pores between stones. A is independent
 * and read at a much larger scale for branching seams in the binder. */
export function aggregatePixels() {
  const size = 512, mask = size-1;
  const pixels = new Uint8ClampedArray(size*size*4);
  const height = new Float32Array(size*size);
  let seed = 511753;
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const index = (x:number,y:number) => (x & mask) + (y & mask)*size;
  for (let i=0; i<height.length; i++) {
    height[i] = .12*rand();
    pixels[i*4+2] = 46+74*rand();
  }
  // Irregular angular chips pressed into the surface. A stone can cross
  // either side of the tile, including its bevel and the neighbouring pore.
  for (let i=0; i<37000; i++) {
    const x = rand()*size, y = rand()*size, angle = rand()*Math.PI;
    const c = Math.cos(angle), s = Math.sin(angle);
    const r = 1.1+rand()**2*3.7, w = r*(.46+.52*rand());
    const lift = .22+.48*rand(), tilt = .27*rand()-.135;
    const tone = 91+81*rand()+56*rand()**5;
    for (let v=Math.ceil(y-r); v<=y+r; v++) for (let u=Math.ceil(x-r); u<=x+r; u++) {
      const a = ((u-x)*c+(v-y)*s)/r, b = ((v-y)*c-(u-x)*s)/w;
      const edge = Math.max(Math.abs(a),Math.abs(b),Math.abs(a+.73*b)*.81,Math.abs(b-.67*a)*.87);
      if (edge>1) continue;
      const k = index(u,v);
      const h = lift + a*tilt - Math.max(0,edge-.47)*.69;
      if (h < height[k]) continue;
      height[k] = h;
      pixels[4*k+2] = tone + (rand()-.5)*48 - 51*edge**3;
    }
  }
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const k = index(x,y);
    const l = height[index(x-1,y)], r = height[index(x+1,y)];
    const a = height[index(x,y-1)], b = height[index(x,y+1)];
    pixels[4*k] = 128+215*(l-r);
    pixels[4*k+1] = 128+215*(a-b);
    pixels[4*k+2] += 94*(height[k]-.25*(l+r+a+b));
  }

  // Open-ended fissures, with finer branches leaving the primary fracture.
  function split(x:number, y:number, angle:number, steps:number, width:number) {
    let heading = angle;
    for (let i=0; i<steps; i++) {
      if (i%6===0) heading = angle+.49*(heading-angle)+1.64*(rand()-.5);
      if (width>.87 && rand()<.017) {
        split(x,y,heading+(rand()>.5 ? 1 : -1)*.82,Math.floor(rand()*53+12),width*.54);
      }
      x += Math.cos(heading)+.54*(rand()-.5);
      y += Math.sin(heading)+.54*(rand()-.5);
      const radius = width*Math.min(1,(steps-i)/21,i/19)*(.83+.31*rand());
      for (let v=Math.ceil(y-radius-1); v<=y+radius+1; v++) {
        for (let u=Math.ceil(x-radius-1); u<=x+radius+1; u++) {
          const weight = Math.max(0,1-Math.hypot(u-x,v-y)/(radius+.71));
          const k = 4*index(u,v)+3;
          pixels[k] = Math.max(pixels[k],weight*255*Math.min(1,radius*1.28));
        }
      }
    }
  }
  for (let i=0; i<21; i++) split(rand()*size,rand()*size,rand()*6.28,48+rand()*197,.79+rand()*.73);
  return {size,pixels};
}

export function crushedStone(scene: Scene) {
  const {size,pixels} = aggregatePixels();
  const tile = RawTexture.CreateRGBATexture(new Uint8Array(pixels.buffer),size,size,scene,true,false);
  tile.name = "road.aggregate";
  tile.wrapU = tile.wrapV = RawTexture.WRAP_ADDRESSMODE;
  tile.anisotropicFilteringLevel = 8;
  return tile;
}
