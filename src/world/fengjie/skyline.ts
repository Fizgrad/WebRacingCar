import { ShaderMaterial } from "../../babylon";
import type { StreamJobs } from "../streamQueue";
import type { PhysicsWorld } from "../../physics/world";
import { daylightGLSL } from "../../render/daylight";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "../../render/relative";
import type { RenderContext } from "../../render/scene";
import { tint, tile, step } from "../county/palette";
import { neighbourhood } from "../county/districts";
import { homeId, houseOutline, parcelsIn, quarterOf } from "../county/residences";
import type { RoadClearance } from "../../track/clearance";
import { available, move, type Lot } from "../county/street";
import type { TownBlock } from "../county/town";
import { indexSamples } from "../nearby";
import { Building } from "../county/signs";
import { windowsGLSL } from "../county/windows";
import { Finish, type Tint } from "../sceneryMesh";
import { balconies, hillsidePlinth } from "./balconies";
import type { Fengjie } from "./land";
import { NearbyContacts, SEED, streamTiles } from "./stream";
import { apartmentLots } from "./housing";

const SIZE = 180;
const paper: Tint = [.921,.911,.863];
const walls: Tint[] = [[.852,.761,.634],paper,[.81,.803,.756],tile,[.77,.653,.575]];
const trims: Tint[] = [[.645,.492,.356],[.54,.575,.582],[.62,.433,.362],[.819,.726,.566]];
const clay: Tint = [.618,.32,.24];
const terracotta: Tint = [.73,.251,.198];
const roofBlue: Tint = [.233,.339,.436];
const coffee: Tint = [.488,.363,.308];
const sandstone: Tint = [.804,.664,.551];
const edgeLight: Tint = [.94,.617,.231,Finish.lamp];

/** One draw per tile. Keep the opaque depth test for nearby walls, and
 * blend the final skyline into the actual ridge behind it. Large buildings
 * against dark mountains make a screen-door fade too conspicuous. */
function apartmentMaterial({ scene, daylight }: RenderContext) {
  const mat = new ShaderMaterial("fengjie.homes",scene,{
    vertexSource: `
      precision highp float;
      attribute vec3 position,normal;
      attribute vec2 uv;
      attribute vec4 color;
      uniform mat4 world;
      ${relativeGLSL}
      varying vec3 p,n;
      varying vec2 st;
      varying vec4 paint;
      void main(){
        p=relativePoint(world,position);
        n=normal;
        st=uv;
        paint=color;
        gl_Position=projectRelative(p);
      }`,
    fragmentSource: `
      precision highp float;
      ${daylightGLSL}
      ${valleyMistGLSL}
      uniform vec3 cameraPosition;
      ${windowsGLSL}
      varying vec3 p,n;
      varying vec2 st;
      varying vec4 paint;
      void main(){
        float range=length(p.xz);
        float opacity=1.-smoothstep(horizonLimits.x-137.,horizonLimits.x,range);
        if(opacity<=0.)discard;
        vec2 grid=st;
        if(st.x < -62.) {
          // The outline is inset inside the matching street mesh. Bring
          // it in behind the opaque shop before the shop starts fading.
          opacity*=smoothstep(82.,107.,range);
          if(opacity<=0.)discard;
          grid.x+=64.;
        }
        float d=length(p);
        vec3 N=normalize(n);
        if(dot(p,N)>0.)N=-N;
        vec3 color=paint.rgb*(.19+skyColor*(.72+.18*N.y)+sunColor*(.105+.65*max(dot(N,sunDir),0.)));
        if(grid.x< -11.){
          color=windows(grid,paint.rgb,N,d);
          // Quantise to the actual storey grid. The recessed top reveal
          // and underside of each slab remain fixed as the camera turns.
          if(horizonLimits.z>.5){
            float revealFade=1.-smoothstep(85.,282.,d);
            float reveal=smoothstep(.71,.965,fract(grid.y));
            color*=1.-revealFade*(.17*reveal+.16*(1.-smoothstep(.1,2.3,grid.y)));
            if(horizonLimits.z>1.5){
              float bay=abs(fract(-grid.x)-.5);
              float edge=smoothstep(.41,.495,bay);
              float dusk=1.-smoothstep(.19,.78,climate.x);
              // A narrow, softly sunlit return opposite the deep jamb.
              vec3 jamb=mix(-.16*color,.115*sunColor,step(.5,fract(-grid.x)));
              color+=revealFade*edge*jamb*(1.-dusk);
            }
          }
        }
        if(paint.a>5.5)color=mix(color,paint.rgb,1.-smoothstep(.36,.74,skyColor.g));
        float fog=valleyMist(d,p.y+cameraPosition.y);
        gl_FragColor=vec4(mix(softHighlights(color),haze,fog),opacity);
      }`,
  },{attributes:["position","normal","uv","color"],uniforms:[...relativeUniforms],needAlphaBlending:true});
  daylight.bind(mat);
  mat.backFaceCulling=false;
  mat.forceDepthWrite=true;
  return mat;
}

// Twin tiled caps break up the flat service roofs on the riverside
// towers. Keep the exact same profile in the distant silhouette.
function tiledCaps(g: Building, w: number, depth: number, height: number) {
  const z = depth*.52;
  for (const side of [-1,1]) {
    const x = w*.305*side, a = x-w*.224, b = x+w*.224;
    const h = height+1.27, top = h+1.87;
    g.box(clay,x,h-.64,0,b-a-.87,1.28,depth-.59);
    for (const t of [-1,1]) {
      const edge = t<0 ? a : b, ridge = t*z*.47;
      g.quad(terracotta,[edge,h,-z],[edge,h,z],[x,top,z*.47],[x,top,-z*.47]);
      g.triangle(terracotta,[a,h,t*z],[b,h,t*z],[x,top,ridge]);
    }
  }
}

function apartment(g: Building, w: number, depth: number, footing: number, floors: number,
  style: number, wall: Tint, trim: Tint, lod: number, tier: number) {
  const tall = floors >= 15;
  const h = floors*3.04, x = w/2, z = depth/2;
  const cap = style%4;
  const western = tall && cap === 2;
  const crown = tall && cap === 0;
  const upper = crown ? h-3.04*2 : h;
  const columns = Math.round(w/(western ? 2.78 : 3.33));
  // Preserve the wall UV grid, roof and window lights all the way into
  // the haze. Far towers only drop the projected slabs and stair cores.
  if (lod === 2) {
    for (const s of [-1,1]) {
      const a = s*z, b = s*x;
      g.quad(step,[-x,-footing,a],[x,-footing,a],[x,0,a],[-x,0,a]);
      g.quad(step,[b,-footing,-z],[b,-footing,z],[b,0,z],[b,0,-z]);
    }
    g.quad(paper,[-x,h,-z],[x,h,-z],[x,h,z],[-x,h,z]);
  } else {
    g.box(tint(step,.912),0,-footing/2,0,w+.66,footing+.27,depth+.66);
    if (tier && !lod && footing>4.2) hillsidePlinth(g,w,depth,footing,tier);
    g.box(crown ? coffee : paper,0,h,0,w+.73,.61,depth+.84);
    if (tall) g.box(cap===3 ? edgeLight : trim,0,h-.58,0,w+.85,.22,depth+1.02);
  }
  if (tall && cap === 1) {
    tiledCaps(g, w, depth, h);
  } else if (tall && cap === 3) {
    // Yufu's riverfront towers have a hollow, brightly outlined crown.
    // Keep its openings and outline even when only a few pixels tall.
    for (const s of [-1,1]) {
      const a = s*z*.91;
      g.quad(edgeLight,[-x,h+2.18,a],[x,h+2.18,a],[x,h+2.77,a],[-x,h+2.77,a]);
      g.quad(edgeLight,[s*x,h+2.18,-a],[s*x,h+2.18,a],[s*x,h+2.77,a],[s*x,h+2.77,-a]);
      for (const i of [-1,0,1]) {
        const b = i*(x-.33);
        g.quad(trim,[b-.33,h,a],[b+.33,h,a],[b+.33,h+2.22,a],[b-.33,h+2.22,a]);
      }
    }
  } else if (!tall && cap === 0) {
    for (const side of [-1,1]) {
      const a = side*z, b = side*x, y = lod === 2 ? h : h+.31;
      g.quad(roofBlue,[-x,y,a],[x,y,a],[x*.61,h+2.39,0],[-x*.61,h+2.39,0]);
      g.triangle(roofBlue,[b,y,-z],[b,y,z],[b*.61,h+2.39,0]);
    }
  } else {
    const offset = cap === 2 ? .21*w : cap === 3 ? -.146*w : 0;
    const width = cap === 3 ? .632*w : .48*w;
    g.box(cap === 3 ? trim : wall,offset,h+1.42,0,width,2.88,depth*.57);
    if (lod !== 2) g.box(cap === 3 ? paper : trim,offset,h+2.78,0,width+.34,.31,depth*.6);
    if (tall) g.box(cap === 2 ? trim : paper,offset,h+3.18,0,w*.29,.72,depth*.48);
  }
  for (const s of [-1,1]) {
    const a = s*z, b = s*x;
    // The top two floors of the Yongan towers form a brown band above
    // the cream grid. Split the same window grid at a floor boundary.
    const levels = crown ? floors-2 : floors;
    g.bays(wall,[-x,0,a],[x,0,a],upper,columns,levels,western ? "curtain" : tall ? true : "grille");
    if (crown) g.bays(coffee,[-x,upper,a],[x,upper,a],h-upper,columns,floors,true,levels);
    g.bays(tint(wall,.92),[b,0,-z],[b,0,z],h,Math.round(depth/3.38),floors);
    if (western && lod !== 2) {
      for (const i of [-1,0,1]) {
        const u = i*x*.72;
        g.quad(trim,[u-.28,0,a+s*.12],[u+.28,0,a+s*.12],[u+.28,h,a+s*.12],[u-.28,h,a+s*.12]);
      }
    }
    if (lod) continue;
    // Tiled stairwells, horizontal balcony slabs and a recessed podium.
    if (style%3 !== 1) {
      for (let row = 3; row < floors; row += style%2 ? 4 : 5) {
        g.box(tint(wall,.82),0,row*3.04-.05,a,w+.09,.204,.589);
      }
    }
    g.box(tint(trim,.88),0,.33,a,w,.67,.48);
    g.box(trim,b*.945,h/2,0,.86,h+.65,depth+.8);
    if (tall && style%4 !== 2) {
      // Recessed stair and lift cores break up the long balcony fronts.
      g.box(trim,0,h/2,a,w*.175,h+1.3,1.32);
      const front = a+s*.68;
      g.bays(wall,[-w*.067,0,front],[w*.067,0,front],h,1,floors);
    }
  }
  if (tier && lod < 2) balconies(g,w,depth,floors,style,wall,trim,lod,tier);
}

export function buildSkyline(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie,
  town: TownBlock[], owns: (block: TownBlock, lot: Lot) => boolean, clearance: RoadClearance, jobs: StreamJobs) {
  const material = apartmentMaterial(ctx);
  const nearby = indexSamples(town.map(b => b.center));
  const stream = streamTiles(phys, jobs, SIZE, ctx.daylight.quality, "skyline", (i, j, lod) => {
    const geometry = new Building();
    const contacts = new NearbyContacts();
    const shadows: (Lot & { h: number })[] = [];
    const center = { x: (i+.5)*SIZE, z: (j+.5)*SIZE };
    let houses = 0;
    geometry.distant(() => {
      for (const index of nearby(center, SIZE*.71)) {
        const block = town[index];
        if (Math.floor(block.center.x/SIZE) !== i || Math.floor(block.center.z/SIZE) !== j) continue;
        const { district, flip, offset } = neighbourhood(index, SEED);
        const n = parcelsIn(block.span), quarter = quarterOf(block);
        // Claim inside-bend sites in the same order as their near models.
        const occupied: Lot[] = [];
        for (const side of [1,-1]) {
          if (block.span <= 10 || (side < 0 && block.riverside)) continue;
          for (let k=0; k<n; k++) {
            const p = block.road.at(block.origin + (k+.5)*block.span/n);
            const front = move(p,side*(block.half+6.3));
            front.yaw += side*Math.PI/2;
            const lot = { ...move(front,0,4.5),w:12.18,d:9.22 };
            if (!owns(block,lot) || !available(lot,clearance,occupied)) continue;
            occupied.push(lot);
            const id = homeId(index,district*4+k,side===flip,offset,block);
            geometry.place(front.x,map.elevation(front.x,front.z),front.z,front.yaw,
              () => houseOutline(geometry,quarter,id));
            houses++;
          }
        }
      }
    });
    for (const lot of apartmentLots(map,i,j,SIZE)) {
      const { x, z, w, d, yaw, base, footing, floors, style, tall, brightness } = lot;
      const palette = !tall ? walls[style%walls.length] : style%4===2 ? sandstone : walls[style%3];
      const wall = tint(palette,brightness);
      const trim = tall && style%4===2 ? coffee : trims[style%trims.length];
      geometry.place(x,base,z,yaw,() => apartment(geometry,w,d,footing,floors,style,wall,trim,lod,ctx.daylight.quality.tier));
      const height = floors*3.04 + footing;
      houses++;
      if (!lod) {
        contacts.add(x, z, bodies => bodies.box(x,base-footing+height/2,z,w,height,d,yaw));
        shadows.push({x,z,w,d,yaw,h:floors*3.04});
      }
    }
    if (!houses) return;
    const mesh = geometry.mesh(ctx.scene,"fengjie.apartments",material);
    for (const block of shadows) ctx.landscape.shade.add(mesh,block);
    mesh.alphaIndex = -10;
    mesh.freezeWorldMatrix();
    return { mesh, contacts };
  });
  return {
    get loaded() { return stream.loaded; },
    update: stream.update,
    dispose() { stream.dispose(); material.dispose(); },
  };
}
