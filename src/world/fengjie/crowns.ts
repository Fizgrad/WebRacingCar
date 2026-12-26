import { RawTexture, type Scene } from "../../babylon";
import { random } from "../county/palette";

/** Four silhouettes in one small, mipmapped texture. Each bough carries
 * overlapping sprays. Bake the slopes and lightness, not the sun direction,
 * so they can share the lighting of the rest of the hill. */
export function crownPixels() {
  const side = 128, size = 2*side;
  const pixels = new Uint8ClampedArray(size*size*4);
  const depth = new Float32Array(size*size);
  const rng = random(500236);
  for (let tile = 0; tile < 4; tile++) {
    const x0 = side*(tile%2), y0 = side*(tile>>1);
    const spray = (cx: number, cy: number, z: number, r: number, shade: number) => {
      const aspect = .73 + .34*rng();
      const rx = r*aspect;
      for (let y = Math.max(0,Math.floor(cy-r)); y <= cy+r && y < side; y++) {
        for (let x = Math.max(0,Math.floor(cx-rx)); x <= cx+rx && x < side; x++) {
          const u = (x-cx)/rx, v = (y-cy)/r;
          const s = 1-u*u-v*v;
          if (s < 0) continue;
          const h = z + r*Math.sqrt(s);
          const i = x+x0 + (y+y0)*size;
          if (depth[i] > h) continue;
          depth[i] = h;
          const tone = shade + .18*v + .1*s + .15*rng();
          const k = 4*i;
          pixels[k] = 128+114*u;
          pixels[k+1] = 128+114*v;
          pixels[k+2] = Math.round(8*tone)*20;
          pixels[k+3] = 255;
        }
      }
    };
    for (let i=0; i<26; i++) {
      const angle = 2.4*i+.42*rng();
      const t = Math.sqrt(i/26);
      const x = 64 + (38+5*rng())*t*Math.cos(angle);
      const y = 64 + (37+5*rng())*t*Math.sin(angle);
      const z = 27-20*t*t + 12*rng();
      const r = 19-6*t+4*rng(), shade = .55+.28*rng();
      spray(x,y,z,r,shade);
      for (let j=0; j<16; j++) {
        const a = j*2.4+angle, d = r*(.47+.71*rng());
        spray(x+d*Math.cos(a), y+d*Math.sin(a), z+r-.65*d, r*(.15+.32*rng()), shade+.16*rng());
      }
    }
  }
  return { pixels, size };
}

export function crownAtlas(scene: Scene) {
  const { pixels, size } = crownPixels();
  const atlas = RawTexture.CreateRGBATexture(new Uint8Array(pixels.buffer),size,size,scene,true,false);
  atlas.name = "fengjie.branches";
  return atlas;
}
