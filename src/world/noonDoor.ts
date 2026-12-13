import { Scene, ShaderMaterial, TransformNode } from "../babylon";
import { daylightGLSL, type Daylight } from "../render/daylight";
import { doorway } from "./fragments";
import { Props, blush, brass, chalk, ivory, oak, warm } from "./props";
import type { Tint } from "./sceneryMesh";

/** It is always midday on the other side. Parallax is calculated here, on
 * the pane, so this little view needs no second camera or render target. */
export function otherSide(scene: Scene, light: Daylight) {
  const mat = new ShaderMaterial(
    "memory.noon",
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 world, worldViewProjection;
      varying vec3 p;
      varying vec2 uv;
      void main() {
        p = (world*vec4(position,1.)).xyz;
        uv = vec2(position.x/4.42+.5, position.y/8.4);
        gl_Position = worldViewProjection*vec4(position,1.);
      }`,
      fragmentSource: `
      precision highp float;
      ${daylightGLSL}
      varying vec3 p;
      varying vec2 uv;
      uniform vec3 cameraPosition, wind;
      uniform vec4 vFogInfos;
      uniform sampler2D noiseMap;
      void main() {
        vec3 ray = normalize(p-cameraPosition);
        vec2 t = uv + vec2(ray.x-.41*ray.z,ray.y)*.18;
        vec2 q = t*vec2(.127,.44) + vec2(wind.x*1.8,.163);
        vec4 weather = texture2D(noiseMap,q);
        vec4 grain = texture2D(noiseMap, q*3.21);
        float clouds = weather.b*.51 + weather.g*.28 + grain.b*.21;
        float rim = smoothstep(.41,.58,clouds);
        vec3 sky = mix(vec3(.96,.99,.92),vec3(.208,.658,.886),smoothstep(.16,.98,t.y));
        sky = mix(sky, vec3(1.,.988,.968), rim);
        float hill = t.y - .223 - .072*sin(t.x*3.473+1.74) - .036*(grain.b-.5);
        vec3 turf = mix(vec3(.763,.903,.321),vec3(.307,.548,.173),smoothstep(0.,.23,-hill));
        turf += .081*(grain.r-.47);
        vec3 c = mix(turf,sky,smoothstep(-.008,.004,hill));
        float halo = min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)*2.);
        c += vec3(.437,.327,.263)*exp(-halo*27.);
        float fog = smoothstep(vFogInfos.y,vFogInfos.z,distance(cameraPosition,p));
        gl_FragColor = vec4(mix(c,haze,fog),1.);
      }`,
    },
    { attributes: ["position"], uniforms: ["world", "worldViewProjection", "cameraPosition"] },
  );
  mat.backFaceCulling = false;
  light.bind(mat);
  return mat;
}

/** A six-panel door with a working threshold but no wall, seen from
 * either side. Normalized dimensions match the view through the casing. */
export function noonDoor(root: TransformNode, surface: ShaderMaterial, noon: ShaderMaterial) {
  doorway(root, surface, 4.42, 8.4, false, noon);
  const door = new Props();
  const paint: Tint = [0.54, 0.233, 0.232];

  door.box(paint, 2.198, 4.061, 0, 4.395, 8.116, 0.214);
  for (const d of [-1, 1]) {
    for (const x of [1.16, 3.236]) {
      for (const [y, h] of [
        [1.74, 2.496],
        [4.886, 2.824],
        [7.214, 0.89],
      ]) {
        door.box(blush, x, y, d * 0.116, 1.693, h, 0.132);
        door.box(paint, x, y, d * 0.182, 1.504, h - 0.192, 0.083);
      }
    }
    door.disc(brass, [3.941, 3.456, d * 0.218], 0.216, 0.08, "z");
    door.soft(brass, 3.94, 3.456, d * 0.446, 0.434, 0.434, 0.53, 0.87, 10, 6);
    for (const y of [1.151, 4.523, 6.981]) door.box(oak, 0.014, y, 0, 0.235, 0.568, 0.44);
  }
  const leaf = door.mesh(root.getScene(), root.name + ".door", surface);
  leaf.parent = root;
  leaf.position.set(-2.175, 0, -0.247);
  leaf.rotation.y = 1.936;

  const stairs = new Props();
  for (let i = 0; i < 5; i++) {
    const w = 5.833 + 0.318 * i;
    const y = -0.382 * i;
    const z = -0.347 - i * 0.693;
    stairs.box(chalk, 0, y - 0.213, z, w, 0.422, 0.75);
    stairs.box(ivory, 0, y - 0.056, z - 0.302, w + 0.075, 0.108, 0.174);
    stairs.box(warm, 0, y - 0.187, z - 0.389, w - 0.152, 0.045, 0.092);
  }
  stairs.mesh(root.getScene(), root.name + ".landing", surface).parent = root;
}
