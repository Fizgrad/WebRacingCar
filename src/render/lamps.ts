import type { TransformNode } from "../babylon";
import type { Vec2 } from "../track/spline";
import type { Daylight } from "./daylight";

const limit = 16;

interface Lamp extends Vec2 {
  y: number;
  distance: number;
}

/** Positions of the actual luminaires above the road. The section that
 * owns a light also owns its reflection, including after a map jump. */
export function pavementLights(light: Daylight) {
  const groups = new Map<TransformNode,Lamp[]>();
  const nearest: Lamp[] = [];
  const points = Array<number>(4*limit).fill(0);
  function add(owner: TransformNode, p: Vec2, y: number) {
    let lamps = groups.get(owner);
    if (!lamps) {
      groups.set(owner,lamps=[]);
      owner.onDisposeObservable.addOnce(()=>groups.delete(owner));
    }
    lamps.push({ x:p.x, z:p.z, y, distance:0 });
  }
  function update(view: Vec2) {
    points.fill(0);
    nearest.length = 0;
    if (light.quality.tier<2 || light.climate.x>.79) return;
    for (const lamps of groups.values()) for (const lamp of lamps) {
      const d2 = (view.x-lamp.x)**2+(view.z-lamp.z)**2;
      if (d2>112*112) continue;
      lamp.distance = Math.sqrt(d2);
      nearest.push(lamp);
    }
    nearest.sort((a,b)=>a.distance-b.distance);
    for (let i=0; i<Math.min(nearest.length,limit); i++) {
      const {x,y,z,distance} = nearest[i];
      points[4*i] = x;
      points[4*i+1] = y;
      points[4*i+2] = z;
      points[4*i+3] = Math.min(1,(112-distance)/36);
    }
  }
  return {add, update, points};
}

export const lampGLSL = `
uniform vec4 lamps[${limit}];
// A rough water film stretches the reflected source along the viewing
// direction. Resolve the cross and longitudinal errors independently.
vec3 wetLights(vec3 eye, vec3 n, vec3 dir, float wet, float ripple) {
  float night = 1.-smoothstep(.19,.79,climate.x);
  if (horizonLimits.z<1.5 || night<.001 || wet<.01) return vec3(0.);
  vec3 ray = reflect(-dir,n);
  vec2 axis = ray.xz/max(.01,length(ray.xz));
  float total = 0.;
  for (int i=0; i<${limit}; ++i) {
    if (lamps[i].w<=0.) break;
    vec3 delta = (lamps[i].xyz-cameraPosition)-eye;
    float along = dot(delta.xz,axis);
    if (along<=0. || along>96. || delta.y<.3) continue;
    float across = dot(delta.xz,vec2(axis.y,-axis.x));
    float reach = dot(delta,n);
    float off = along*dot(ray,n)-length(ray.xz)*reach;
    float spread = .19+.018*along;
    vec2 error = vec2(across/spread,off/(2.+.091*along));
    float hotspot = exp(-dot(error,error));
    float skirt = exp(-dot(error,error)*.19);
    total += (hotspot*.91+.29*skirt)*lamps[i].w/(1.+.00048*along*along);
  }
  return vec3(1.,.705,.358)*total*night*wet*wet*(.31+1.17*ripple);
}
`;
