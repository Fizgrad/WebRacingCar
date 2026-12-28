import "@babylonjs/core/Meshes/thinInstanceMesh";
import { Mesh, ShaderMaterial, VertexData } from "../../babylon";
import { daylightGLSL } from "../../render/daylight";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "../../render/relative";
import type { RenderContext } from "../../render/scene";
import { random } from "../county/palette";
import { FoliageView } from "./foliageView";
import type { Fengjie } from "./land";
import { tileSeed } from "./stream";

/** Between the individual trees and the survey skyline, stand up clusters
 * of overlapping crowns. Each has a volume and its own light direction
 * even looking along a hillside, where crossed cutouts would turn on edge. */
function canopyMaterial({scene,daylight,landscape}: RenderContext) {
  const material = new ShaderMaterial("fengjie.canopy",scene,{
    vertexSource: `
      precision highp float;
      attribute vec3 position,normal;
      attribute vec4 canopyInfo;
      attribute vec4 world0,world1,world2,world3;
      ${relativeGLSL}
      varying vec3 point,face;
      varying float curve;
      varying vec4 stand;
      void main() {
        // The field uses absolute translations. Even at a grid snap the
        // GPU subtracts exactly the same eye from exactly the same root.
        mat3 shape = mat3(world0.xyz,world1.xyz,world2.xyz);
        vec3 root = world3.xyz-cameraPosition;
        float vigor = canopyInfo.z;
        float tuft = sin(dot(position,vec3(4.2,7.61,6.8))+vigor*36.);
        point = root+shape*(position*(1.+.069*tuft));
        vec3 leaf = normalize(shape*vec3(normal.x,.58*normal.y,normal.z));
        curve = dot(leaf,normalize(-point));
        face = leaf+vec3(canopyInfo.x,.53,canopyInfo.y)*.46;
        stand = vec4(position.y,vigor,canopyInfo.w,length(root.xz));
        gl_Position = projectRelative(point);
      }`,
    fragmentSource: `
      precision highp float;
      ${daylightGLSL}
      ${valleyMistGLSL}
      uniform vec3 cameraPosition;
      uniform sampler2D crowns;
      varying vec3 point,face;
      varying float curve;
      varying vec4 stand;
      void main() {
        float d = stand.w;
        float near = smoothstep(.56*horizonLimits.y,.957*horizonLimits.y,d);
        float extent = min(stand.z,174.+2.1*horizonLimits.y);
        float fade = 1.-smoothstep(.73*extent,extent,d);
        float cover = near*fade*smoothstep(-.34,.29,stand.x);
        if (cover<.001) discard;
        vec3 N = normalize(face);
        vec3 pos = point+cameraPosition;
        vec3 direction = normalize(point);
        vec2 u = pos.xz+pos.y*vec2(.44,-.37);
        vec2 v = pos.xz+pos.y*vec2(-.56,.51);
        vec4 leaf = texture2D(crowns,u*.011);
        vec4 group = texture2D(crowns,mat2(.8,.6,-.6,.8)*v*.018);
        vec4 sprays = texture2D(crowns,vec2(u.x,v.y)*.028);
        float tip = .46*leaf.b+.32*group.b+.22*sprays.b;
        // Thousands of crowns share one unsorted draw. Blending with the
        // sky while writing depth punched pale holes in the next tree.
        // Erode the outline in leaf clusters and keep the core opaque.
        float core = smoothstep(.03,.84,abs(curve));
        float cluster = .47*leaf.b+.29*group.b+.24*sprays.b;
        float density = .493*cluster+.393*core+.114*stand.y;
        if (density < .447+.546*(1.-pow(cover,.63))) discard;
        vec4 grove = texture2D(noiseMap,pos.xz*.0022+pos.y*vec2(.0004,.0009));
        float vigor = smoothstep(.16,.86,.083*leaf.a+.131*group.a+.39*grove.b+.396*stand.y);
        vec3 tint = mix(vec3(.064,.179,.142),vec3(.295,.448,.18),vigor);
        vec2 small = .49*leaf.rg+.33*group.rg+.18*sprays.rg-.5;
        N = normalize(N+vec3(small.x,.423*(cluster-.5),small.y)*1.78);
        float height = smoothstep(.021,1.02,stand.x);
        float lit = smoothstep(-.27,.94,dot(N,sunDir)+.2*height);
        float rim = dot(sunDir.xz,leaf.rg-.5)+.42*dot(sunDir.xy,group.rg-.5);
        vec3 light = skyColor*(.463+.229*height)+.086+sunColor*(.081+.574*lit);
        vec3 c = tint*light*(.124+.931*tip+.356*height+.656*rim*lit);
        c += tint*sunColor*.41*height*pow(max(.0,dot(direction,sunDir)),5.);
        c *= valleyLight(pos);
        gl_FragColor = vec4(mix(c,airAlong(point,cameraPosition),valleyMist(point,cameraPosition)),1.);
      }`,
  },{attributes:["position","normal","canopyInfo"],uniforms:[...relativeUniforms]});
  material.setTexture("crowns",landscape.crowns);
  daylight.bind(material);
  return material;
}

/** One shared, slightly uneven crown. Sink the underside into the hill
 * so the silhouette meets the ground as the terrain grid simplifies. */
function crown(mesh: Mesh) {
  const p = [0,-.63,0], n = [0,-1,0], indices: number[] = [];
  const sides = 10;
  for (const [row,y,r,ny] of [[0,.091,.794,-.39],[1,.521,1,.097],[2,.827,.706,.724]]) {
    for (let i=0;i<sides;i++) {
      const a = 2*Math.PI*(i+.45*row)/sides;
      const x = Math.cos(a), z = Math.sin(a);
      const w = r+.069*Math.sin(i*4.08+row*1.8);
      p.push(x*w,y+.053*Math.sin(2.43*i+row),z*w);
      n.push(x*Math.sqrt(1-ny*ny),ny,z*Math.sqrt(1-ny*ny));
      const b = 1+row*sides+i, c = 1+row*sides+(i+1)%sides;
      if (row===0) indices.push(0,c,b);
      else indices.push(b-sides,c-sides,b, c-sides,c,b);
      if (row===2) indices.push(b,c,1+3*sides);
    }
  }
  p.push(.088,1.,-.091);
  n.push(0,1,0);
  const data = new VertexData();
  data.positions = p;
  data.normals = n;
  data.indices = indices;
  data.applyToMesh(mesh);
}

// The overlapping discs contain at most 4,001 anchors. Only the roots on
// 48 m survey vertices outlive the transition to the outermost grid.
const spacing = 24, radius = 54;
const capacity = 2304*26+1792*7;
type Stand = {
  matrices: Float32Array; factors: Float32Array;
  x: number; y: number; z: number; reach: number; radius: number;
};

function sample(map: Fengjie,x: number,z: number,outer: boolean): Stand | undefined {
  const salt = tileSeed(x,z,128243)>>>0;
  const width = (outer ? 26 : 10)+(salt>>>16)/65536*(outer ? 9 : 6);
  const bank = map.shore(x,z);
  if (bank<4 || map.reserved(x,z,7)) return;
  const street = map.nearest(x,z,55);
  if (street && street.road.zone!=="hill") return;
  if (map.nearTown(x,z)) return;
  const y = map.elevation(x,z);
  if (y<15) return;
  const step = outer ? 48 : 24;
  const left = map.elevation(x-step,z)-y, right = map.elevation(x+step,z)-y;
  const front = map.elevation(x,z-step)-y, back = map.elevation(x,z+step)-y;
  const nx = (left-right)/(2*step), nz = (front-back)/(2*step);
  const slope = Math.hypot(nx,nz);
  if (slope>1.22) return;
  const rng = random(salt), seed = rng();
  const angle = Math.atan2(nx,nz)+(seed-.5)*.59;
  const glade = Math.sin(x*.019+z*.031)*Math.cos(x*.03-z*.017);
  const h = (9.25+3.73*glade+3.18*seed)*(1.-.24*slope);
  const count = outer ? 18+Math.floor(9*rng()) : 4+Math.floor(4*rng());
  let used = 0, reach = 0, low = Infinity, high = -Infinity;
  const matrices = new Float32Array(count*16), factors = new Float32Array(count*4);
  for (let i=0;i<count;i++) {
    const theta = i*2.4+seed*6.28;
    const dist = Math.sqrt((i+.4)/count)*width*(.77+.252*rng());
    const along = dist*Math.cos(theta), across = dist*Math.sin(theta)*(.81+.31*seed);
    const dx = Math.cos(angle)*along+Math.sin(angle)*across;
    const dz = -Math.sin(angle)*along+Math.cos(angle)*across;
    // Bound each foot by both the detailed relief and the triangle it
    // will stand on when the next coarser ring takes over.
    const u = Math.abs(dx)/step, v = Math.abs(dz)/step;
    const diagonal = dx*dz<0 ? Math.min(u,v) : 0;
    const corner = diagonal ? map.elevation(x+Math.sign(dx)*step,z+Math.sign(dz)*step)-y : 0;
    const rise = (u-diagonal)*(dx<0 ? left : right)+(v-diagonal)*(dz<0 ? front : back)+diagonal*corner;
    const base = Math.min(y+rise,map.elevation(x+dx,z+dz));
    const size = ((outer ? 4.45 : 3.43)+rng()*(outer ? 3.94 : 2.25))*(1.+.186*glade);
    const a = 6.28*rng(), c = Math.cos(a)*size, s = Math.sin(a)*size;
    const height = h*(.713+.457*rng()-.09*i/count);
    const tint = .38*seed+.62*rng();
    if (base<9 || (bank<55 && map.shore(x+dx,z+dz)<size+2) || !map.allows(x+dx,z+dz,size,3)) continue;
    // Include the uneven ring, shader displacement and buried underside.
    reach = Math.max(reach,Math.sqrt(dx*dx+dz*dz)+1.15*size);
    low = Math.min(low,base-.68*height);
    high = Math.max(high,base+1.07*height);
    matrices.set([c,0,s,0, 0,height,0,0, -s,0,c,0, x+dx,base,z+dz,1],used*16);
    factors.set([nx,nz,tint,outer ? 1171 : 538],used*4);
    used++;
  }
  if (!used) return;
  const middle = (low+high)*.5;
  return {matrices:matrices.subarray(0,used*16),factors:factors.subarray(0,used*4),
    x,y:middle,z,reach,radius:Math.sqrt(reach*reach+(high-middle)**2)};
}

/** A rolling cache keyed by the world lattice. Reuse the same GPU
 * buffers across moves and quality changes, including map jumps. */
export function canopyField(map: Fengjie) {
  const matrices = new Float32Array(capacity*16), factors = new Float32Array(capacity*4);
  const cache = new Map<number,{key:number; stand?:Stand}>();
  // Revisit the lattice only on 48 m terrain snaps. A camera turn just
  // filters the resident stands in their original draw order.
  const resident: Stand[] = [];
  let x0 = Infinity, z0 = Infinity;
  function survey(cx: number,cz: number) {
    x0=cx;
    z0=cz;
    resident.length=0;
    for (let i=-radius;i<=radius;i++) for (let j=-radius;j<=radius;j++) {
      const r2 = i*i+j*j, outer = i%2===0 && j%2===0;
      if (r2>radius*radius || (!outer && r2>27*27)) continue;
      const u = cx/spacing+i, v = cz/spacing+j;
      const key = u+4096*v, slot = (u&127)+((v&127)<<7);
      let info = cache.get(slot);
      if (info?.key!==key) {
        info = {key,stand:sample(map,u*spacing,v*spacing,outer)};
        cache.set(slot,info);
      }
      if (info.stand) resident.push(info.stand);
    }
  }
  function fill(cx: number,cz: number,visible?: (stand: Stand) => boolean) {
    if (cx!==x0 || cz!==z0) survey(cx,cz);
    let count = 0;
    for (const stand of resident) {
      if (visible && !visible(stand)) continue;
      matrices.set(stand.matrices,count*16);
      factors.set(stand.factors,count*4);
      count += stand.factors.length/4;
    }
    return count;
  }
  return {matrices,factors,fill};
}

export function forestBelt(ctx: RenderContext,map: Fengjie) {
  const {scene,daylight} = ctx;
  const material = canopyMaterial(ctx);
  const mesh = new Mesh("fengjie.canopy",ctx.scene);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  mesh.isVisible = false;
  const view = new FoliageView(18,.053);
  let x0 = Infinity, z0 = Infinity, near = 0, far = 0, dirty = true;
  let field: ReturnType<typeof canopyField> | undefined;

  function visible(stand: Stand) {
    const eye = scene.activeCamera!.globalPosition;
    const {x,y,z,reach,radius} = stand;
    const d2 = (x-eye.x)**2+(z-eye.z)**2, pad = reach+view.travel;
    if (d2<Math.max(0,near-pad)**2 || d2>(Math.min(far,stand.factors[3])+pad)**2) return false;
    const range = Math.sqrt(d2+(y-eye.y)**2)+radius;
    return view.intersects(x,y,z,radius+view.margin(range));
  }

  function upload(filter?: (stand: Stand) => boolean) {
    if (!field) return;
    const count = field.fill(x0,z0,filter);
    mesh.thinInstanceCount = count;
    mesh.isVisible = count>0;
    if (count) {
      mesh.thinInstanceBufferUpdated("matrix");
      mesh.thinInstancePartialBufferUpdate("canopyInfo",field.factors.subarray(0,count*4),0);
    }
  }

  const observer = scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (!field || !eye || daylight.quality.tier<2) return;
    // Round the fragment shader's fade limits outwards. The continuous
    // LOD transition stays in the shader, with no per-frame buffer swap.
    const forest = daylight.quality.visibleRange.forest-31;
    const start = spacing*Math.floor(.56*forest/spacing);
    const end = spacing*Math.ceil((174+2.1*forest)/spacing);
    if (!view.changed(scene,eye,dirty || near!==start || far!==end)) return;
    near=start;
    far=end;
    dirty=false;
    upload(visible);
  });

  function follow(cx: number,cz: number) {
    if (daylight.quality.tier<2) {
      mesh.isVisible = false;
      dirty=true;
      return;
    }
    if (cx!==x0 || cz!==z0) {
      x0 = cx;
      z0 = cz;
      if (!field) {
        field = canopyField(map);
        crown(mesh);
        mesh.thinInstanceSetBuffer("matrix",field.matrices,16,false);
        mesh.thinInstanceSetBuffer("canopyInfo",field.factors,4,false);
      }
      dirty = true;
    }
    // With no camera (headless terrain survey) retain the complete field.
    if (!scene.activeCamera && dirty) upload();
  }
  function dispose() {
    scene.onBeforeActiveMeshesEvaluationObservable.remove(observer);
    mesh.dispose();
    material.dispose();
  }
  return {follow,dispose};
}
