import { RawTexture, type Scene } from "../babylon";

/** A small periodic cellular volume. Each channel stores a different
 * cell size. Pack the 64 levels into an 8x8 grid with wraparound gutters
 * for bilinear filtering, including on WebGL without 3D textures. */
const n = 64, stride = n+2, width = stride*8;
export function cloudVolume(scene: Scene) {
  let seed = 19423;
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const data = new Uint8Array(width*width*4);
  const cell = new Float32Array(n*n*n);
  for (const [channel,size] of [8,4,2].entries()) {
    cell.fill(size*size);
    for (let z=0;z<n;z+=size) for (let y=0;y<n;y+=size) for (let x=0;x<n;x+=size) {
      const a = x+size*rand(), b = y+size*rand(), c = z+size*rand();
      for (let k=Math.ceil(c-size); k<c+size; k++) {
        const dz = (c-k)**2;
        for (let j=Math.ceil(b-size);j<b+size;j++) {
          const d = dz+(b-j)**2;
          if (d>=size*size) continue;
          const base = ((k&63)*n+(j&63))*n;
          for (let i=Math.ceil(a-size);i<a+size;i++) {
            const index = base+(i&63);
            cell[index] = Math.min(cell[index],d+(a-i)**2);
          }
        }
      }
    }
    for (let z=0;z<n;z++) {
      const origin = stride*((z&7)+(z>>3)*width);
      for (let j=-1;j<=n;j++) for (let i=-1;i<=n;i++) {
        const source = (z*n+(j&63))*n+(i&63);
        const output = (origin+(j+1)*width+i+1)*4;
        data[output+channel] = Math.round(255*(1-Math.sqrt(cell[source])/size));
        data[output+3] = 255;
      }
    }
  }
  const texture = RawTexture.CreateRGBATexture(data,width,width,scene,false,false,RawTexture.BILINEAR_SAMPLINGMODE);
  texture.name = "valley.cumulus";
  texture.wrapU = texture.wrapV = RawTexture.CLAMP_ADDRESSMODE;
  return texture;
}

export const volumeGLSL = `
uniform sampler2D cloudVolume;
vec3 cloudCell(vec2 xy,float slice) {
  vec2 cell = vec2(mod(slice,8.),floor(slice*.125));
  return texture2D(cloudVolume,(cell*${stride}.+xy)/${width}.).rgb;
}
vec3 cloudForm(vec3 q) {
  vec3 p = fract(q)*${n}.;
  vec2 xy = p.xy+1.5;
  float k = floor(p.z);
  return mix(cloudCell(xy,k),cloudCell(xy,mod(k+1.,64.)),fract(p.z));
}

// Intersect a shallow cumulus deck. The broad weather pattern sets the
// location of the banks, individual lobes form and erode inside them.
float moistureAt(vec3 q, float sheet) {
  vec3 shape = cloudForm(q*vec3(2.48,2.48,.162));
  float swelling = dot(shape,vec3(.122,.083,.047));
  float crest = q.z-.416;
  return sheet+swelling-.122-.469*crest*crest;
}
vec3 cumulus(vec3 sky, vec3 dir, float glow, out float through) {
  through=1.;
  if (dir.y<.012) return sky;
  float day = smoothstep(.16,.626,climate.x);
  float low = 1.-smoothstep(.11,.521,sunDir.y);
  float warm = low*day*(1.-climate.z);
  float wet = clamp(.81*climate.z+.14*climate.y,0.,1.);
  vec2 advection = windField(cameraPosition);
  vec2 deck = cloudDeck(cameraPosition,dir);
  vec2 ray = deck-advection;
  // Higher ice veils ride a crosswind, with a gently warped leading edge.
  vec2 q = mat2(.817,.576,-.576,.817)*ray+advection*.46;
  vec4 veil = texture2D(noiseMap,q*vec2(.77,1.94));
  vec4 ice = texture2D(noiseMap,q*vec2(1.52,6.1)+.121*veil.bg);
  vec4 thread = texture2D(noiseMap,q*vec2(3.68,16.3)+.073*ice.gb+.242*veil.bb);
  float cirrus = smoothstep(.45,.731,.4*veil.b+.347*ice.b+.253*thread.b);
  sky = mix(sky,mix(cloud,blush,.53*warm),(.087+.12*thread.g)*cirrus*smoothstep(.052,.31,dir.y));

  vec3 shadow = mix(skyColor*vec3(.464,.536,.693),blush,.094+.097*warm);
  float morning = smoothstep(.08,.64,sunDir.x);
  vec3 rimColor = mix(vec3(1.151,.862,.529),vec3(1.034,.748,.642),morning);
  vec3 crest = mix(cloud,rimColor,.54*warm);
  shadow = mix(shadow,skyColor*vec3(.474,.527,.65),wet);
  crest = mix(crest,skyColor*vec3(.83,.89,.95),wet);
  vec3 scattered = vec3(0.);
  float transmission = 1.;
  vec3 stepSun = vec3(.0054*sunDir.xz/max(.176,sunDir.y),.169);
  float horizon = smoothstep(.018,.123,dir.y);
  float iso = .507-.098*wet;
  float sunward = max(0.,dot(dir,sunDir));
  float roll = smoothstep(.064,.284,dir.y);
  float lunar = (1.-day)*(.112-.052*wet)*
    (1.-smoothstep(.05,.21,length(dir-lunarDirection())));
  iso += lunar;
  for (int i=0;i<22;i++) {
    float t = (float(i)+.5)/22.;
    // Project along the ray without tying the noise to screen pixels.
    vec2 xy = deck+ray*((t-.38)*.169);
    vec3 p = vec3(xy,t);
    float sheet = cloudBank(xy);
    float density = moistureAt(p,sheet);
    vec3 filaments = cloudForm(p*vec3(12.37,12.37,.517));
    density += .071*(filaments.r-.5)+.046*(filaments.g-.5)+.019*(filaments.b-.5);
    // Smaller lobes and wind-sheared fringes are attached to this
    // slice. Rotate the last octave to avoid vertical grid patterns.
    vec2 swirled = mat2(.864,.503,-.503,.864)*xy;
    vec4 edges = texture2D(noiseMap,swirled*8.61+.039*filaments.rg);
    vec4 tufts = texture2D(noiseMap,swirled*24.63+.036*edges.gb+.03*filaments.br);
    vec4 lint = texture2D(noiseMap,xy*77.+.04*tufts.bg);
    density += .132*(edges.b-.5)+.043*(edges.g-.5)+.084*(tufts.b-.5)
             + roll*(.014*(tufts.g-.5)+.047*(lint.b-.5));
    float body = smoothstep(iso,iso+.094,density);
    if (body<.002) continue;
    float alpha = 1.-exp(-body*.463*(.86+.47*(1.-dir.y)));
    vec3 sampleSun = p+stepSun;
    float next = moistureAt(sampleSun,cloudBank(sampleSun.xy));
    vec3 upper = p+2.91*stepSun;
    float other = moistureAt(upper,cloudBank(upper.xy));
    float exposed = exp(-max(0.,next-iso+.061)*14.8-max(0.,other-iso)*6.9);
    float edge = max(0.,density-next);
    float light = (.172+.58*exposed+.273*t)*(.692+.429*t)+min(.42,edge*2.83);
    light += .21*(filaments.r-.5)+.152*(tufts.b-.5)+.096*(edges.g-.5);
    light = mix(light,.72+.11*edges.b,(.19+.27*t)*transmission*(1.-body));
    float rim = (1.-body)*(.192+.44*glow)*transmission;
    vec3 tint = mix(shadow,crest,clamp(light+rim,0.,1.));
    tint += sunColor*glow*(.19+.78*rim)*(.29+.71*exposed);
    tint += rimColor*warm*(.065+.108*sunward)*pow(1.-t,3.)*transmission;
    scattered += transmission*alpha*tint;
    transmission *= 1.-alpha;
    if (transmission<.009) break;
  }
  through = mix(1.,transmission,horizon);
  return sky*through+scattered*horizon;
}
`;
