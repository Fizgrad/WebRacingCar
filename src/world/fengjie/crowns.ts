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

/** A single compound spray viewed face on. Pack the leaf folds in RG,
 * brightness in B and coverage in A so distant mips average the gaps. */
export function leafSpray(scene: Scene) {
  const existing = scene.getTextureByName("fengjie.leafSpray");
  if (existing) return existing;
  const size = 256, rng = random(39279);
  const pixels = new Uint8ClampedArray(size*size*4);
  for (let i=0;i<211;i++) {
    const angle = 2.4*i+.37*rng(), d = 95*Math.sqrt(1-i/211);
    const x = 128+d*Math.cos(angle), y = 128+d*Math.sin(angle);
    const dir = angle+1.6*rng()-.8, brightness = 80+93*rng()+.21*y;
    for (let j=0;j<11;j++) {
      const length = 5+5*rng(), a = dir+(j%2 ? 1 : -1)*(.39+.92*rng());
      const s = Math.sin(a), c = Math.cos(a);
      const cx = x+(j-4)*2.7*Math.cos(dir)+c*length, cy = y+(j-4)*2.7*Math.sin(dir)+s*length;
      for (let v=Math.ceil(cy-length);v<=cy+length;v++) {
        for (let u=Math.ceil(cx-length);u<=cx+length;u++) {
          const t = ((u-cx)*c+(v-cy)*s)/length, w = ((v-cy)*c-(u-cx)*s)/length;
          if (Math.abs(w)>.427*(1-t*t) || u<1 || u>=size-1 || v<1 || v>=size-1) continue;
          const k = (u+v*size)*4;
          const fold = w<0 ? -74 : 74;
          pixels[k] = 128-s*fold;
          pixels[k+1] = 128+c*fold;
          pixels[k+2] = brightness+29*t-48*Math.abs(w)+(Math.abs(w)<.052 ? 20 : 0);
          pixels[k+3] = 255;
        }
      }
    }
  }
  const texture = RawTexture.CreateRGBATexture(new Uint8Array(pixels.buffer),size,size,scene,true,false);
  texture.name = "fengjie.leafSpray";
  // Each quadrant of the branch atlas uses one full spray. The sampler
  // repeats across atlas cells without introducing discontinuous UV derivatives.
  texture.wrapU = texture.wrapV = RawTexture.WRAP_ADDRESSMODE;
  return texture;
}

/** A repeatable patch of folded, overlapping broad leaves for the verge.
 * R/G store the side of the central vein, B its brightness, A its age.
 * Mips average the folds back into a solid colour as branches recede. */
export function leafVeins(scene: Scene) {
  const existing = scene.getTextureByName("fengjie.leafVeins");
  if (existing) return existing;
  const side = 256;
  const pixels = new Uint8ClampedArray(side*side*4);
  const rng = random(49783);
  for (let i=0;i<pixels.length;i+=4) {
    pixels[i] = pixels[i+1] = 128;
    pixels[i+2] = 74;
  }
  for (let spray=0;spray<453;spray++) {
    const x = rng()*side, y = rng()*side, dir = rng()*Math.PI*2;
    for (let j=0;j<7;j++) {
      const along = j*2.38;
      const a = dir+(j%2 ? -1 : 1)*(.54+.91*rng());
      const s = Math.sin(a), c = Math.cos(a), length = 4+4.51*rng();
      const ox = x+along*Math.cos(dir)+length*c, oy = y+along*Math.sin(dir)+length*s;
      const tone = 88+59*rng()+j*7.6;
      for (let v=Math.ceil(oy-length);v<=oy+length;v++) {
        for (let u=Math.ceil(ox-length);u<=ox+length;u++) {
          const t = ((u-ox)*c+(v-oy)*s)/length;
          const w = ((v-oy)*c-(u-ox)*s)/length;
          if (Math.abs(w)>.42*(1-t*t)) continue;
          const i = ((u&255)+(v&255)*side)*4;
          const tilt = w<0 ? -66 : 66;
          pixels[i] = 128-s*tilt;
          pixels[i+1] = 128+c*tilt;
          pixels[i+2] = tone+(Math.abs(w)<.047 ? 27 : -19*Math.abs(w));
          pixels[i+3] = 74+23*j;
        }
      }
    }
  }
  const atlas = RawTexture.CreateRGBATexture(new Uint8Array(pixels.buffer),side,side,scene,true,false);
  atlas.name = "fengjie.leafVeins";
  atlas.wrapU = atlas.wrapV = RawTexture.WRAP_ADDRESSMODE;
  return atlas;
}
