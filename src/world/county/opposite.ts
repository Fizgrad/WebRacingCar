import type { Scene, ShaderMaterial, TransformNode } from "../../babylon";
import type { Daylight } from "../../render/daylight";
import type { House } from "./rowhouses";
import type { Frame } from "./street";

const count=12;

interface Elevation {
  front: Frame;
  y: number;
  house: House;
  distance: number;
}

/** A shop window can see the elevation across its street. Only record
 * façades that actually exist in the streamed town. Reflection rays hit
 * those walls in metres, so passing the same shop twice gives the same
 * parallax without a recursive scene capture. */
export function oppositeWalls(scene:Scene,light:Daylight,material:ShaderMaterial) {
  const all=new Set<Elevation>(), nearby:Elevation[]=[];
  const fronts=Array<number>(count*4).fill(0);
  const planes=Array<number>(count*4).fill(0);
  const walls=Array<number>(count*4).fill(0);
  material.setArray4("fronts",fronts);
  material.setArray4("planes",planes);
  material.setArray4("walls",walls);

  const observer=scene.onBeforeRenderObservable.add(()=>{
    if(light.quality.tier<2 || !scene.activeCamera)return;
    const {x,z}=scene.activeCamera.globalPosition;
    nearby.length=0;
    for(const wall of all) {
      wall.distance=Math.hypot(wall.front.x-x,wall.front.z-z);
      if(wall.distance<56) nearby.push(wall);
    }
    nearby.sort((a,b)=>a.distance-b.distance);
    // Fade the boundary before replacing the furthest visible wall.
    const limit=nearby[count]?.distance??56;
    fronts.fill(0);
    for(let i=0;i<Math.min(count,nearby.length);++i) {
      const {front,y,house,distance}=nearby[i], k=4*i;
      fronts[k]=front.x;
      fronts[k+1]=y;
      fronts[k+2]=front.z;
      fronts[k+3]=Math.min(1,(limit-distance)/11);
      planes[k]=Math.sin(front.yaw);
      planes[k+1]=Math.cos(front.yaw);
      planes[k+2]=house.lobby;
      planes[k+3]=house.height;
      walls[k]=house.wall[0];
      walls[k+1]=house.wall[1];
      walls[k+2]=house.wall[2];
      walls[k+3]=house.columns;
    }
  });
  return {
    add(owner:TransformNode,front:Frame,y:number,house:House) {
      const wall={front,y,house,distance:0};
      all.add(wall);
      owner.onDisposeObservable.addOnce(()=>all.delete(wall));
    },
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      all.clear();
      nearby.length=0;
    },
  };
}

export const oppositeGLSL=`
#ifdef OPPOSITE
uniform vec4 fronts[${count}], planes[${count}], walls[${count}];
vec3 reflectedWall(vec3 sky,vec3 ray) {
  vec3 origin=p+cameraPosition;
  float best=67.;
  vec3 color=sky;
  for(int i=0;i<${count};i++) {
    vec4 front=fronts[i];
    if(front.w<=0.) break;
    vec4 plane=planes[i];
    float toward=dot(plane.xy,ray.xz);
    if(toward<.132) continue;
    float t=dot(front.xz-origin.xz,plane.xy)/toward;
    if(t<4. || t>=best) continue;
    vec3 hit=origin-front.xyz+t*ray;
    float u=dot(hit.xz,vec2(plane.y,-plane.x));
    if(abs(u)>6. || hit.y<0. || hit.y>plane.w)continue;
    best=t;
    vec4 wall=walls[i];
    vec2 cell=vec2((u+6.)*wall.w/12.,(hit.y-plane.z)/3.04);
    vec2 glass=abs(fract(cell)-.5);
    float blur=.028+.0016*t;
    float lattice=smoothstep(.294-blur,.294+blur,max(glass.x,glass.y));
    float slab=smoothstep(.404,.51,glass.y);
    vec3 trim=wall.rgb*(1.-.29*slab);
    float sun=max(0.,-dot(sunDir.xz,plane.xy));
    vec3 facade=mix(vec3(.152,.227,.256),trim,lattice)*(.137+.62*skyColor+.47*sunColor*sun);
    // Diffuse reflections resolve the warm shop band under a cooler row
    // of flats. Do not invent signs or text in the reflected image.
    float fascia=1.-smoothstep(.32,.74,abs(hit.y-3.84));
    vec3 shop=mix(vec3(.118,.164,.171)*(.24+skyColor),
                  wall.rgb*vec3(.684,.436,.26),fascia);
    facade=mix(shop,facade,smoothstep(plane.z-.36,plane.z+.28,hit.y));
    float edge=smoothstep(.0,.31,min(6.-abs(u),min(hit.y,plane.w-hit.y)));
    color=mix(sky,facade,.76*edge*front.w*(1.-smoothstep(35.,67.,t)));
  }
  return color;
}
#endif
`;
