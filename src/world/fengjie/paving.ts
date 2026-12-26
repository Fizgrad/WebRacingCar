import type { Asphalt } from "./roads";

const GUIDE = 20;
interface Point { x: number; z: number; index?: number; }
interface EdgePoint extends Point { y: number; }
interface Region {
  batch: Asphalt;
  owner: number;
  first: number;
  end: number;
  rank: number;
  outline: EdgePoint[];
  left: number;
  right: number;
  top: number;
  bottom: number;
  low: number;
  high: number;
  masks?: Region[];
}

function vertex(batch: Asphalt, i: number) {
  return { x: batch.x + batch.vertices[i*3], z: batch.z + batch.vertices[i*3+2], y: batch.vertices[i*3+1] };
}

function side(a: Point, b: Point, p: Point) {
  return (b.x-a.x)*(p.z-a.z) - (b.z-a.z)*(p.x-a.x);
}

// The part outside each edge of a convex mask is final. Only the inside
// needs the remaining cuts. Preserve the original face if the polygons miss.
function subtract(poly: Point[], mask: Point[], out: Point[][]) {
  const start = out.length;
  let part = poly;
  let a = mask[mask.length-1];
  for (const b of mask) {
    let lo = Infinity, hi = -Infinity;
    for (const p of part) {
      const d = side(a,b,p);
      lo = Math.min(lo,d);
      hi = Math.max(hi,d);
    }
    if (hi <= 1e-8) {
      out.length = start;
      out.push(poly);
      return;
    }
    if (lo < -1e-8) {
      const inside: Point[] = [], outside: Point[] = [];
      let p = part[part.length-1], d = side(a,b,p);
      for (const q of part) {
        const e = side(a,b,q);
        if (d*e < 0) {
          const t = d/(d-e);
          const cut = { x: p.x+(q.x-p.x)*t, z: p.z+(q.z-p.z)*t };
          inside.push(cut);
          outside.push(cut);
        }
        if (e >= 0) inside.push(q);
        if (e <= 0) outside.push(q);
        p = q;
        d = e;
      }
      out.push(outside);
      part = inside;
    }
    a = b;
  }
}

// A bounding box is loose on diagonal shoulders. Reject these pairs
// before creating any cut vertices, triangles or interpolated attributes.
function separate(poly: Point[], other: Point[]) {
  let a = poly[poly.length-1];
  for (let j = 0; j < poly.length; j++) {
    const b = poly[j];
    let i = 0;
    while (i < other.length && side(a,b,other[i]) <= 1e-8) ++i;
    if (i === other.length) return true;
    a = b;
  }
  return false;
}

// On graded slip roads, snap a new boundary vertex to the exact height
// of the edge it touches. Internal triangulation cuts retain their grade.
function joinHeight(p: Point, y: number, masks: Region[]) {
  let best = -1;
  for (const m of masks) {
    if (m.rank < best || p.x < m.left-1e-7 || p.x > m.right+1e-7 || p.z < m.top-1e-7 || p.z > m.bottom+1e-7) continue;
    let a = m.outline[m.outline.length-1];
    for (const b of m.outline) {
      if (Math.abs(side(a,b,p)) < 1e-7) {
        const dx = b.x-a.x, dz = b.z-a.z;
        const t = ((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz);
        if (t >= -1e-7 && t <= 1+1e-7) {
          y = a.y+(b.y-a.y)*t;
          best = m.rank;
          break;
        }
      }
      a = b;
    }
  }
  return y;
}

function trim({batch, first, end, masks}: Region, heights: Map<string,number>) {
  if (!masks) return;
  const {indices, vertices} = batch;
  const attributes = [batch.uv, batch.section, batch.control, batch.pavement, batch.deck];
  for (let i = first; i < end; i += 3) {
    const u = indices[i], v = indices[i+1], w = indices[i+2];
    const a = vertex(batch,u), b = vertex(batch,v), c = vertex(batch,w);
    const face = [a,b,c];
    let parts: Point[][] = [face];
    for (const mask of masks) {
      const next: Point[][] = [];
      for (const part of parts) subtract(part,mask.outline,next);
      parts = next;
      if (!parts.length) break;
    }
    if (parts.length === 1 && parts[0] === face) continue;
    indices[i] = -1;
    // Preserve road height and the shader's dash phase, wear, arrows and
    // bridge joints using the source triangle's barycentric coordinates.
    const area = side(a,b,c);
    const emit = (p: Point) => {
      if (p === a) return u;
      if (p === b) return v;
      if (p === c) return w;
      if (p.index !== undefined) return p.index;
      const j = vertices.length/3;
      const f = side(b,c,p)/area, g = side(c,a,p)/area, h = 1-f-g;
      // At a three-way cut all strips must meet the same highest-priority
      // edge. Keys quantize only the lookup (0.1 mm), not the coordinates.
      const key = Math.round(p.x*1e4) + "," + Math.round(p.z*1e4);
      const y = f*a.y+g*b.y+h*c.y;
      let height = heights.get(key);
      if (height === undefined || Math.abs(y-height) > .5) {
        height = joinHeight(p,y,masks);
        heights.set(key,height);
      }
      vertices.push(p.x-batch.x, height, p.z-batch.z);
      p.index = j;
      for (const d of attributes) {
        d.push(f*d[u*2]+g*d[v*2]+h*d[w*2], f*d[u*2+1]+g*d[v*2+1]+h*d[w*2+1]);
      }
      return j;
    };
    for (const part of parts) {
      const origin = emit(part[0]);
      let prev = emit(part[1]);
      for (let j = 2; j < part.length; j++) {
        const next = emit(part[j]);
        if (Math.abs(side(part[0],part[j-1],part[j])) > 1e-8) indices.push(origin,prev,next);
        prev = next;
      }
    }
  }
}

/** Partition the visible road surface at junctions once at map load.
 * Preserve full suspension strips underneath: trimming a wheel collider at
 * every paint boundary introduces unnecessary internal contact edges. */
export class Paving {
  private regions: Region[] = [];

  private add(batch: Asphalt, owner: number, first: number, count: number, rank: number, corners: number[]) {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    let low = Infinity, high = -Infinity;
    const outline = corners.map(i => {
      const p = vertex(batch,i), y = p.y;
      left = Math.min(left,p.x); right = Math.max(right,p.x);
      top = Math.min(top,p.z); bottom = Math.max(bottom,p.z);
      low = Math.min(low,y); high = Math.max(high,y);
      return p;
    });
    if (side(outline[0],outline[1],outline[2]) < 0) outline.reverse();
    this.regions.push({ batch, owner, first, end: first+count, rank, outline, left, right, top, bottom, low, high });
  }

  strip(batch: Asphalt, id: number, i: number, half: number) {
    const start = batch.indices.length-24;
    this.add(batch,id,start,6,0,[i-5,i,i+1,i-4]);
    this.add(batch,id,start+6,12,2+half,[i-4,i+1,i+3,i-2]);
    this.add(batch,id,start+18,6,0,[i-2,i+3,i+4,i-1]);
  }

  apron(batch: Asphalt, i: number) {
    this.add(batch,-1-this.regions.length,batch.indices.length-60,60,1,Array.from({length:20},(_,j) => i+1+j));
  }

  guide(batch: Asphalt, i: number) {
    this.add(batch,-1-this.regions.length,batch.indices.length-6,6,GUIDE,[i,i+1,i+3,i+2]);
  }

  finish() {
    // Asphalt takes precedence over gravel, and wider roads keep their
    // markings through a merge. Never cut a bridge with a street below.
    const list = this.regions.sort((a,b) => a.left-b.left);
    const changed = new Set<Asphalt>();
    for (let i = 0; i < list.length; ++i) {
      const a = list[i];
      for (let j = i+1; j < list.length && list[j].left < a.right; ++j) {
        const b = list[j];
        if (a.owner === b.owner || b.top >= a.bottom || a.top >= b.bottom ||
          a.low > b.high+.5 || b.low > a.high+.5 || (a.rank === GUIDE) !== (b.rank === GUIDE)) continue;
        if (separate(a.outline,b.outline) || separate(b.outline,a.outline)) continue;
        const lower = a.rank < b.rank || (a.rank === b.rank && a.owner < b.owner);
        const target = lower ? a : b, mask = lower ? b : a;
        (target.masks ??= []).push(mask);
        changed.add(target.batch);
      }
    }
    const heights = new Map<string,number>();
    const cuts = list.filter(r => r.masks).sort((a,b) => b.rank-a.rank || b.owner-a.owner);
    for (const r of cuts) trim(r,heights);
    for (const {indices} of changed) {
      let n = 0;
      for (let j = 0; j < indices.length; j += 3) {
        if (indices[j] < 0) continue;
        indices[n++] = indices[j];
        indices[n++] = indices[j+1];
        indices[n++] = indices[j+2];
      }
      indices.length = n;
    }
  }
}
