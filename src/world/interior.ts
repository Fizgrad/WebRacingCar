import { elevationGLSL } from "./elevation";
import { type Daylight } from "../render/daylight";
import { Scene, ShaderMaterial } from "../babylon";

/** Local-space lighting for the open hallway. Repeat the two rows of
 * fluorescent tubes in the mesh's own coordinates, even on mirrored bends. */
export function corridorMaterial(scene: Scene, light: Daylight) {
  const mat = new ShaderMaterial("memory.hall", scene, {
    vertexSource: `
      precision highp float;
      ${elevationGLSL}
      attribute vec3 position, normal;
      attribute vec4 color;
      uniform mat4 worldViewProjection, world;
      varying vec3 p, rgb, up;
      varying vec3 worldPos;
      void main() {
        p = vec3(abs(position.x)-15.5,position.yz);
        up = abs(normal);
        rgb = color.rgb;
        worldPos = (world*vec4(position,1.)).xyz;
        p.y -= elevation(worldPos.xz);
        gl_Position = worldViewProjection * vec4(position,1.);
      }`,
    fragmentSource: `
      precision highp float;
      uniform vec3 cameraPosition;
      uniform vec4 vFogInfos;
      uniform vec3 vFogColor, skyColor, sunColor;
      uniform sampler2D noiseMap;
      varying vec3 p, rgb, up;
      varying vec3 worldPos;
      void main() {
        float depth = distance(cameraPosition,worldPos);
        float x = min(abs(p.x+4.64),abs(p.x-1.57));
        float z = abs(mod(p.z+2.49,4.98)-2.49);
        vec3 delta = vec3(max(0.,x-1.),3.23-p.y,z);
        float lamp = 1. / (1. + .24*dot(delta,delta));
        float wall = min(6.54-p.x,13.32-abs(p.z));
        float pier = length(vec2(p.x+2.7,z))-.23;
        float trim = min(p.y-.18,3.4-p.y);
        vec3 c = rgb * (vec3(.30,.251,.206)+lamp*vec3(.96,.997,.701));
        if (up.y > .9 && p.y <= .181) {
          // Faded square carpet and contact underneath columns and skirtings.
          vec2 uv = p.xz*1.35;
          float seams = max(abs(fract(uv.x)-.5),abs(fract(uv.y)-.5));
          float ao = smoothstep(-.07,.89,min(wall,pier));
          c = vec3(.847,.692,.322)*(.18+.72*lamp+.38*lamp*lamp)*(.42+.58*ao);
          c *= 1.-.16*smoothstep(.47,.5,seams)*(1.-smoothstep(12.,29.,depth));
        } else if (up.y < .1) {
          float u = up.x>.5 ? p.z : p.x;
          float paper = cos(41.*u + .86*cos(24.*p.y));
          c *= (.59+.41*smoothstep(-.03,.53,trim))*(.97+.061*paper*(1.-smoothstep(18.,41.,depth)));
          c *= .88+.12*up.z;
        }
        vec2 uv = up.y>.9 ? p.xz : vec2(p.x+.721*p.z,p.y);
        vec4 fibres = texture2D(noiseMap,uv*.318);
        vec4 damp = texture2D(noiseMap,uv*.039);
        float openings = smoothstep(2.86,7.,-p.x) + smoothstep(8.23,13.3,abs(p.z));
        float grain = .927+.122*fibres.g+.18*(fibres.r-.5);
        c *= grain*(1.-.18*smoothstep(.48,.89,damp.b+.09*fibres.g));
        c += rgb*(.144*skyColor+.08*sunColor)*openings;
        if(p.y>3.49) c = rgb*skyColor*grain*(.81+.21*damp.g);
        if (rgb.r > 1.5) c = vec3(1.72,1.64,1.34);
        float fog = smoothstep(vFogInfos.y,vFogInfos.z,depth);
        gl_FragColor = vec4(mix(c,vFogColor,fog),1.);
      }`,
  }, {
    attributes: ["position", "normal", "color"],
    uniforms: ["world", "worldViewProjection", "cameraPosition"],
  });
  mat.backFaceCulling = false;
  light.bind(mat);
  return mat;
}
