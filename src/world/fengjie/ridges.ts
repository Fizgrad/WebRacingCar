import { Mesh, ShaderMaterial, VertexData } from "../../babylon";
import { daylightGLSL } from "../../render/daylight";
import { relativeGLSL, relativeUniforms } from "../../render/relative";
import type { RenderContext } from "../../render/scene";
import type { MapData } from "./network";
import type { Fengjie } from "./land";

/** A single coarsely sampled terrain window behind the high-detail grid.
 * Keep the elevation survey's original 96 m lattice in world coordinates.
 * Only compress depth, preserving each vertex's real viewing angle. */
export function buildRidges({ scene, daylight }: RenderContext, map: Fengjie, relief: MapData["relief"]) {
  const material = new ShaderMaterial("fengjie.ridges",scene,{
    vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      uniform mat4 world;
      ${relativeGLSL}
      varying vec3 offset, face;
      void main() {
        vec3 p = relativePoint(world,position);
        float d = length(p.xz);
        face = normal;
        // Hide both rims in the same atmospheric band as the close ground.
        float reveal = smoothstep(431.,746.,d)*(1.-smoothstep(3010.,3850.,d));
        p.y = mix(min(p.y,-58.),p.y,reveal);
        offset = p;
        float l = max(1.,length(p));
        float r = 612. + 171.*(1.-exp(-.00089*max(0.,l-612.)));
        gl_Position = projectRelative(p*min(1.,r/l));
      }`,
    fragmentSource: `
      precision highp float;
      ${daylightGLSL}
      uniform sampler2D noiseMap;
      uniform vec3 cameraPosition;
      varying vec3 offset, face;
      void main() {
        float d = length(offset.xz);
        if (d < 457.) discard;
        vec3 dir = normalize(offset);
        vec3 N = normalize(face);
        float slope = max(0.,dot(N,sunDir));
        float glow = pow(max(0.,dot(dir,sunDir)),6.);
        float high = smoothstep(-.017,.166,dir.y);
        float basin = 1.-smoothstep(-.029,.065,dir.y);
        vec2 world = offset.xz + cameraPosition.xz;
        vec4 rock = texture2D(noiseMap,world*.000217);
        float fold = .26*(rock.b-.49)+.12*(rock.g-.5);
        vec3 stone = skyColor*vec3(.147,.308,.392)*(.95+fold) + sunColor*(.019+.139*slope);
        stone *= mix(.8,1.03,smoothstep(-.031,.16,dir.y));
        vec3 ridge = mix(stone,haze,.31+.48*smoothstep(600.,3630.,d));
        ridge += sunColor*glow*(.057+.082*high);
        vec3 veil = mix(haze,skyColor,.135*high);
        float visible = smoothstep(491.,754.,d)*(1.-smoothstep(2790.,3740.,d));
        visible *= (1.-.23*climate.y-.11*climate.z)*(.95-.31*basin);
        visible *= smoothstep(-.043,.065+.025*climate.y,dir.y+fold*.081);
        gl_FragColor = vec4(mix(veil,ridge,visible),1.);
      }`,
  },{attributes:["position","normal"],uniforms:[...relativeUniforms]});
  material.backFaceCulling = false;
  daylight.bind(material);
  const mesh = new Mesh("fengjie.ridges",scene);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;

  const { step, west, north, heights } = relief;
  const cols = heights[0].length, rows = heights.length;
  const sampled = new Float32Array(cols*rows).fill(NaN);
  const radius = Math.ceil(3850/step)+3, side = radius*2+1;
  const vertices = new Float32Array(side*side*3), normals = new Float32Array(vertices.length);
  const indices: number[] = [];
  for (let j = 0; j < side; ++j) for (let i = 0; i < side; ++i) {
    const k = j*side+i;
    vertices[k*3] = (i-radius)*step;
    vertices[k*3+2] = (j-radius)*step;
    if (i && j) indices.push(k-side-1,k-1,k-side,k-side,k-1,k);
  }

  function height(i: number, j: number): number {
    if (i < 0 || i >= cols || j < 0 || j >= rows) return 0;
    const key = j*cols + i;
    if (Number.isNaN(sampled[key])) sampled[key] = map.ground(west+i*step,north+j*step,undefined);
    return sampled[key];
  }
  let col = Infinity, row = Infinity;
  function follow(x: number,z: number) {
    const i = Math.round((x-west)/(4*step))*4, j = Math.round((z-north)/(4*step))*4;
    if (i === col && j === row) return;
    const first = !Number.isFinite(col);
    col = i;
    row = j;
    mesh.position.set(west+i*step,0,north+j*step);
    for (let v=0,k=0; v<side; v++) {
      for (let u=0; u<side; u++,k+=3) {
        const a = i+u-radius, b = j+v-radius;
        vertices[k+1] = height(a,b);
        normals[k] = height(a-1,b) - height(a+1,b);
        normals[k+1] = step*2;
        normals[k+2] = height(a,b-1) - height(a,b+1);
      }
    }
    if (first) {
      const data = new VertexData();
      data.positions = vertices;
      data.normals = normals;
      data.indices = indices;
      data.applyToMesh(mesh,true);
    } else {
      mesh.updateVerticesData("position",vertices);
      mesh.updateVerticesData("normal",normals);
    }
  }
  return { follow, dispose() { mesh.dispose(); material.dispose(); } };
}
