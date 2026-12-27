import { RawTexture, type Scene } from "../babylon";

/** A small toroidal height field of overlapping crowns. Store the winning
 * crown's normal (RG), height (B) and tint (A). Mips integrate many trees
 * into one patch on a distant slope, without per-tree objects or alpha. */
export function forestCover(scene: Scene) {
  const size = 256;
  const pixels = new Uint8ClampedArray(size * size * 4);
  let seed = 500236;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = pixels[i+1] = pixels[i+3] = 128;
  }
  for (let tree = 0; tree < 2100; tree++) {
    const cx = rand()*size, cy = rand()*size, tint = rand()*255;
    const radius = 2.6 + 3.5*rand(), lift = 69*rand();
    for (let y = Math.ceil(cy-radius); y <= cy+radius; y++) {
      for (let x = Math.ceil(cx-radius); x <= cx+radius; x++) {
        const u = (x-cx)/radius, v = (y-cy)/radius;
        const dy = 1-u*u-v*v;
        if (dy < 0) continue;
        const h = lift + 162*Math.sqrt(dy) + 24*rand();
        const k = ((x & 255) + (y & 255)*size)*4;
        if (h <= pixels[k+2]) continue;
        pixels[k] = 128+127*u;
        pixels[k+1] = 128+127*v;
        pixels[k+2] = h;
        pixels[k+3] = tint;
      }
    }
  }
  const tile = RawTexture.CreateRGBATexture(new Uint8Array(pixels.buffer),size,size,scene,true,false);
  tile.name = "fengjie.forest";
  tile.wrapU = tile.wrapV = RawTexture.WRAP_ADDRESSMODE;
  return tile;
}

/** Leave XY and W alone. Rescaling the entire projected vertex changes
 * perspective-correct interpolation of world coordinates on a triangle. */
export const mountainProjectionGLSL = `
vec4 projectMountain(vec3 p) {
  vec4 clip = projectRelative(p);
  float l = length(p);
  if (l > 612.) {
    float r = 612. + 171.*(1.-exp(-.00089*(l-612.)));
    clip.z = projectRelative(p*(r/l)).z*(l/r);
  }
  return clip;
}
`;

/** Match the river plane and distant submerged survey cells, including
 * the compressed depths where the renderer can see either surface. */
export const riverHazeGLSL = `
vec3 riverHaze(float angle) {
  float reflection = smoothstep(0.,.056,-angle)*max(.055,.38-.27*climate.y);
  return mix(haze,skyColor*vec3(.541,.746,.78),reflection);
}
`;

/** Identical metre-space samples on the moving terrain and survey mesh.
 * The broad patches remain visible after even the largest crowns are
 * sub-pixel. Never depend on the eye position for the texture coordinates. */
export const forestGLSL = `
${riverHazeGLSL}
uniform sampler2D crowns;
vec3 forestColor(vec3 point, vec3 n, vec4 grove, vec4 brush) {
  // Opposing, slightly inclined projections carry small crowns up the
  // steeper slopes. Neither the eye nor a filtered sample drives a UV.
  vec2 u = point.xz + point.y*vec2(.32,-.27);
  vec2 v = point.xz - point.y*vec2(.37,-.22);
  vec4 leaf = texture2D(crowns, u*.0094);
  vec4 group = texture2D(crowns, mat2(.8,.6,-.6,.8)*v*.00495+vec2(.17,.56));
  float glade = .57*grove.b+.23*brush.b+.12*leaf.a+.08*group.a;
  float sun = smoothstep(-.31,1.,dot(n,sunDir));
  vec3 green = mix(vec3(.056,.168,.147),vec3(.259,.414,.197),
                   smoothstep(.22,.79,glade+.14*(sun-.5)));
  float height = .61*leaf.b+.39*group.b;
  float rim = dot((.64*leaf.rg+.36*group.rg)*2.-1.,sunDir.xz);
  vec3 fill = (vec3(.12,.16,.18)+.61*skyColor)*(.67+.33*n.y);
  vec3 key = sunColor*(.091+.723*sun)*max(.24,1.+.71*rim);
  if (horizonLimits.z > 1.5) {
    // At grazing angles the next crown casts its shade over the gaps.
    // Both taps follow the sun and the same projection as the foliage.
    vec2 towardSun = (sunDir.xz+sunDir.y*vec2(.32,-.27))*.013;
    float nearTree = texture2D(crowns,u*.0094+towardSun).b;
    float farTree = texture2D(crowns,u*.0094+2.4*towardSun).b;
    float occlusion = smoothstep(-.04,.37,max(nearTree,farTree-.19*sunDir.y)-leaf.b-.29*sunDir.y);
    float crest = smoothstep(.32,.92,height);
    float warmth = smoothstep(.26,.77,.53*group.a+.27*grove.g+.2*brush.g);
    green *= mix(vec3(.86,.95,1.07),vec3(1.14,1.07,.93),warmth);
    fill *= .8+.22*crest;
    key *= (.75+.55*crest)*(1.-.71*occlusion);
    // Open, warm ridges and cooler stands in the folds of the slope.
    // Use larger thickets to break up the otherwise uniformly stippled hill.
    vec2 ridgeUV = mat2(.62,.78,-.78,.62)*point.xz+point.y*vec2(.18,.51);
    vec4 hollow = texture2D(noiseMap,ridgeUV*.0013);
    vec4 stand = texture2D(noiseMap,ridgeUV*.0038+.041*hollow.gb);
    float clearing = smoothstep(.29,.75,.61*hollow.g+.39*stand.b);
    float lee = 1.-smoothstep(-.14,.46,dot(sunDir,n)+.34*(hollow.b-.5));
    float exposure = (.67+.33*clearing)*(1.-.33*lee);
    key *= exposure;
    fill *= vec3(.85,.896,1.053)*(.91+.15*clearing);
    green = mix(green,vec3(.108,.221,.169),.26*lee+.123);
    green = mix(green,vec3(.247,.314,.157),.25*clearing*sun);
    height = mix(height,.55,.22);
  }
  return green*(fill+key)*(.54+.68*height);
}

// The fog pools in low ground. Keep distant beds below reservoir level
// in the same air colour as the outer edge of the water sheet.
vec3 mountainSurface(vec3 point, vec3 n, vec3 p, vec2 relief) {
  float d = length(p);
  vec3 dir = p/max(1.,d);
  vec4 grove = texture2D(noiseMap,point.xz*.0011);
  vec4 brush = texture2D(noiseMap,point.xz*.0043);
  float fold = .39*(grove.b-.5)+.123*(brush.g-.5);
  float sun = max(0.,dot(n,sunDir));
  vec4 crag = texture2D(noiseMap,vec2(.0046*point.x-.0057*point.z,
                    .016*point.y+.00087*point.x+.0014*point.z));
  float rock = .71+fold+.41*crag.b-.21*crag.a+.14*(crag.g-.5);
  vec3 stone = (skyColor*vec3(.266,.294,.307)+sunColor*(.046+.28*sun))*rock;
  float woods = smoothstep(.57,.822,n.y+fold+.144*(crag.b-.5))*smoothstep(2.,17.,point.y);
  if (horizonLimits.z > 1.5) {
    // Tilted limestone seams crop out between patches of climbing scrub.
    vec2 bed = vec2(point.x-point.z,.024*point.x+.037*point.z+point.y);
    vec4 strata = texture2D(noiseMap,bed*vec2(.0016,.018)+.044*crag.bg);
    float ridge = smoothstep(.31,.74,.71*strata.g+.29*crag.g);
    stone *= vec3(1.05,1.01,.95)*(.83+.32*ridge+.15*(strata.r-.5));
    vec2 facet = vec2(.43*point.x+.76*point.z,bed.y);
    vec4 beds = texture2D(noiseMap,facet*vec2(.0062,.031)+.019*strata.bg);
    float line = smoothstep(.43,.62,beds.g);
    float shelf = smoothstep(.61,.82,strata.g+.126*beds.b);
    stone *= (.76+.21*line+.17*shelf)*vec3(1.08,1.,.926);
    vec3 rock = vec3(.401,.354,.292)*(.17+.51*skyColor+sunColor*(.126+.56*sun));
    stone = mix(stone,rock*(.64+.41*line),.56*(1.-smoothstep(5.,26.,point.y)));
    woods = max(woods,smoothstep(.43,.76,n.y+fold+.24*(crag.g-.5)-.12*ridge)
                * smoothstep(3.,14.,point.y));
  }
  vec3 land = mix(stone,forestColor(point,n,grove,brush),woods);
  land *= 1.+.22*relief.x-.38*relief.y;

  // A receding sequence of green foothills, blue folds and distant haze.
  float depth = smoothstep(540.,2650.,d);
  float low = 1.-smoothstep(5.,81.+139.*climate.y,point.y+fold*139.);
  vec3 blue = skyColor*vec3(.166,.301,.389)*(.96+fold)+sunColor*(.127*sun);
  land = mix(land,blue,.65*depth);
  float fog = valleyMist(d,point.y);
  vec3 air = mix(valleyAir(dir),skyColor,.31*depth*(1.-low)*climate.x);
  vec3 ridge = mix(land,air,fog);
  float glow = pow(max(0.,dot(dir,sunDir)),7.);
  ridge += sunColor*glow*(1.-fog)*(.041+.108*smoothstep(.01,.163,dir.y));
  float bank = smoothstep(.0,(9.+28.*climate.y)*(1.+fold*1.67),point.y);
  if (horizonLimits.z>1.5) {
    // Reserve the pale water colour for submerged terrain. Keep the
    // exposed bank legible, including in the live terrain overlap.
    float blur = smoothstep(253.,864.,d);
    float transition = smoothstep(-.24,1.8+blur*(6.+climate.y*8.),point.y);
    bank = mix(bank,transition,.94-.22*min(1.,climate.y));
  }
  return mix(riverHaze(dir.y),ridge,bank);
}
`;
