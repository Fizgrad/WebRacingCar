import { forestBelt } from "./forestBelt";
import { Mesh, ShaderMaterial, VertexData } from "../../babylon";
import { daylightGLSL } from "../../render/daylight";
import { forestGLSL } from "../../render/forest";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "../../render/relative";
import type { RenderContext } from "../../render/scene";
import type { MapData } from "./network";
import type { Fengjie } from "./land";
import { RIDGE_JOIN, SNAP } from "./terrain";
import { buildTreeline } from "./treeline";

/** A continuous extension of the outer terrain ring. Both meshes snap by
 * exactly one cell and use the same surveyed heights along their boundary.
 * No camera-dependent displacement or moving strip of overlapping hills. */
export function buildRidges(ctx: RenderContext, map: Fengjie, relief: MapData["relief"]) {
  const { scene, daylight, landscape } = ctx;
  const belt = forestBelt(ctx,map);
  const source = {
    vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 color;
      uniform mat4 world;
      uniform vec3 sunDir;
      ${relativeGLSL}
      varying vec3 point, face;
      varying vec2 relief;
      #ifdef TREELINE
        attribute vec2 uv;
        varying vec2 root;
      #endif
      void main() {
        point = world[3].xyz + position;
        face = normal;
        // Signed rise three cells away in +X, -X, +Z, -Z. Shade gullies
        // from the actual relief and turn the light with the time of day.
        vec2 slope = mix(color.yw,color.xz,step(vec2(0.),sunDir.xz));
        float blocked = smoothstep(sunDir.y-.24,sunDir.y+.11,dot(slope,abs(sunDir.xz)));
        relief = vec2(clamp(-dot(color,vec4(2.)),-1.,1.),blocked);
        #ifdef TREELINE
          root = uv;
        #endif
        gl_Position = projectRelative(point-cameraPosition);
      }`,
    fragmentSource: `
      precision highp float;
      ${daylightGLSL}
      uniform vec3 cameraPosition;
      uniform float ridgeLimit;
      ${valleyMistGLSL}
      ${forestGLSL}
      varying vec3 point, face;
      varying vec2 relief;
      #ifdef TREELINE
        varying vec2 root;
      #endif
      void main() {
        vec3 p = point-cameraPosition;
        float range = length(p.xz);
        if (range >= ridgeLimit) discard;
        vec2 extent = abs(p.xz);
        float detail = smoothstep(${RIDGE_JOIN+48}.,${RIDGE_JOIN+216}.,max(extent.x,extent.y));
        float opacity = 1.-smoothstep(.80*ridgeLimit,ridgeLimit,range);
        #ifdef TREELINE
          // Trace two rows through the existing crown atlas. Silhouettes
          // stay anchored to the same metres as the trees on the slope.
          vec4 oak = texture2D(crowns,point.xz*.0041);
          vec4 tuft = texture2D(crowns,point.xz*.013+.021*root.y);
          float margin = smoothstep(0.,.082,min(root.x,1.-root.x));
          float h = (.294+.377*oak.b+.192*oak.a+.153*tuft.b+.092*tuft.a)*(.67+.33*margin);
          float feather = clamp(fwidth(root.y),.036,.21);
          opacity *= 1.-smoothstep(h-feather,h+feather,root.y);
          opacity *= margin*smoothstep(-.241,-.056,dot(normalize(face),normalize(p)));
          opacity *= detail*(1.-smoothstep(2070.,2560.,range));
          if (opacity<.012) discard;
        #endif
        vec3 land = mountainSurface(point,normalize(face),p,relief*detail);
        #ifdef TREELINE
          land *= .951+.071*tuft.b;
        #endif
        float fade = smoothstep(.66*ridgeLimit,.95*ridgeLimit,range);
        vec3 air = mix(airAlong(p,cameraPosition),zenith(normalize(p)),.24);
        gl_FragColor = vec4(mix(land,air,.6*fade),opacity);
      }`,
  };
  function surface(name: string, trees: boolean) {
    const mat = new ShaderMaterial(name,scene,source,{
      attributes: ["position","normal","color",...(trees ? ["uv"] : [])],
      uniforms: [...relativeUniforms], defines: trees ? ["#define TREELINE"] : [],
      needAlphaBlending:true,
    });
    mat.forceDepthWrite = !trees;
    mat.backFaceCulling = false;
    daylight.bind(mat);
    mat.setTexture("crowns",landscape.crowns);
    return mat;
  }
  const material = surface("fengjie.ridges",false);
  const trees = surface("fengjie.treeline",true);
  const treeline = buildTreeline(scene,trees);
  const mesh = new Mesh("fengjie.ridges",scene);
  mesh.material = material;
  // Blend only the distant edge over the sky, before apartment outlines.
  mesh.alphaIndex = -20;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;

  // Keep a bounded cache of immutable world samples. Even the 48 m
  // half-steps use the road cut and shoreline of the detailed terrain.
  const { step, west, north, heights } = relief;
  const cols = Math.floor((heights[0].length-1)*step/SNAP)+1;
  const rows = Math.floor((heights.length-1)*step/SNAP)+1;
  const sampled = new Float32Array(cols*rows).fill(NaN);
  function height(i: number, j: number) {
    if (i<0 || i>=cols || j<0 || j>=rows) return 0;
    const key = j*cols+i;
    if (Number.isNaN(sampled[key])) sampled[key] = map.elevation(west+i*SNAP,north+j*SNAP);
    return sampled[key];
  }

  let limit = 0;
  let positions = new Float32Array(0), normals = new Float32Array(0);
  let slopes = new Float32Array(0);
  let cells = new Uint16Array(0);
  function grid(distance: number) {
    limit = distance;
    // Include the boom, the photography radius, and half a snapped cell.
    const radius = Math.ceil((distance+192)/SNAP);
    const side = 2*radius+1;
    const points: number[] = [], indices: number[] = [], roots: number[] = [];
    const ids = new Int32Array(side*side).fill(-1);
    function vertex(i: number,j: number) {
      const slot = (i+radius)+(j+radius)*side;
      if (ids[slot]<0) {
        ids[slot] = points.length/3;
        points.push(i*SNAP,0,j*SNAP);
      }
      return ids[slot];
    }
    const inner = RIDGE_JOIN/SNAP;
    for (let j=-radius;j<radius;j++) for (let i=-radius;i<radius;i++) {
      if (Math.max(Math.abs(i+.5),Math.abs(j+.5))<inner) continue;
      if ((i+.5)**2+(j+.5)**2 > (radius+.75)**2) continue;
      const a=vertex(i,j), b=vertex(i,j+1), c=vertex(i+1,j), d=vertex(i+1,j+1);
      indices.push(a,b,c,c,b,d);
      // Include a full grid step beyond the fade and the photo radius.
      if (i*i+j*j <= 58*58) roots.push(a,b,c);
    }
    positions = Float32Array.from(points);
    normals = new Float32Array(positions.length);
    slopes = new Float32Array(points.length/3*4);
    cells = Uint16Array.from(roots);
    return indices;
  }

  // Reuse local gradients until a different part of the survey takes
  // their place. One 48 m step normally changes only the outer strips.
  const keys = new Int32Array(256*256).fill(-2147483648);
  const gradients = new Float32Array(6*keys.length);
  function follow(x: number,z: number) {
    const cx = Math.round(x/SNAP)*SNAP, cz = Math.round(z/SNAP)*SNAP;
    belt.follow(cx,cz);
    const range = daylight.quality.streamRange.ridge;
    const visible = daylight.quality.visibleRange.ridge;
    material.setFloat("ridgeLimit",visible);
    trees.setFloat("ridgeLimit",visible);
    if (range===limit && mesh.position.x===cx && mesh.position.z===cz) return;
    const indices = range===limit ? undefined : grid(range);
    mesh.position.set(cx,0,cz);
    const col = (cx-west)/SNAP, row = (cz-north)/SNAP;
    for (let k=0,t=0;k<positions.length;k+=3,t+=4) {
      const i = col+positions[k]/SNAP, j = row+positions[k+2]/SNAP;
      const y = positions[k+1] = height(i,j);
      const slot = (i&255)+((j&255)<<8), start = 6*slot, key = (j<<16) | (i&65535);
      if (keys[slot] !== key) {
        keys[slot] = key;
        gradients[start] = (height(i-1,j)-height(i+1,j))/(2*SNAP);
        gradients[start+1] = (height(i,j-1)-height(i,j+1))/(2*SNAP);
        gradients[start+2] = (height(i+3,j)-y)/(3*SNAP);
        gradients[start+3] = (height(i-3,j)-y)/(3*SNAP);
        gradients[start+4] = (height(i,j+3)-y)/(3*SNAP);
        gradients[start+5] = (height(i,j-3)-y)/(3*SNAP);
      }
      normals[k] = gradients[start];
      normals[k+1] = 1;
      normals[k+2] = gradients[start+1];
      for (let s=0;s<4;s++) slopes[t+s] = gradients[start+2+s];
    }
    if (indices) {
      const data = new VertexData();
      data.positions = positions;
      data.normals = normals;
      data.colors = slopes;
      data.indices = Uint16Array.from(indices);
      data.applyToMesh(mesh,true);
    } else {
      mesh.updateVerticesData("position",positions);
      mesh.updateVerticesData("normal",normals);
      mesh.updateVerticesData("color",slopes);
    }
    treeline.update(cx,cz,positions,normals,slopes,cells);
  }
  return { follow, dispose() { belt.dispose(); treeline.dispose(); mesh.dispose(); material.dispose(); } };
}
