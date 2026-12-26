import { RawTexture, Vector3, type Scene, type TransformNode } from "../babylon";
import type { Vec2 } from "../track/spline";
import type { Daylight } from "./daylight";

interface Block extends Vec2 { yaw: number; w: number; d: number; h: number }

// Two texels per metre. Keep the grid fixed in world space as the car
// moves. Only the central 160 m is sampled, with a margin for recentering.
const size = 384, span = size/2;

/** Orthographic footprints of sunlit blocks on the street. Project each
 * roof and its walls together. The union darkens overlapping shadows once. */
export function streetShade(scene: Scene, light: Daylight) {
  const blocks = new Map<TransformNode,Block[]>();
  const pixels = new Uint32Array(size*size);
  const bytes = new Uint8Array(pixels.buffer);
  const texture = RawTexture.CreateRGBATexture(bytes,size,size,scene,false,false);
  texture.wrapU = texture.wrapV = RawTexture.CLAMP_ADDRESSMODE;
  const frame = new Vector3();
  let dirty = true, dx = 0, dz = 0;

  function add(owner: TransformNode, block: Block) {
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
    const u = 2*(b.x-frame.x)+size/2, v = 2*(b.z-frame.y)+size/2;
    const length = Math.min(b.h, 51/Math.max(.1,Math.hypot(dx,dz)));
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    let start = size, end = 0;
    for (let i=0; i<8; i++) {
      const w = i&1 ? b.w : -b.w, d = i&2 ? b.d : -b.d;
      x[i] = u+w*c+d*s+(i&4 ? 2*length*dx : 0);
      z[i] = v-w*s+d*c+(i&4 ? 2*length*dz : 0);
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

  function update(p: Vec2) {
    const { sun, climate, quality } = light;
    if (!quality.tier || climate.x<.08) {
      frame.z = 0;
      return;
    }
    const h = Math.max(.43,sun.y);
    if (!dirty && frame.z && Math.abs(frame.x-p.x)<13 && Math.abs(frame.y-p.z)<13 &&
        Math.abs(dx+sun.x/h)<.012 && Math.abs(dz+sun.z/h)<.012) return;
    frame.set(Math.round(p.x),Math.round(p.z),1/span);
    dx = -sun.x/h;
    dz = -sun.z/h;
    dirty = false;
    pixels.fill(0);
    for (const group of blocks.values()) for (const b of group) {
      if (Math.abs(b.x-frame.x)<176 && Math.abs(b.z-frame.y)<176) project(b);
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
float streetShadow(vec2 position) {
  if (shadeFrame.z>0.) {
    vec2 relative = position-shadeFrame.xy;
    float strength = 1.-smoothstep(58.,80.,length(relative));
    if (strength>0.) {
      vec2 uv = relative*shadeFrame.z+.5;
      vec2 t = vec2(.34*shadeFrame.z,0.);
      float shadow = .25*(texture2D(shadeMask,uv+t.xy).r+texture2D(shadeMask,uv-t.xy).r+
                          texture2D(shadeMask,uv+t.yx).r+texture2D(shadeMask,uv-t.yx).r);
      return shadow*strength*climate.x*(1.-.63*climate.z);
    }
  }
  return 0.;
}
`;
