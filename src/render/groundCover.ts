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
    const h = 5+10*rand(), width = dry ? h*.185 : .67+1.37*rand();
    const blades = dry ? 1 : 5;
    for (let j=0; j<blades; j++) {
      const angle = a+(rand()-.5)*2.9;
      const c = Math.cos(angle), s = Math.sin(angle);
      const reach = h*(.79+.51*rand());
      const shade = 65+96*rand();
      for (let t=0; t<reach; t+=.69) {
        const l = t/reach;
        const radius = width*(dry ? Math.sin(Math.PI*l) : 1.-l*l);
        for (let w=-radius; w<=radius; w+=.65) {
          const u = w+.22*reach*l*l;
          const px = Math.round(x+c*t-s*u), py = Math.round(y+s*t+c*u);
          const k = 4*((px & mask)+(py & mask)*size);
          const flank = w<0 ? 1 : -1;
          pixels[k] = shade+71*l+18*flank+(dry && Math.abs(w)<.44 ? 42 : 0);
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

// Share the same metre-scale plant distribution with the short grass
// instances. Roots sample the unanimated surface, even in wind and rain.
export const swardGLSL = `
vec3 sward(vec2 p, float up, float edge, float hollow) {
  vec4 stand = texture2D(noiseMap,mat2(.003,.004,-.004,.003)*p);
  vec4 tangle = texture2D(noiseMap,p*.019+stand.gb*.031);
  vec4 clump = texture2D(noiseMap,mat2(.066,-.03,.03,.066)*p+.026*tangle.bg);
  vec4 runner = texture2D(noiseMap,p*.163+clump.bg*.019);
  float dry = smoothstep(.22,.78,.38*stand.b+.19*stand.g+.27*tangle.g+.16*clump.b-.22*hollow);
  float moss = smoothstep(.26,.74,.51*tangle.b+.25*clump.g+.24*runner.b+.21*hollow);
  // Scuffed margins vary along the road. Low hollows gather fines
  // and moisture, while exposed knuckles lose their topsoil first.
  float shoulder = 1.-smoothstep(.08,.48+1.43*tangle.b+.48*stand.g,edge);
  float graded = 1.-smoothstep(.06,.33+.45*clump.g,edge);
  float vigour = .26*stand.g+.39*tangle.b+.35*tangle.g;
  float mat = .38*vigour+.25*clump.b+.16*clump.g+.09*runner.g+.12*runner.b;
  mat += .092*hollow-.17*smoothstep(.06,.34,1.-up)-.137*(dry-.5);
  float cover = smoothstep(.264,.56,mat-.237*shoulder-.162*graded);
  return vec3(cover,dry,moss);
}
`;

// These functions are shared by the road shoulder and the terrain.
// Use world coordinates for the large patterns. The detail frame only
// wraps every 1000 m, so each matrix column must span whole tile periods.
export const topsoilGLSL = `
${swardGLSL}
uniform sampler2D soilMap;

vec3 meadowSurface(vec3 world, vec3 n, vec2 profile, float dist) {
  vec2 p = world.xz;
  float edge = profile.x, hollow = profile.y;
  vec3 growth = sward(p,n.y,edge,hollow);
  float dry = growth.y, moss = growth.z;
  vec4 loam = texture2D(noiseMap,mat2(.041,.024,-.024,.041)*p);
  vec4 roots = texture2D(noiseMap,p*.261+.013*loam.gb);
  // Tan clay shows through under dry grass. Rain first gathers in
  // sheltered pockets of bare earth and between the crushed stones.
  vec3 clay = mix(vec3(.246,.199,.156),vec3(.489,.404,.32),.32*dry+.43*loam.g+.25*roots.b);
  vec3 grass = mix(vec3(.193,.291,.163),vec3(.427,.453,.205),.83*dry+.17*loam.g);
  grass = mix(grass,vec3(.115,.225,.133),.66*moss);
  grass = mix(grass,vec3(.506,.441,.223),dry*smoothstep(.56,.85,loam.b+.21*(roots.g-.5)));
  float bare = 1.-smoothstep(.08,1.62,edge+.69*(loam.g-.5));
  float scatter = smoothstep(.28,.71,.56*loam.g+.21*loam.b+.23*roots.b);
  float debris = .14+.36*scatter+bare*(.04+.46*scatter);
  float polish = smoothstep(.26,.71,loam.b+.14*hollow+.21*(roots.g-.5));
  float rain = climate.z;
  float moisture = rain*(.53+.47*polish);
  float detail = 1.-smoothstep(17.,76.,dist);
  vec3 eye = -toSurface/max(.01,dist);
  float relief = .0;
  float leafHeight = .0;
  vec2 grain = vec2(0.);
  vec2 stems = vec2(0.);
  float stones = .0;
  float occlusion = 0.;
  if (detail>0.) {
    // The two deposits have different orientations, grains and sizes.
    // Only a few millimetres of parallax on the very nearest chips.
    vec2 uv = pavement*.548;
    vec4 chip = texture2D(soilMap,uv);
    if (horizonLimits.z>1.5 && dist<15.) {
      float near = 1.-smoothstep(3.,15.,dist);
      vec2 offset = eye.xz*.008*near/max(.39,dot(eye,n));
      vec2 shifted = uv+offset*(chip.b-.39);
      chip = texture2D(soilMap,shifted);
      // A raised flake cuts a small shadow into the lower dirt on its
      // lee side. Keep both taps on the same world-aligned height field.
      vec2 sun = sunDir.xz*.008;
      float ridge = texture2D(soilMap,shifted+sun).b-.51*sunDir.y;
      float tip = texture2D(soilMap,shifted+sun*.35).b-.22*sunDir.y;
      occlusion = near*smoothstep(.013,.29,max(ridge,tip)-chip.b)*(.42+.58*debris);
    }
    float stone = smoothstep(.13,.57,chip.a+.19*(chip.b-.4));
    stones = stone*detail*debris;
    float flint = smoothstep(.21,.91,chip.a);
    vec3 mineral = mix(vec3(.197,.185,.169),vec3(.476,.459,.426),flint);
    clay = mix(clay,mineral,stones);
    relief = detail*(chip.b-.39)*(.14+.86*debris);
    grain = detail*1.21*(.22+.78*debris)*(chip.rg-.502);
    vec4 sprig = texture2D(turfDetail,pavement*.461);
    leafHeight = detail*(sprig.r-.46);
    stems = detail*.81*(sprig.ba-.502);
    if (horizonLimits.z>.5) {
      vec4 grit = texture2D(soilMap,mat2(.829,.613,-.613,.829)*pavement+.329);
      vec4 matting = texture2D(turfDetail,mat2(.161,.117,-.117,.161)*pavement);
      clay *= 1.+detail*(.63*(grit.b-.37)+.16*(grit.a-.18));
      grain += detail*.51*mat2(.804,-.595,.595,.804)*(grit.rg-.502);
      leafHeight += detail*.73*(matting.r-.46);
      stems += detail*.39*mat2(.809,-.588,.588,.809)*(matting.ba-.502);
      float litter = smoothstep(.31,.87,matting.g)*detail*(.21+.66*dry);
      vec3 leaf = vec3(.504,.349,.14)*(.66+.74*matting.r);
      grass = mix(grass,leaf,litter);
      clay = mix(clay,leaf,litter*(1.-stones));
    }
  }
  // Mix by relative height. Chips interrupt the living edge and stray
  // blades grow into the dirt without a broad translucent brown halo.
  float boundary = growth.x+.51*(roots.g-.5)+.18*(roots.r-.5)+.39*leafHeight-.37*relief;
  float cover = smoothstep(.27,.67,boundary);
  float blend = 1.-smoothstep(37.,144.,dist);
  cover = mix(growth.x,cover,blend);
  clay *= (1.+.27*(roots.g-.5)+.32*(roots.r-.5)+.36*relief)*(1.-moisture*(.37-.13*stones));
  grass *= (1.+.27*(roots.g-.5)+.87*leafHeight)*(1.-.146*rain);
  vec3 albedo = mix(clay,grass,cover);
  vec2 slope = mix(grain,stems,cover);
  vec3 normal = normalize(n+vec3(slope.x,0.,slope.y));
  float day = max(0.,dot(normal,sunDir))*(1.-.81*occlusion*(1.-cover));
  float cavities = clamp(.94+.23*relief+.18*leafHeight-.22*cover*(1.-growth.x),.59,1.12);
  vec3 fill = (.139+.657*skyColor)*(.71+.29*n.y)*cavities;
  vec3 key = sunColor*(.093+.747*day)*(.69+.31*sunlight(p));
  vec3 result = albedo*(fill+key);
  if (rain>.0) {
    float wet = moisture*(1.-.84*cover)*smoothstep(.81,.99,n.y);
    float pool = smoothstep(.47,.93,polish-1.8*relief-.27*stones+.34*hollow);
    float rim = pow(1.-clamp(dot(eye,normalize(mix(normal,n,.72*pool))),0.,1.),3.);
    result += skyColor*wet*(.036+.52*rim)*(.16+.84*pool);
  }
  return result;
}
`;
