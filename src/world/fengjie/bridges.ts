import { ShaderMaterial, TransformNode } from "../../babylon";
import { SceneryBodies } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import { coatingsGLSL } from "../county/coatings";
import { concreteGLSL } from "./concrete";
import { daylightGLSL } from "../../render/daylight";
import { coverageGLSL, relativeGLSL, relativeUniforms, valleyMistGLSL } from "../../render/relative";
import type { RenderContext } from "../../render/scene";
import { Finish, SceneryMesh, type Tint, type Vertex } from "../sceneryMesh";
import type { Network } from "./network";
import { Props } from "../props";
import { kuimen } from "./kuimen";
import { meixi } from "./meixi";
import { zhengTong } from "./zhengtong";
import { curvedBridge } from "./viaduct";
import { qingShui } from "./qingshui";
import { trafficIsland } from "./island";

/** The far bank and bridge pylons stay legible beyond the street furniture. */
export function riverMaterial({ scene, daylight }: RenderContext, kind: "riverfront" | "ringPaint" | "garden" | "vessel" = "riverfront") {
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
      varying vec3 point,face,local;
      varying vec4 paint;
      void main() {
        point = relativePoint(world,position);
        face = mat3(world)*normal;
        local = position;
        paint = color;
        #ifdef GARDEN
          float shade = 1.-smoothstep(.74,3.36,abs(length(position.xz)-uv.y));
          garden = vec2(uv.x,step(.01,uv.y)*shade*(1.-smoothstep(1.2,5.5,position.y)));
        #endif
        gl_Position = projectRelative(point);
      }`,
    fragmentSource: `
      #ifdef BRIDGE_DERIVATIVES
        #extension GL_OES_standard_derivatives : enable
      #endif
      precision highp float;
      ${daylightGLSL}
      ${valleyMistGLSL}
      ${kind === "vessel" ? coverageGLSL : ""}
      uniform vec3 cameraPosition;
      #if !defined(GARDEN) && !defined(RING_PAINT)
        ${coatingsGLSL}
        ${concreteGLSL}
      #endif
      #ifdef GARDEN
        varying vec2 garden;
      #endif
      varying vec3 point,face,local;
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
        #if !defined(GARDEN) && !defined(RING_PAINT)
          vec2 uv = abs(n.y)>.7 ? local.xz : vec2(local.x+local.z,local.y);
          vec3 eye = -normalize(point);
          #ifdef VESSEL
            // Keep the waterline and rain streaks on the moving hull.
            if(horizonLimits.z>1.5 && paint.a<1.5){
              vec4 fleck=texture2D(noiseMap,uv*vec2(.17,.014));
              float scale=(1.-smoothstep(.31,1.62,local.y))*(.3+.7*fleck.g);
              c=metalCoat(c,paint.rgb,eye,n,uv,dist);
              c*=1.-scale*vec3(.41,.48,.43)-.09*fleck.a;
            }
          #else
            if(horizonLimits.z>1.5 && paint.a<1.5){
              float stone=1.-smoothstep(.106,.207,abs(paint.r-paint.b));
              c=mix(c,castConcrete(c,eye,n,uv,point.y+cameraPosition.y,dist),stone);
            }
          #endif
          if (horizonLimits.z>.5 && horizonLimits.z<1.5 && paint.a<1.5) {
            vec3 pos = point+cameraPosition;
            vec2 uv = abs(n.y)>.7 ? pos.xz : vec2(pos.x+.71*pos.z,pos.y);
            vec4 pore = texture2D(noiseMap,uv*.137);
            vec4 grime = texture2D(noiseMap,uv*vec2(.052,.0031));
            float oxidation = smoothstep(.52,.81,grime.b+.14*(pore.g-.5));
            float concrete = 1.-smoothstep(.066,.22,abs(paint.r-paint.b));
            float line = abs(fract(uv.y*.35)-.5);
            float joint = (1.-smoothstep(.001,.008,line))*(1.-smoothstep(17.,70.,dist));
            float damp = 1.-smoothstep(1.,6.5,pos.y+.37*pore.b);
            float grain = (pore.r-.5)*.122+(pore.b-.5)*.223+(grime.g-.5)*.138;
            c *= 1.+concrete*(grain-.19*oxidation-.16*joint)-.45*damp;
            float spec = max(0.,dot(reflect(normalize(point),n),sunDir));
            c += sunColor*(.084+(.163+.084*climate.z)*(1.-concrete))*pow(spec,47.);
            c *= .76+.26*sun+.14*max(0.,n.y);
          }
          if (paint.a > 3.5 && paint.a < 4.5) {
            float rim = pow(1.-clamp(dot(n,-normalize(point)),0.,1.),2.);
            c = mix(c,zenith(reflect(normalize(point),n)),.28+.42*rim);
          }
          if (paint.a > 2.5 && paint.a < 3.5 && horizonLimits.z>1.5) {
            c=metalCoat(c,paint.rgb,eye,n,uv,dist);
          } else if (paint.a > 2.5 && paint.a < 3.5) {
            vec3 r = reflect(-eye,n);
            float gloss = pow(max(0.,dot(r,sunDir)),62.);
            float edge = pow(1.-clamp(dot(eye,n),0.,1.),3.);
            vec3 sky = mix(.18*skyColor,zenith(r),smoothstep(-.15,.51,r.y));
            c = mix(c,sky,.091+.26*edge)+sunColor*(.31+.15*climate.z)*gloss;
          }
        #endif
        if (paint.a<5.5) c *= valleyLight(point+cameraPosition);
        float fog = valleyMist(point,cameraPosition);
        ${kind === "vessel" ? `
          // Fade into the river haze before the edge of the water sheet.
          fog=mix(fog,.93,smoothstep(406.,692.,dist));
          fadeOut(smoothstep(545.,706.,dist));
        ` : ""}
        float opacity = ${markings ? "1.-smoothstep(136.,225.,dist)" : "1."};
        #ifdef RING_PAINT
          if (paint.g < .01) {
            vec3 pool = mix(vec3(.034,.039,.062),vec3(.948,.633,.356),dusk);
            gl_FragColor = vec4(pool,paint.r*mix(.46,.076,dusk)*opacity*(1.-fog));
            return;
          }
        #endif
        gl_FragColor = vec4(mix(softHighlights(c),airAlong(point,cameraPosition),fog),opacity);
      }`,
  }, {
    attributes: ["position", "normal", "color", ...(kind === "garden" ? ["uv"] : [])], uniforms: [...relativeUniforms],
    defines: kind === "garden" ? ["#define GARDEN"] : markings ? ["#define RING_PAINT"] : [
      kind === "vessel" ? "#define VESSEL" : "",
      scene.getEngine().getCaps().standardDerivatives ? "#define BRIDGE_DERIVATIVES" : "",
    ].filter(Boolean),
    needAlphaBlending: markings,
  });
  daylight.bind(mat);
  mat.backFaceCulling = false;
  return mat;
}

const ivory: Tint = [.89, .85, .76];
const concrete: Tint = [.67, .65, .63];
const blue: Tint = [.16, .39, .51, Finish.metal];
const steel: Tint = [.30, .42, .49, Finish.metal];
const gold: Tint = [1, .64, .26, Finish.enamel];
const light: Tint = [1, .898, .681, Finish.lamp];

// Heights of the projected elements are measured above their decks.
type Cast = (start: Vertex, end: Vertex, width: number) => void;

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
    const g = new Props();
    const { x, y, z, yaw } = road.at(road.length / 2);
    if (road.name === "梅溪河大桥") {
      meixi(g,road,bodies);
      const distant = new SceneryMesh();
      meixi(distant,road);
      const span = g.mesh(ctx.scene,"fengjie."+road.name,material);
      const far = distant.mesh(ctx.scene,"fengjie.meixi.far",material);
      span.parent = root;
      span.position.set(x,y,z);
      span.rotation.y = yaw;
      far.parent = span;
      span.addLODLevel(530,far);
      span.freezeWorldMatrix();
      continue;
    }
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
    const projected = ([u,,v]: Vertex) => ({
      x:x+u*Math.cos(yaw)+v*Math.sin(yaw), z:z+v*Math.cos(yaw)-u*Math.sin(yaw),
    });
    const cast: Cast = (start,end,width) => ctx.landscape.shade.add(root, {
      start:projected(start),end:projected(end),from:start[1],to:end[1],width,
    });
    g.box(steel, 0, -1.51, 0, half * 2 - 1, 2.34, length);
    g.box(concrete, 0, -.38, 0, half * 2 + 2.5, .72, length);
    const addLight = (v:Vertex) => ctx.landscape.lamps.add(root,projected(v),y+v[1]);
    if (large) kuimen(g,length,half,y,cast,addLight);
    for (const side of [-1, 1]) {
      const dx = (half + .36) * side;
      bodies.box(x + dx * Math.cos(yaw), y + .55, z - dx * Math.sin(yaw), .66, 1.22, length, yaw);
      if (large) continue;
      g.box(ivory, dx, .392, 0, .66, .82, length);
      g.box(blue, dx, .73, 0, .685, .162, length);
      g.box(steel, dx, 1.082, 0, .13, .127, length);
      for (let a = -length / 2; a < length / 2; a += 4) {
        g.box(steel, dx, .911, a, .12, .37, .12);
        g.box(gold, dx - side * .337, .56, a, .042, .125, .256);
      }
      for (let a = -length / 2 + 9; a < length / 2; a += 42) {
        cast([dx,0,a],[dx,8.73,a],.29);
        addLight([dx-side*2.21,9.04,a]);
        g.box(steel,dx,.93,a,.328,1.12,.338);
        g.box(ivory,dx,1.33,a,.354,.155,.356);
        g.box(steel, dx, 4.37, a, .154, 8.73, .164);
        g.beam(steel, [dx, 8.25, a], [dx - side * 1.8, 9.17, a], .135);
        g.box(blue, dx - side * 2.21, 9.18, a, 1.46, .17, .54);
        g.box(light, dx - side * 2.21, 9.04, a, 1.39, .145, .55);
      }
    }
    if (!large) {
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
