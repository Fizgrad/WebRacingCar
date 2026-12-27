import { RawTexture, Vector3, type Scene, type TransformNode } from "../babylon";
import type { Vec2 } from "../track/spline";
import type { Daylight } from "./daylight";

interface Block extends Vec2 { yaw: number; w: number; d: number; h: number }

interface Tree extends Vec2 { h: number; r: number; stem?: boolean }
interface Span { start: Vec2; end: Vec2; from: number; to: number; width: number }
type Caster = Block | Tree | Span;

// Four texels per metre. Keep the grid fixed in world space as the car
// moves. Only the central 160 m is sampled, with a margin for recentering.
const scale = 4, span = 192, size = span*scale;

/** Orthographic footprints of sunlit blocks on the street. Project each
 * roof and its walls together. The union darkens overlapping shadows once. */
export function streetShade(scene: Scene, light: Daylight) {
  const blocks = new Map<TransformNode,Caster[]>();
  const pixels = new Uint32Array(size*size);
  const bytes = new Uint8Array(pixels.buffer);
  const texture = RawTexture.CreateRGBATexture(bytes,size,size,scene,false,false);
  texture.wrapU = texture.wrapV = RawTexture.CLAMP_ADDRESSMODE;
  const frame = new Vector3();
  let dirty = true, dx = 0, dz = 0, tier = -1;

  function add(owner: TransformNode, block: Caster) {
    let list = blocks.get(owner);
    if (!list) {
      blocks.set(owner, list = []);
      owner.onDisposeObservable.addOnce(() => {
        blocks.delete(owner);
        dirty = true;
      });
    }
    list.push(block);
    dirty = true;
  }

  // The projection of a box is convex. Its leftmost and rightmost
  // intersections with each row give one continuous strip of pavement.
  const left = new Float32Array(size), right = new Float32Array(size);
  const x = new Float32Array(8), z = new Float32Array(8);
  function project(b: Block) {
    const u = scale*(b.x-frame.x)+size/2, v = scale*(b.z-frame.y)+size/2;
    const length = Math.min(b.h, 51/Math.max(.1,Math.hypot(dx,dz)));
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    let start = size, end = 0;
    for (let i=0; i<8; i++) {
      const w = i&1 ? b.w : -b.w, d = i&2 ? b.d : -b.d;
      x[i] = u+scale*(.5*(w*c+d*s)+(i&4 ? length*dx : 0));
      z[i] = v+scale*(.5*(d*c-w*s)+(i&4 ? length*dz : 0));
      start = Math.min(start,Math.ceil(z[i]));
      end = Math.max(end,Math.ceil(z[i]));
    }
    start = Math.max(0,start);
    end = Math.min(size,end);
    if (end<=start) return;
    left.fill(size,start,end);
    right.fill(0,start,end);
    for (let i=0; i<8; i++) for (let bit=1; bit<=4; bit*=2) {
      if (i&bit) continue;
      const j = i|bit;
      const lo = Math.max(start,Math.ceil(Math.min(z[i],z[j])));
      const hi = Math.min(end,Math.ceil(Math.max(z[i],z[j])));
      if (hi<=lo) continue;
      const slope = (x[j]-x[i])/(z[j]-z[i]);
      for (let row=lo;row<hi;row++) {
        const edge = x[i]+(row-z[i])*slope;
        left[row] = Math.min(left[row],edge);
        right[row] = Math.max(right[row],edge);
      }
    }
    for (let row=start; row<end; row++) {
      const a = Math.max(0,Math.ceil(left[row])), b = Math.min(size,Math.ceil(right[row]));
      if (a<b) pixels.fill(0xffffffff,row*size+a,row*size+b);
    }
  }

  // The leaf texture stays anchored to the crown, even when the tile
  // recentres. Dense patches block more light than their outer twigs.
  function crown(tree: Tree) {
    const a = tree.x-frame.x+tree.h*.71*dx, b = tree.z-frame.y+tree.h*.71*dz;
    const stretch = Math.hypot(dx,dz);
    const sin = dx/Math.max(.001,stretch), cos = dz/Math.max(.001,stretch);
    const w = Math.max(1,tree.r*scale), l = w*(1+.36*stretch);
    const u = scale*a+size/2, v = scale*b+size/2;
    if (u+l<0 || u-l>size || v+l<0 || v-l>size) return;
    if (tree.stem) {
      const h = tree.h*.63;
      project({x:tree.x,z:tree.z,h,w:Math.min(.37,.053*tree.h),d:.23,yaw:0});
    }
    // Break the outline into overlapping lobes. Use the planted root for
    // the phase so the pattern stays fixed when the mask recentres.
    const yaw = Math.sin(tree.x*.25+tree.z*.617)*3.1;
    const lastX = Math.min(size,u+l), lastZ = Math.min(size,v+l);
    for (let j=Math.max(0,Math.ceil(v-l)); j<lastZ; j++) {
      for (let i=Math.max(0,Math.ceil(u-l)); i<lastX; i++) {
        const across = ((i-u)*cos-(j-v)*sin)/w;
        const along = ((i-u)*sin+(j-v)*cos)/l;
        const d = across*across + along*along;
        if (d>=1.) continue;
        const gaps = Math.sin(11*along+5*across+yaw)*Math.sin(13*across-4*along);
        const lobes = Math.sin(6*along-yaw)*Math.cos(8*across+yaw);
        const shade = Math.min(1,1.36-1.29*d+.39*gaps+.32*lobes);
        const k = 4*(j*size+i);
        if (shade>0.) bytes[k] = Math.max(bytes[k],Math.round(218*shade));
      }
    }
  }

  // A soft footprint at the actual root is independent of the sunlit
  // crown. Stones also use this mask to sit firmly in a steep bank.
  function contact(tree: Tree) {
    const radius = scale*(tree.h>2 ? .41+.15*tree.r : .19+tree.r*1.31);
    const x = scale*(tree.x-frame.x)+size/2, z = scale*(tree.z-frame.y)+size/2;
    for (let j=Math.max(0,Math.ceil(z-radius));j<Math.min(size,z+radius);j++) {
      for (let i=Math.max(0,Math.ceil(x-radius));i<Math.min(size,x+radius);i++) {
        const r2 = ((i-x)**2+(j-z)**2)/(radius*radius);
        if (r2>=1) continue;
        const k = 4*(j*size+i);
        bytes[k] = Math.max(bytes[k],Math.round(253*(1-r2*r2)));
      }
    }
  }

  function beam(b: Span) {
    const x1 = b.start.x+dx*b.from, z1 = b.start.z+dz*b.from;
    const x2 = b.end.x+dx*b.to, z2 = b.end.z+dz*b.to;
    const x = (x1+x2)/2, z = (z1+z2)/2;
    const d = Math.hypot(x2-x1,z2-z1);
    if (Math.abs(x-frame.x)>span/2+d/2 || Math.abs(z-frame.y)>span/2+d/2) return;
    project({x,z,w:b.width,d,h:0,yaw:Math.atan2(x2-x1,z2-z1)});
  }

  function update(p: Vec2) {
    const { sun, climate, quality } = light;
    if (!quality.tier || climate.x<.08) {
      frame.z = 0;
      return;
    }
    const h = Math.max(quality.tier===2 ? .29 : .43,sun.y);
    if (!dirty && frame.z && tier===quality.tier && Math.abs(frame.x-p.x)<13 && Math.abs(frame.y-p.z)<13 &&
        Math.abs(dx+sun.x/h)<.012 && Math.abs(dz+sun.z/h)<.012) return;
    frame.set(Math.round(p.x),Math.round(p.z),1/span);
    dx = -sun.x/h;
    dz = -sun.z/h;
    dirty = false;
    tier = quality.tier;
    pixels.fill(0);
    for (const group of blocks.values()) for (const b of group) {
      if ("start" in b) {
        if (tier===2) beam(b);
      } else if (Math.abs(b.x-frame.x)<176 && Math.abs(b.z-frame.y)<176) {
        if ("yaw" in b) project(b);
        else if (tier===2) {
          if (b.h>2) crown(b);
          contact(b);
        }
      }
    }
    texture.update(bytes);
  }
  return { frame, texture, add, update };
}

export type StreetShade = ReturnType<typeof streetShade>;

// The same penumbra crosses the kerb, road paint and the car panels.
export const streetShadeGLSL = `
uniform sampler2D shadeMask;
uniform vec3 shadeFrame;
float streetShadow(vec2 position, vec2 eye) {
  if (shadeFrame.z>0.) {
    vec2 relative = position-shadeFrame.xy;
    // The fade follows the eye continuously. Only the texture window
    // snaps. In free photography the camera can fly outside the window.
    float strength = 1.-smoothstep(51.,71.,length(position-eye));
    strength *= 1.-smoothstep(83.,95.,max(abs(relative.x),abs(relative.y)));
    if (strength>0.) {
      vec2 uv = relative*shadeFrame.z+.5;
      vec2 t = vec2((horizonLimits.z>1.5 ? .129 : .34)*shadeFrame.z,0.);
      float shadow = .25*(texture2D(shadeMask,uv+t.xy).r+texture2D(shadeMask,uv-t.xy).r+
                          texture2D(shadeMask,uv+t.yx).r+texture2D(shadeMask,uv-t.yx).r);
      return shadow*strength*climate.x*(1.-.63*climate.z);
    }
  }
  return 0.;
}
`;
