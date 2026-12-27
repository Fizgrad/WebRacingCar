import { ShaderMaterial } from "../../babylon";
import { daylightGLSL } from "../../render/daylight";
import { limestoneGLSL } from "../../render/geology";
import { relativeGLSL, relativeUniforms, valleyMistGLSL } from "../../render/relative";
import type { RenderContext } from "../../render/scene";
import { random } from "../county/palette";
import { Finish, SceneryMesh, type Tint, type Vertex } from "../sceneryMesh";
import type { Crown } from "./canopy";
import type { Fengjie } from "./land";
import { tileSeed } from "./stream";

/** Broken ends of bedding planes and small fragments on the strand.
 * Bury the back and foot of each block in the slope. The outline is
 * shared by all rows, with individual chips missing from the top lip. */
function block(g: SceneryMesh, rng: () => number, x: number,y: number,z: number,
  yaw: number,w: number,h: number,d: number, slope: number, fine: boolean) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const warmth = .84+.27*rng();
  const tint: Tint = [warmth,.93+.12*rng(),1.47-.51*warmth,fine ? Finish.enamel : Finish.stone];
  const flake = rng()-.5;
  const ring: Vertex[][] = [];
  const sides = fine ? 6 : 11;
  const lip = .14+.24*rng(), crown = .3+.33*rng();
  const depth = Math.max(1.71*h,1.36*d*slope+.36);
  for (let i=0;i<sides;i++) {
    const a = (i+.44*rng())*Math.PI*2/sides;
    const u = Math.sin(a)*(.74+.38*rng()), v = Math.cos(a)*(.79+.33*rng());
    const top = .53+.26*rng()+.348*flake*u+.16*v;
    const point = (width: number,lift: number,tilt: number): Vertex => [
      x+width*(u*w*c+v*d*s),y+lift+tilt*width*d*v*slope,z+width*(v*d*c-u*w*s)];
    // Sink the toe into the downslope face, keeping only a chipped lip
    // above the slope. A slight dip in the rock beds joins adjacent slabs.
    ring.push([point(1.26,-depth,0),point(1.04,h*(lip-.22),.61),
      point(.76+.23*rng(),h*top,.36),point(crown+.197*rng(),h*(.81+.347*flake*u),.28)]);
  }
  for (let i=0;i<sides;i++) {
    const a = ring[i], b = ring[(i+1)%sides];
    g.quad(tint,a[0],b[0],b[1],a[1],.73);
    g.quad(tint,a[1],b[1],b[2],a[2],.89);
    g.quad(tint,a[2],b[2],b[3],a[3],1.01);
    g.triangle(tint,a[3],b[3],[x,y+h,z],1.04,1.1);
  }
}

/** A chip is smaller than a height-field cell. Anchor it to the same
 * triangle as the rendered bank, especially around a convex shelf. */
function footing(map: Fengjie,x: number,z: number) {
  const a = Math.floor(x/3)*3, b = Math.floor(z/3)*3;
  const u = (x-a)/3, v = (z-b)/3;
  const p = map.elevation(a+3,b), q = map.elevation(a,b+3);
  return u+v<1 ? (1-u-v)*map.elevation(a,b)+u*p+v*q :
    (u+v-1)*map.elevation(a+3,b+3)+(1-v)*p+(1-u)*q;
}

export function screeSurface({scene,daylight}: RenderContext) {
  const mat = new ShaderMaterial("fengjie.limestone",scene,{
    vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 color;
      uniform mat4 world;
      ${relativeGLSL}
      varying vec4 tint;
      varying vec3 p, face;
      void main() {
        p = relativePoint(world,position);
        face = normal;
        tint = color;
        gl_Position = projectRelative(p);
      }`,
    fragmentSource: `
      precision highp float;
      ${daylightGLSL}
      ${valleyMistGLSL}
      uniform vec3 cameraPosition;
      varying vec4 tint;
      varying vec3 p, face;
      ${limestoneGLSL}
      void main() {
        float d = length(p);
        float end = tint.a>1.5 ? 76. : 177.;
        float alpha = 1.-smoothstep(.59*end,end,d);
        if (alpha<.003) discard;
        vec3 point = cameraPosition+p;
        vec3 n = normalize(face);
        if (dot(n,p)>0.) n=-n;
        vec3 color = limestone(point,n,d)*tint.rgb*valleyLight(point);
        gl_FragColor = vec4(mix(color,airAlong(p,cameraPosition),valleyMist(p,cameraPosition)),alpha);
      }`
  },{attributes:["position","normal","color"],uniforms:[...relativeUniforms],needAlphaBlending:true});
  mat.forceDepthWrite = true;
  mat.backFaceCulling = false;
  daylight.bind(mat);
  return mat;
}

/** Stream the stone and its trees together. Use actual 6 m terrain
 * vertices as anchors. Never decorate the carriageway, a usable building
 * terrace, a pier, or a navigable part of the shipping channel. */
export function scree(map: Fengjie,material: ShaderMaterial,x0: number,z0: number,size: number,lod: number,tier: number, shade: Crown[]) {
  if (!tier || lod===2) return;
  const g = new SceneryMesh();
  let made = false;
  for (let x=x0;x<x0+size;x+=6) for (let z=z0;z<z0+size;z+=6) {
    const shore = map.shore(x,z);
    if (shore<-.8) continue;
    const edge = shore<14;
    const salt = tileSeed(x,z,20719)>>>0;
    const patch = .5+.27*Math.sin(.127*x+.051*z)+.23*Math.sin(.156*z-.099*x);
    if (salt/4294967296>(edge ? .46+.53*patch : .041+.22*patch)) continue;
    const road = map.nearest(x,z,38);
    if (road && !map.allows(x,z,6.8,1.7)) continue;
    if (!edge && (road ? road.road.zone!=="hill" : map.nearTown(x,z))) continue;
    if (map.reserved(x,z,6)) continue;
    const y = map.elevation(x,z);
    const dx = map.elevation(x+3,z)-map.elevation(x-3,z);
    const dz = map.elevation(x,z+3)-map.elevation(x,z-3);
    const slope = Math.hypot(dx,dz)/6;
    if (!edge && slope<.831) continue;
    if (edge && y>22 && slope<.64) continue;
    const rng = random(salt);
    const yaw = Math.atan2(dx,dz)+.29*(rng()-.5);
    const apron = y<1.7;
    const w = (apron ? .71 : 1.73)*(.83+1.31*rng());
    const d = w*(.39+.312*rng());
    const h = d*(apron ? .61 : .57+Math.min(.49,slope*.373));
    block(g,rng,x-x0,y-.237*h,z-z0,yaw,w,h,d,slope,false);
    if (!lod) shade.push({x,z,h:Math.min(1.77,h),r:.71*w});
    made = true;
    // Use the same random sequence for all the permanent ledges. The
    // smaller pieces disappear before this tile drops its closest LOD.
    if (lod || tier<2) continue;
    const count = apron ? 14 : 7;
    for (let i=0;i<count;i++) {
      const a = (rng()-.5)*2.42*w, b = -rng()*d*1.43;
      const u = x+a*Math.cos(yaw)+b*Math.sin(yaw);
      const v = z-a*Math.sin(yaw)+b*Math.cos(yaw);
      const radius = w*(.067+.316*rng());
      if (!map.allows(u,v,radius*1.5,1.9) || map.shore(u,v)<-.37) continue;
      if (radius>.34) shade.push({x:u,z:v,h:.53*radius,r:.89*radius});
      block(g,rng,u-x0,footing(map,u,v)-.122*radius,v-z0,yaw+.54*rng(),
        radius,radius*(.48+.34*rng()),radius*.69,slope,true);
    }
  }
  if (!made) return;
  const mesh = g.mesh(material.getScene(),"fengjie.scree",material);
  mesh.alphaIndex = -16;
  return mesh;
}
