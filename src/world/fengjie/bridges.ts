import { ShaderMaterial, TransformNode } from "../../babylon";
import { SceneryBodies } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import { daylightGLSL } from "../../render/daylight";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "../../render/relative";
import type { RenderContext } from "../../render/scene";
import { Finish, SceneryMesh, type Tint } from "../sceneryMesh";
import type { Network } from "./network";
import { zhengTong } from "./zhengtong";
import { curvedBridge } from "./viaduct";
import { qingShui } from "./qingshui";
import { trafficIsland } from "./island";

/** The far bank and bridge pylons stay legible beyond the street furniture. */
export function riverMaterial({ scene, daylight }: RenderContext, kind: "riverfront" | "ringPaint" | "garden" = "riverfront") {
  const markings = kind === "ringPaint";
  const mat = new ShaderMaterial("fengjie."+kind, scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position,normal;
      attribute vec4 color;
      #ifdef GARDEN
        attribute vec2 uv;
        varying vec2 garden;
      #endif
      uniform mat4 world;
      ${relativeGLSL}
      varying vec3 point,face;
      varying vec4 paint;
      void main() {
        point = relativePoint(world,position);
        face = mat3(world)*normal;
        paint = color;
        #ifdef GARDEN
          float shade = 1.-smoothstep(.74,3.36,abs(length(position.xz)-uv.y));
          garden = vec2(uv.x,step(.01,uv.y)*shade*(1.-smoothstep(1.2,5.5,position.y)));
        #endif
        gl_Position = projectRelative(point);
      }`,
    fragmentSource: `
      precision highp float;
      ${daylightGLSL}
      ${valleyMistGLSL}
      uniform vec3 cameraPosition;
      #ifdef GARDEN
        uniform sampler2D noiseMap;
        varying vec2 garden;
      #endif
      varying vec3 point,face;
      varying vec4 paint;
      void main() {
        vec3 n = normalize(face);
        if (dot(n,point)>0.) n = -n;
        float sun = max(0.,dot(n,sunDir));
        vec3 c = paint.rgb*(.154 + skyColor*(.61+.26*n.y)+sunColor*(.082+.62*sun));
        float dusk = 1.-smoothstep(.23,.736,climate.x);
        if (paint.a > 5.5 && paint.a < 6.5) c=mix(c,vec3(1.56,1.185,.617),dusk);
        if (paint.a > 1.5 && paint.a < 2.5) {
          float catchLight = (1.-smoothstep(14.,69.,length(point)))*dusk;
          c+=paint.rgb*(.67+catchLight*.77)*dusk;
        }
        float dist = length(point);
        #ifdef GARDEN
          // Vary leaf and stone colour in world metres. Mips and the same
          // light direction keep the two garden meshes visually aligned.
          vec3 p = point+cameraPosition;
          vec2 uv = p.xz + vec2(.52,-.74)*p.y;
          vec4 m = texture2D(noiseMap,uv*.19);
          vec4 fleck = texture2D(noiseMap,uv*.041);
          float variation = .27*(m.r-.5)+.37*(m.g-.5)+.36*(fleck.b-.5)-.16*m.a;
          c *= 1.+mix(.059,1.,garden.x)*variation*(1.-smoothstep(38.,91.,dist));
          c *= 1.-.37*garden.y*climate.x;
          c += paint.rgb*vec3(.631,.374,.148)*garden.y*dusk;
          if (paint.a>1.5 && paint.a<2.5) c*=1.-.44*dusk;
        #endif
        float fog = valleyMist(dist,point.y+cameraPosition.y);
        float opacity = ${markings ? "1.-smoothstep(136.,225.,dist)" : "1."};
        #ifdef RING_PAINT
          if (paint.g < .01) {
            vec3 pool = mix(vec3(.034,.039,.062),vec3(.948,.633,.356),dusk);
            gl_FragColor = vec4(pool,paint.r*mix(.46,.076,dusk)*opacity*(1.-fog));
            return;
          }
        #endif
        gl_FragColor = vec4(mix(softHighlights(c),haze,fog),opacity);
      }`,
  }, {
    attributes: ["position", "normal", "color", ...(kind === "garden" ? ["uv"] : [])], uniforms: [...relativeUniforms],
    defines: kind === "garden" ? ["#define GARDEN"] : markings ? ["#define RING_PAINT"] : [],
    needAlphaBlending: markings,
  });
  daylight.bind(mat);
  mat.backFaceCulling = false;
  return mat;
}

const ivory: Tint = [.89, .85, .76];
const concrete: Tint = [.67, .65, .63];
const blue: Tint = [.16, .39, .51];
const steel: Tint = [.30, .42, .49];
const gold: Tint = [1, .64, .26, Finish.enamel];
const light: Tint = [1, .898, .681, Finish.lamp];

// Two fans on either side of each A tower. The distance between the
// pylons is the 460 m main span. Heights are compressed with the terrain.
function kuimen(g: SceneryMesh, z: number) {
  g.box(concrete, 0, -23, z, 36, 6, 14);
  g.box(steel, 0, -20.5, z, 35, 1.4, 13);
  for (const side of [-1, 1]) {
    const x = side * 13.8;
    g.beam(concrete, [x * 1.23, -21, z], [x, 0, z], 5.1, 6.1);
    g.beam(ivory, [x, -1, z], [side * 2.45, 77, z], 4.1, 5.1);
    g.beam(ivory, [side * 2.45, 76, z], [side * 1.22, 104, z], 3.52, 4.7);
    for (const direction of [-1, 1]) {
      // Sockets sit outside the crash barrier, leaving the lanes clear.
      for (let j = 0; j < 16; j++) {
        const along = direction * (31 + j * 11.5);
        const up = 43 + 3.84 * j;
        const tx = side * (up < 77 ? 13.8 - up * 11.35 / 77 : 2.45 - (up - 77) * .046);
        g.beam(blue, [tx, up, z + direction * 2.19], [side * 9.98, .23, z + along], .235);
        g.box(concrete, side * 9.98, .29, z + along, .66, 1.3, 1.27);
      }
    }
  }
  g.box(ivory, 0, 75.6, z, 7.8, 4.7, 5.1);
  g.box(ivory, 0, 18.7, z, 22.8, 3.4, 4.85);
  g.box(blue, 0, 16.96, z, 20.6, .46, 4.35);
  g.box(steel, 0, -2, z, 28, 3.5, 5.94);
  g.box(gold, 0, 104.45, z, 5.24, 1.1, 4.64);
}

export function buildBridges(ctx: RenderContext, phys: PhysicsWorld, map: Network, material: ShaderMaterial) {
  const root = new TransformNode("fengjie.bridges", ctx.scene);
  const bodies = new SceneryBodies(phys);
  // The white rings and turning arrows sit only 2 cm above the asphalt.
  // Match its slope bias so it cannot cover them from a grazing angle.
  const ringPaint = riverMaterial(ctx,"ringPaint");
  const garden = riverMaterial(ctx,"garden");
  ringPaint.zOffset = ctx.landscape.road.zOffset;
  for (const p of map.islands) {
    const entries = map.roads.filter(r => r.zone === "roundabout")
      .map(r => r.points[0]).filter(q => Math.hypot(q.x-p.x, q.z-p.z) < p.radius + 10)
      .map(q => Math.atan2(q.x-p.x, q.z-p.z));
    const { island, silhouette, markings, collision } = trafficIsland(p, entries, bodies);
    const model = island.mesh(ctx.scene, "fengjie.island", garden);
    const far = silhouette.mesh(ctx.scene, "fengjie.island.far", garden);
    far.parent = model;
    model.addLODLevel(88, far);
    for (const mesh of [model, markings.mesh(ctx.scene, "fengjie.ringPaint", ringPaint)]) {
      mesh.parent = root;
      mesh.position.set(p.x, p.y, p.z);
      mesh.addLODLevel(mesh === model ? 354 : 235, null);
      mesh.freezeWorldMatrix();
    }
    if (collision) bodies.mesh(model,...collision.collisionData());
  }
  for (const road of map.roads) {
    if (road.zone !== "bridge") continue;
    const g = new SceneryMesh();
    const { x, y, z, yaw } = road.at(road.length / 2);
    if (road.viaduct) {
      const { origin, collision } = curvedBridge(g, road);
      const span = g.mesh(ctx.scene, "fengjie." + road.name, material);
      span.parent = root;
      span.position.set(origin.x, origin.y, origin.z);
      span.freezeWorldMatrix();
      bodies.mesh(span, ...collision);
      continue;
    }
    if (road.crossing) {
      const structure = road.arch ? zhengTong(g, road, bodies) : qingShui(g, road, bodies);
      const span = g.mesh(ctx.scene, "fengjie." + road.name, material);
      span.parent = root;
      span.position.set(x, y, z);
      span.rotation.y = yaw;
      span.freezeWorldMatrix();
      bodies.mesh(span, ...structure);
      continue;
    }
    const length = road.length - 2 * road.apron, half = road.half;
    const large = road === map.bridge;
    g.box(steel, 0, -1.51, 0, half * 2 - 1, 2.34, length);
    g.box(concrete, 0, -.38, 0, half * 2 + 2.5, .72, length);
    for (const side of [-1, 1]) {
      const dx = (half + .36) * side;
      g.box(ivory, dx, .392, 0, .66, .82, length);
      g.box(blue, dx, .73, 0, .685, .162, length);
      g.box(steel, dx, 1.082, 0, .13, .127, length);
      bodies.box(x + dx * Math.cos(yaw), y + .55, z - dx * Math.sin(yaw), .66, 1.22, length, yaw);
      for (let a = -length / 2; a < length / 2; a += 4) {
        g.box(steel, dx, .911, a, .12, .37, .12);
        g.box(gold, dx - side * .337, .56, a, .042, .125, .256);
      }
      for (let a = -length / 2 + 9; a < length / 2; a += 42) {
        g.box(steel, dx, 4.37, a, .154, 8.73, .164);
        g.beam(steel, [dx, 8.25, a], [dx - side * 1.8, 9.17, a], .135);
        g.box(blue, dx - side * 2.21, 9.18, a, 1.46, .17, .54);
        g.box(light, dx - side * 2.21, 9.04, a, 1.39, .145, .55);
      }
    }
    if (large) {
      kuimen(g, -230);
      kuimen(g, 230);
    } else {
      // Bridge coordinates are relative to the deck. End each pier inside
      // its cap, keeping the foot half a metre below the waterline.
      const capY = -3;
      for (let a = -length / 2 + 46; a < length / 2; a += 84) {
        g.beam(concrete, [0, -y - .5, a], [0, capY, a], half * 1.64, 4.9);
        g.box(ivory, 0, capY, a, half * 1.89, 2.45, 6.16);
      }
    }
    const span = g.mesh(ctx.scene, "fengjie." + road.name, material);
    span.parent = root;
    span.position.set(x, y, z);
    span.rotation.y = yaw;
    span.freezeWorldMatrix();
  }
  return {
    dispose() {
      bodies.dispose();
      root.dispose(false, false);
      ringPaint.dispose();
      garden.dispose();
    },
  };
}
