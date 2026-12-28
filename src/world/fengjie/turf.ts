import "@babylonjs/core/Meshes/thinInstanceMesh";
import { Mesh, ShaderMaterial, VertexData } from "../../babylon";
import { daylightGLSL } from "../../render/daylight";
import { swardGLSL } from "../../render/groundCover";
import { airInputsGLSL, relativeGLSL, relativeUniforms } from "../../render/relative";
import type { RenderContext } from "../../render/scene";
import { streetShadeGLSL } from "../../render/streetShade";
import { valleyLightGLSL } from "../../render/valleyLight";
import { random } from "../county/palette";
import { FoliageView } from "./foliageView";
import { tileSeed } from "./stream";

type SoilGrid = {
  positions: Float32Array;
  cuts: Float32Array;
  uvs: Float32Array;
  soils: Float32Array;
};

// The central rib stays fixed as the two edges of a blade converge. At
// the far edge of the patch all five triangles have zero area, without
// translating the tips vertically or leaving a dither pattern on the road.
function blades() {
  const positions: number[] = [], widths: number[] = [], tones: number[] = [], faces: number[] = [];
  const rng = random(708351);
  for (let i=0; i<16; i++) {
    const angle = 2.4*i+.8*rng(), c = Math.cos(angle), s = Math.sin(angle);
    const h = .051+.092*rng(), r = .018+.093*rng(), w = .0036+.0041*rng();
    const lean = h*(.15+1.02*rng()), hue = rng(), first = positions.length/3;
    const vertex = (reach: number,y: number,tip: number,side: number) => {
      positions.push(c*reach,y,s*reach);
      widths.push(-s*w*side,c*w*side);
      tones.push(tip,hue);
    };
    for (const side of [-1,1]) vertex(r,-.017,0,side);
    for (const side of [-1,1]) vertex(r+.21*lean,h*.49,.49,side*.83);
    for (const side of [-1,1]) vertex(r+.576*lean,h*.827,.827,side*.49);
    vertex(r+lean,h,1,0);
    faces.push(first,first+1,first+2,first+2,first+1,first+3,first+2,first+3,first+4,
      first+4,first+3,first+5,first+4,first+5,first+6);
  }
  const data = new VertexData();
  data.positions = positions;
  data.uvs = widths;
  data.uvs2 = tones;
  data.indices = faces;
  return data;
}

function turfMaterial({scene,daylight,landscape}: RenderContext) {
  const mat = new ShaderMaterial("fengjie.turf",scene,{
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec2 uv, uv2;
      attribute vec4 world0, world1, world2, world3, soil;
      uniform vec3 terrainFocus;
      ${relativeGLSL}
      ${daylightGLSL}
      ${airInputsGLSL}
      ${swardGLSL}
      varying vec3 pigment, point;
      void main() {
        vec3 root = world3.xyz-cameraPosition;
        float end = (horizonLimits.z>1.5 ? 12. : 9.)*(.78+.22*soil.w);
        float coverage = 1.-smoothstep(.5*end,end,length(root));
        // In free photography the soil survey stays with the parked car.
        vec2 offset = abs(world3.xz-terrainFocus.xz);
        coverage *= 1.-smoothstep(72.,86.,max(offset.x,offset.y));
        if (coverage<=.001) {
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec3 growth = sward(world3.xz,soil.z,soil.x,soil.y);
        float fullness = smoothstep(soil.w*.86,soil.w*.86+.24,growth.x);
        float tip = uv2.x;
        float seed = fract(uv2.y+soil.w);
        float windPhase = dot(world3.xz,vec2(.84,.46))+wind.z*1.92;
        vec3 blade = position;
        blade.xz += uv*coverage*fullness;
        blade.y *= .71+.47*growth.x+.27*(seed-.5);
        blade.xz += vec2(.024,.011)*tip*tip*(.73+sin(windPhase));
        point = root + mat3(world0.xyz,world1.xyz,world2.xyz)*blade;
        gl_Position = projectRelative(point);

        float straw = smoothstep(.79,1.09,.52*growth.y+.74*seed);
        vec3 green = mix(vec3(.362,.43,.171),vec3(.132,.296,.145),growth.z);
        vec3 dye = mix(green,vec3(.637,.507,.256),straw);
        float glow = pow(max(0.,dot(sunDir,root/max(.01,length(root)))),4.);
        vec3 sky = .13+.68*skyColor;
        vec3 key = sunColor*(.17+.29*seed+.29*tip*glow);
        pigment = dye*(sky+key)*(.51+.97*tip)*(.78+.46*seed)*(1.-.18*climate.z);
      }`,
    fragmentSource: `
      precision highp float;
      uniform vec3 cameraPosition;
      ${daylightGLSL}
      ${airInputsGLSL}
      ${valleyLightGLSL}
      ${streetShadeGLSL}
      varying vec3 pigment, point;
      void main() {
        vec3 pos = point+cameraPosition;
        vec3 color = pigment * valleyLight(pos);
        color *= 1.-vec3(.36,.31,.21)*streetShadow(pos.xz,cameraPosition.xz);
        gl_FragColor = vec4(color,1.);
      }`,
  },{attributes:["position","uv","uv2","soil"],uniforms:[...relativeUniforms]});
  daylight.bind(mat);
  mat.setVector3("terrainFocus",daylight.terrainFocus);
  mat.setTexture("shadeMask",landscape.shade.texture);
  mat.setVector3("shadeFrame",landscape.shade.frame);
  mat.backFaceCulling = false;
  return mat;
}

const divisions = 15, rings = 5, span = 2*rings;
const capacity = (span*divisions)**2;
const stride = 12;
// A blade can reach .34 m sideways and .51 m up on the steepest
// permitted ground.
const tuftRadius = .62;

type Patch = { x: number; z: number; tier: number; roots: Float32Array; used: number };

/** Store only the varying components of the instance transform, followed
 * by its soil sample. The seed and both triangle planes are world-fixed. */
function plant(cell: Patch, i: number, j: number, tier: number,
  grid: SoilGrid, first: number, width: number, step: number) {
  const {positions,cuts,uvs,soils} = grid;
  const {roots} = cell;
  const rng = random(tileSeed(i,j,34097));
  const altitude = (k: number) => positions[k*3+1]-cuts[k*2];
  let n = 0;
  for (let b=0;b<divisions;b++) for (let a=0;a<divisions;a++) {
    const u = (a+rng())/divisions, v = (b+rng())/divisions;
    const seed = rng(), angle = 6.283*rng(), size = .49+.74*rng();
    if (tier===1 && (a+2*b)%3) continue;
    // Each half of the cell uses its own plane. Carry its two
    // gradients through the yaw so even the outer blades stay rooted.
    const lower = u+v<=1;
    const sign = lower ? 1 : -1, k = lower ? first : first+width+1;
    const p = k+sign, q = k+sign*width;
    const du = lower ? u : 1-u, dv = lower ? v : 1-v, w = 1-du-dv;
    if (w*uvs[2*k]+du*uvs[2*p]+dv*uvs[2*q]>.12) continue;
    const edge = w*soils[2*k]+du*soils[2*p]+dv*soils[2*q];
    // Reserve the taper at a bridge approach plus the lean in the wind.
    if (edge<1.05) continue;
    const y = altitude(k), dx = altitude(p)-y, dz = altitude(q)-y;
    const root = y+du*dx+dv*dz;
    if (root<8 || dx*dx+dz*dz>.69*step*step) continue;
    const c = Math.cos(angle), s = Math.sin(angle);
    roots[n++] = (i+u)*step;
    roots[n++] = root;
    roots[n++] = (j+v)*step;
    roots[n++] = c;
    roots[n++] = s;
    roots[n++] = sign*(c*dx+s*dz)/step;
    roots[n++] = sign*(c*dz-s*dx)/step;
    roots[n++] = size;
    roots[n++] = edge;
    roots[n++] = w*soils[2*k+1]+du*soils[2*p+1]+dv*soils[2*q+1];
    roots[n++] = step/Math.sqrt(step*step+dx*dx+dz*dz);
    roots[n++] = seed;
  }
  cell.x = i;
  cell.z = j;
  cell.tier = tier;
  cell.used = n;
}

/** One opaque draw. The current camera selects the visible tufts from
 * a bounded ring of terrain cells, independently of the 48 m grid snap. */
export function createTurf(ctx: RenderContext) {
  const {scene,daylight} = ctx;
  const caps = scene.getEngine().getCaps();
  const patches: Patch[] = [];
  const view = new FoliageView(.25,.01);
  let tier = 0, focusX = 0, focusZ = 0;
  let mesh: Mesh | undefined;
  let transforms: Float32Array, soil: Float32Array;
  let grid: SoilGrid, step: number, width: number, col0: number, row0: number;

  // Scene updates its planes here, after the chase camera has moved
  // and after auxiliary cameras have finished rendering their targets.
  const observer = scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (!mesh || !eye || !daylight.quality.tier) return;
    const {x,y,z} = eye;
    // A free camera can fly beyond the parked vehicle's surveyed area.
    if (Math.max(Math.abs(x-focusX),Math.abs(z-focusZ))>100) {
      tier=0;
      mesh.isVisible=false;
      return;
    }
    if (!view.changed(scene,eye,tier!==daylight.quality.tier)) return;
    tier=daylight.quality.tier;
    const gx = Math.round(x/step), gz = Math.round(z/step);
    const cells = tier===2 ? rings : rings-1, range = tier===2 ? 12 : 9;
    const padding = view.travel, guard = tuftRadius+view.margin(range+padding+tuftRadius);
    const altitude = (k: number) => grid.positions[k*3+1]-grid.cuts[k*2];
    let count = 0;
    for (let j=gz-cells;j<gz+cells;j++) for (let i=gx-cells;i<gx+cells;i++) {
      const col = i+col0, row = j+row0;
      if (col<0 || col>=width-1 || row<0 || row>=width-1) continue;
      const first = row*width+col;
      const a = altitude(first), b = altitude(first+1), c = altitude(first+width), d = altitude(first+width+1);
      const low = Math.min(a,b,c,d), high = Math.max(a,b,c,d);
      const px=(i+.5)*step, py=(low+high)*.5, pz=(j+.5)*step;
      const radius = Math.sqrt(.5*step*step+(high-py)**2);
      if ((px-x)**2+(py-y)**2+(pz-z)**2>(radius+range+padding)**2 ||
          !view.intersects(px,py,pz,radius+guard)) continue;

      const slot = ((j%span+span)%span)*span+(i%span+span)%span;
      const cell = patches[slot] ??= {x:i,z:j,tier:-1,roots:new Float32Array(divisions**2*stride),used:0};
      if (cell.x!==i || cell.z!==j || cell.tier!==tier) plant(cell,i,j,tier,grid,first,width,step);
      const roots = cell.roots;
      for (let k=0;k<cell.used;k+=stride) {
        const u = roots[k], h = roots[k+1], v = roots[k+2], seed = roots[k+11];
        const end = range*(.78+.22*seed)+padding;
        if ((u-x)**2+(h-y)**2+(v-z)**2>end*end || !view.intersects(u,h,v,guard)) continue;
        const m = count*16, l = count*4;
        transforms[m] = roots[k+3];
        transforms[m+1] = roots[k+5];
        transforms[m+2] = roots[k+4];
        transforms[m+5] = roots[k+7];
        transforms[m+8] = -roots[k+4];
        transforms[m+9] = roots[k+6];
        transforms[m+10] = roots[k+3];
        transforms[m+12] = u;
        transforms[m+13] = h;
        transforms[m+14] = v;
        transforms[m+15] = 1;
        soil[l] = roots[k+8];
        soil[l+1] = roots[k+9];
        soil[l+2] = roots[k+10];
        soil[l+3] = seed;
        count++;
      }
    }
    mesh.isVisible = count>0;
    mesh.thinInstanceCount = count;
    if (count) {
      // Babylon already truncates the matrix upload to thinInstanceCount,
      // but custom attributes otherwise upload their entire capacity.
      mesh.thinInstanceBufferUpdated("matrix");
      mesh.thinInstancePartialBufferUpdate("soil",soil.subarray(0,count*4),0);
    }
  });

  function follow(x: number,z: number,cx: number,cz: number,survey: SoilGrid,unit: number,radius: number) {
    if (!daylight.noise || !caps.instancedArrays || !caps.maxVertexTextureImageUnits) return;
    if (!daylight.quality.tier) {
      if (mesh) mesh.isVisible = false;
      tier = 0;
      return;
    }
    focusX=x;
    focusZ=z;
    grid = survey;
    step = unit;
    width = 2*radius/step+1;
    col0 = (radius-cx)/step;
    row0 = (radius-cz)/step;
    if (mesh) return;
    mesh = new Mesh("fengjie.turf",scene);
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.isPickable = false;
    mesh.isVisible = false;
    mesh.doNotSyncBoundingInfo = true;
    blades().applyToMesh(mesh);
    mesh.material = turfMaterial(ctx);
    transforms = new Float32Array(capacity*16);
    soil = new Float32Array(capacity*4);
    mesh.thinInstanceSetBuffer("matrix",transforms,16,false);
    mesh.thinInstanceSetBuffer("soil",soil,4,false);
    mesh.thinInstanceCount = 0;
  }
  return {
    follow,
    dispose(){
      scene.onBeforeActiveMeshesEvaluationObservable.remove(observer);
      mesh?.material?.dispose();
      mesh?.dispose();
    },
  };
}
