import { createFlock } from "./flock";
import { Mesh, ShaderMaterial, Vector3, VertexData } from "../babylon";
import { coverGLSL } from "./roadSurface";
import { relativeGLSL, relativeUniforms } from "./relative";
import type { RenderContext } from "./scene";

// Wrap a fixed cloud of droplets around the eye. Movement of the eye does
// not drag the drops along with it. A short streak models the shutter time.
const rainSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
${relativeGLSL}
${coverGLSL}
uniform vec3 wind, velocity, horizonLimits;
varying float opacity;
void main() {
  vec3 size = vec3(24.,14.,24.);
  float gust = sin(.57*wind.z+2.91*position.y);
  vec3 fall = vec3(1.26,-8.9-3.6*position.z,.6);
  vec3 shear = vec3(1.,0.,.37)*gust*(.81+.41*position.x);
  vec3 delta = mod(position*size + fall*wind.z + shear - cameraPosition, size) - .5*size;
  float d = length(delta);
  float wet = 1.-coverAt(cameraPosition+delta);
  opacity = wet*smoothstep(.9,2.65,d)*(1.-smoothstep(7.4,12.,d));
  opacity *= (1.-smoothstep(5.5,7.,abs(delta.y)))*(.083+.185*position.y);
  opacity *= step(position.x,.5+.25*horizonLimits.z);
  float full = smoothstep(.5,2.,horizonLimits.z);
  float flash = smoothstep(.61,.989,position.x);
  opacity *= 1.+full*(.48*flash+.094*gust);
  // A constant minimum angular width keeps small drops visible at low DPR.
  vec3 drift = fall-velocity;
  drift.xz += vec2(.57,.21)*cos(.57*wind.z+2.91*position.y)*(.81+.41*position.x);
  vec3 width = cross(normalize(drift+vec3(.0001)),normalize(delta+vec3(.0001)));
  float shutter = mix(.021,.009+.015*position.z,full);
  delta += uv.x * width * (.004+.00043*d) + uv.y*shutter*drift;
  gl_Position = projectRelative(delta);
}`;

export function createWeather(ctx: RenderContext) {
  const { scene, daylight, landscape } = ctx;
  const material = new ShaderMaterial("valley.rain",scene,{
    vertexSource: rainSource,
    fragmentSource: `
      precision highp float;
      uniform vec3 haze, climate;
      varying float opacity;
      void main() {
        gl_FragColor = vec4(haze*.55+vec3(.34,.41,.48)*(.63+.37*climate.x),opacity);
      }`,
  },{attributes:["position","uv"],uniforms:[...relativeUniforms],needAlphaBlending:true});
  daylight.bind(material);
  material.backFaceCulling = false;
  const mesh = new Mesh("valley.rain",scene);
  mesh.material = material;
  mesh.isPickable = mesh.isVisible = false;
  const rain = { mesh,material };
  const velocity = new Vector3();
  rain.material.setVector3("velocity", velocity);
  landscape.bindCovers(rain.material);
  rain.mesh.alwaysSelectAsActiveMesh = true;
  const drops = new VertexData();
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  let seed = 5356;
  const sample = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 1780; i++) {
    const x = sample(), y = sample(), z = sample();
    positions.push(x,y,z, x,y,z, x,y,z);
    uvs.push(-1,0, 1,0, 0,1);
    indices.push(i*3,i*3+1,i*3+2);
  }
  drops.positions = positions;
  drops.uvs = uvs;
  drops.indices = indices;
  drops.applyToMesh(rain.mesh);

  const flock = createFlock(ctx);
  // Both batches start hidden. Give the driver time to compile the
  // shaders before the first flock enters or rain is switched on.
  scene.onAfterRenderObservable.addOnce(() => {
    flock.material.isReady(flock.mesh, false);
    rain.material.isReady(rain.mesh, false);
  });
  function update(seconds: number, car?: Vector3, yaw = 0) {
    rain.mesh.isVisible = daylight.weather === "rain";
    flock.update(seconds,velocity,car,yaw);
  }
  function dispose() {
    for (const { mesh, material } of [rain,flock]) {
      mesh.dispose();
      material.dispose();
    }
  }
  return { velocity, update, dispose };
}
