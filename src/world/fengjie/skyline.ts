import { ShaderMaterial } from "../../babylon";
import { Wall } from "../../render/occlusion";
import { registerWall } from "../../render/visibility";
import type { StreamJobs } from "../streamQueue";
import type { PhysicsWorld } from "../../physics/world";
import { daylightGLSL } from "../../render/daylight";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "../../render/relative";
import type { RenderContext } from "../../render/scene";
import { pane, red, slate, tint, tile, step, zinc } from "../county/palette";
import { shopFronts } from "../county/frontage";
import { houseOutline, quarterOf } from "../county/residences";
import type { RoadClearance } from "../../track/clearance";
import { move, type Lot } from "../county/street";
import type { TownBlock } from "../county/town";
import { indexSamples } from "../nearby";
import { Building } from "../county/signs";
import { coatingsGLSL } from "../county/coatings";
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
      varying vec3 p,n;
      ${windowsGLSL}
      ${coatingsGLSL}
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
          color=windows(grid,paint,n,-p);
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
        } else if (d<209. && horizonLimits.z>1.5 && paint.a<5.5) {
          // Unfenestrated plinths, exterior returns and rooftop cores
          // continue the same masonry as the apartment elevations.
          vec3 pos=p+cameraPosition;
          vec2 uv=abs(N.y)>.72 ? pos.xz : vec2(dot(pos.xz,vec2(N.z,-N.x)),pos.y);
          vec3 view=-p/d;
          vec3 finish=color;
          if(paint.a<2.5) {
            vec4 limestone=texture2D(noiseMap,uv*vec2(.042,.021));
            vec4 runoff=texture2D(noiseMap,uv*vec2(.192,.009));
            float damp=smoothstep(.38,.72,.6*limestone.b+.4*runoff.b);
            float grit=texture2D(noiseMap,uv*.251).r-.5;
            finish*=1.+.127*grit-.14*damp-.072*climate.z;
            vec2 pixel=vec2(.0013*d/max(.27,dot(N,view)));
            if(paint.a>1.5)finish=ceramic(finish,uv,pixel,N,view);
            else if(abs(N.y)<.25 && paint.r<.56 && paint.g<.53){
              // The lift joints in the foundation follow equal courses.
              float band=abs(fract(pos.y*.627)-.5);
              finish*=1.-.153*(1.-smoothstep(.002,.013+pixel.y,band))*.047/(.047+pixel.y);
            }
          } else if(paint.a<3.5)finish=metalCoat(color,paint.rgb,view,N,uv,d);
          else if(paint.a<4.5)finish=mix(color,reflection(view,N,.37),.46);
          color=mix(finish,color,smoothstep(68.,209.,d));
        }
        color*=valleyLight(p+cameraPosition);
        if(paint.a>5.5)color=mix(color,paint.rgb,1.-smoothstep(.36,.74,skyColor.g));
        float fog=valleyMist(p,cameraPosition);
        gl_FragColor=vec4(mix(softHighlights(color),airAlong(p,cameraPosition),fog),opacity);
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

// Baima's self-built homes face downhill. Keep both the tiled ridge and
// the low parapet of a drying terrace in the silhouette at every distance.
function riversideHome(g: Building, lot: Lot, footing: number, floors: number, style: number,
  brightness: number, lod: number, tier: number, ground: (offset: number) => number) {
  const { w,d } = lot, x = w/2, z = d/2, h = 3.04*floors;
  const columns = w>16 ? 5 : 3;
  const wall = tint(style%3===1 ? tile : paper, brightness);
  const roof = style%2 ? slate : roofBlue, pitched = style%3 !== 2;
  for (const sign of [-1,1]) {
    const a = sign*x, b = sign*z;
    g.quad(step,[-x,-footing,b],[x,-footing,b],[x,0,b],[-x,0,b]);
    g.quad(step,[a,-footing,-z],[a,-footing,z],[a,0,z],[a,0,-z]);
    g.bays(wall,[-x,0,b],[x,0,b],h,columns,floors);
    g.bays(tint(wall,.92),[a,0,-z],[a,0,z],h,2,floors);
    if (pitched) {
      const pitch = .39, eave = sign*(z+.52), ridge = h+pitch*z, edge = h-.52*pitch;
      g.triangle(wall,[a,h,-z],[a,h,z],[a,ridge,0]);
      g.quad(roof,[-x-.39,edge,eave],[x+.39,edge,eave],[x+.39,ridge,0],[-x-.39,ridge,0]);
      if (lod<2) g.box(slate,0,edge-.06,eave,w+.81,.14,.13);
    } else {
      g.quad(wall,[-x,h,b],[x,h,b],[x,h+.58,b],[-x,h+.58,b]);
      g.quad(wall,[a,h,-z],[a,h,z],[a,h+.58,z],[a,h+.58,-z]);
      if (lod<2) g.box(slate,0,h+.5,b,w+.15,.11,.18);
    }
  }
  if (!pitched) g.quad(zinc,[-x,h,-z],[x,h,-z],[x,h,z],[-x,h,z]);
  if (lod===2) return;
  // Keep the door on its terrace even where a downhill wall exposes the
  // stone base. The projecting landing doubles as the porch canopy.
  const sill = Math.min(ground(0)+.21,h-3.18), landing = Math.max(3.04,sill+2.76);
  g.box(wall,0,sill+1.12,-z-.06,w/columns*.82,2.92,.16);
  g.box(pane,0,sill+1.18,-z-.17,1.88,2.36,.1);
  g.box(step,0,sill-.47,-z-.5,2.57,.94,1.16);
  const width = w*(style%2 ? .53 : .81);
  g.box(wall,0,landing,-z-.6,width,.18,1.32);
  if (landing+1.2<h) {
    g.box(slate,0,landing+1.04,-z-1.19,width,.1,.1);
    for (const sign of [-1,1]) {
      g.box(slate,sign*(width/2-.08),landing+.57,-z-1.19,.12,.99,.12);
      g.box(slate,sign*(width/2-.08),landing+1.04,-z-.59,.1,.1,1.2);
    }
    if (!lod && tier) for (let k=-5;k<=5;k++) {
      g.box(zinc,width*k/12,landing+.55,-z-1.19,.049,.94,.049);
    }
  }
  if (lod) return;
  g.box(zinc,0,sill+1.18,-z-.24,.063,2.36,.055);
  for (const sign of [-1,1]) {
    g.box(red,sign*1.09,sill+1.33,-z-.175,.146,1.9,.045);
    g.box(slate,sign*(width/2-.16),(-footing+landing)/2,-z-1.07,.18,footing+landing,.18);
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
}

export function buildSkyline(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie,
  town: TownBlock[], owns: (block: TownBlock, lot: Lot) => boolean, clearance: RoadClearance, jobs: StreamJobs) {
  const material = apartmentMaterial(ctx);
  const nearby = indexSamples(town.map(b => b.center));
  const stream = streamTiles(phys, jobs, SIZE, ctx.daylight.quality, "skyline", (i, j, lod) => {
    const geometry = new Building();
    const contacts = new NearbyContacts();
    const shadows: (Lot & { h: number; base: number })[] = [];
    const center = { x: (i+.5)*SIZE, z: (j+.5)*SIZE };
    let houses = 0;
    geometry.distant(() => {
      for (const index of nearby(center, SIZE*.71)) {
        const block = town[index];
        if (Math.floor(block.center.x/SIZE) !== i || Math.floor(block.center.z/SIZE) !== j) continue;
        const quarter = quarterOf(block);
        for (const { front,id } of shopFronts(block,index,SEED,owns,clearance)) {
          geometry.place(front.x,map.elevation(front.x,front.z),front.z,front.yaw,
            () => houseOutline(geometry,quarter,id));
          houses++;
        }
      }
    });
    for (const lot of apartmentLots(map,i,j,SIZE)) {
      const { x, z, w, d, yaw, base, footing, floors, style, tall, brightness } = lot;
      const palette = !tall ? walls[style%walls.length] : style%4===2 ? sandstone : walls[style%3];
      const wall = tint(palette,brightness);
      const trim = tall && style%4===2 ? coffee : trims[style%trims.length];
      const tier = ctx.daylight.quality.tier;
      geometry.place(x,base,z,yaw,() => {
        const ground = (offset: number) => {
          const p = move(lot,offset,-d/2-.76);
          return map.elevation(p.x,p.z)-base;
        };
        if (floors<=4) return riversideHome(geometry,lot,footing,floors,style,brightness,lod,tier,ground);
        apartment(geometry,w,d,footing,floors,style,wall,trim,lod,tier);
        if (tier && lod < 2) balconies(geometry,w,d,floors,style,wall,trim,lod,tier,ground);
      });
      const height = floors*3.04 + footing;
      houses++;
      if (!lod) {
        contacts.add(x, z, bodies => bodies.box(x,base-footing+height/2,z,w,height,d,yaw));
        shadows.push({x,z,w,d,yaw,h:floors*3.04,base});
      }
    }
    if (!houses) return;
    const mesh = geometry.mesh(ctx.scene,"fengjie.apartments",material);
    for (const block of shadows) {
      ctx.landscape.shade.add(mesh,block);
      const {x,z,w,d,yaw,h,base} = block;
      if (h>4*3.04) registerWall(new Wall(mesh,x,z,yaw,w-.5,d-.5,base+.3,base+h-.3));
    }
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
