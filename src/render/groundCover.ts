import { RawTexture, type Scene } from "../babylon";

/** Two metres of roots and fallen leaves. R is local shade, G is the
 * proportion of dry litter. BA carry the tiny folds for grazing light. */
export function groundCover(scene: Scene) {
  const previous = scene.getTextureByName("fengjie.groundCover");
  if (previous) return previous;
  const size = 512, mask = size-1;
  const pixels = new Uint8ClampedArray(size*size*4);
  let seed = 701152;
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for (let k=0; k<pixels.length; k+=4) {
    pixels[k] = 42+rand()*72;
    pixels[k+2] = pixels[k+3] = 128;
  }
  for (let i=0; i<4800; i++) {
    const x = rand()*size, y = rand()*size, a = rand()*6.283;
    const dry = i>4570;
    const h = 5+10*rand(), width = dry ? h*.32 : .67+1.37*rand();
    const blades = dry ? 1 : 5;
    for (let j=0; j<blades; j++) {
      const angle = a+(rand()-.5)*2.9;
      const c = Math.cos(angle), s = Math.sin(angle);
      const reach = h*(.79+.51*rand());
      const shade = 65+96*rand();
      for (let t=0; t<reach; t+=.69) {
        const l = t/reach;
        const radius = width*(dry ? 4*l*(1-l) : 1.-l*l);
        for (let w=-radius; w<=radius; w+=.65) {
          const u = w+.22*reach*l*l;
          const px = Math.round(x+c*t-s*u), py = Math.round(y+s*t+c*u);
          const k = 4*((px & mask)+(py & mask)*size);
          const flank = w<0 ? 1 : -1;
          pixels[k] = shade+71*l+18*flank;
          pixels[k+1] = dry ? 255 : 0;
          pixels[k+2] = 128-85*flank*s;
          pixels[k+3] = 128+85*flank*c;
        }
      }
    }
  }
  const tile = RawTexture.CreateRGBATexture(new Uint8Array(pixels.buffer),size,size,scene,true,false);
  tile.name = "fengjie.groundCover";
  tile.wrapU = tile.wrapV = RawTexture.WRAP_ADDRESSMODE;
  tile.anisotropicFilteringLevel = 8;
  return tile;
}

export const coverDetailGLSL = `
uniform sampler2D turfDetail;
vec3 undergrowth(vec3 base, vec2 p, float dist) {
  if (horizonLimits.z<1.5 || dist>40.) return base;
  vec4 fine = texture2D(turfDetail,p*.5);
  vec4 arms = texture2D(turfDetail,mat2(.187,.151,-.151,.187)*p);
  vec4 coverTint = texture2D(noiseMap,p*.026);
  float leaf = smoothstep(.23,.86,fine.g)*(1.-smoothstep(.41,.76,coverTint.g));
  float rim = dot(sunDir.xz,fine.ba-.5);
  float relief = .53*(fine.r-.49)+.55*(arms.r-.49)+.18*rim;
  vec3 floorColor = mix(base,vec3(.332,.219,.107),leaf*.78);
  float moss = smoothstep(.33,.79,coverTint.b+.29*(arms.r-.5));
  floorColor *= mix(vec3(.825,.929,.931),vec3(1.31,1.033,.83),moss);
  floorColor *= (1.+relief)*(1.-.19*climate.z);
  return mix(base,floorColor,1.-smoothstep(8.,40.,dist));
}
`;
