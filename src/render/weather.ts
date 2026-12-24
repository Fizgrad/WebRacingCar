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
  vec3 fall = vec3(1.26,-8.9-3.6*position.z,.6);
  vec3 delta = mod(position*size + fall*wind.z - cameraPosition, size) - .5*size;
  float d = length(delta);
  float wet = 1.-coverAt(cameraPosition+delta);
  opacity = wet*smoothstep(.9,2.65,d)*(1.-smoothstep(7.4,12.,d));
  opacity *= (1.-smoothstep(5.5,7.,abs(delta.y)))*(.083+.185*position.y);
  opacity *= step(position.x,.5+.25*horizonLimits.z);
  // A constant minimum angular width keeps small drops visible at low DPR.
  vec3 drift = fall-velocity;
  vec3 width = cross(normalize(drift+vec3(.0001)),normalize(delta+vec3(.0001)));
  delta += uv.x * width * (.004+.00043*d) + uv.y * .021 * drift;
  gl_Position = projectRelative(delta);
}`;

const birdSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
${relativeGLSL}
uniform mat4 world;
uniform vec3 wind;
varying float opacity;
void main() {
  vec3 p = position;
  float t = wind.z + uv.y;
  float flap = sin(15.2*t) * smoothstep(-.31,.69,sin(1.67*t));
  p.y += uv.x*(.16+.39*flap) + .55*sin(t*.83);
  vec3 delta = relativePoint(world,p);
  float d = length(delta);
  opacity = .83*(1.-smoothstep(97.,239.,d));
  gl_Position = projectRelative(delta);
}`;

export function createWeather({ scene, daylight, landscape }: RenderContext) {
  function batch(name: string, vertexSource: string, color: string) {
    const material = new ShaderMaterial(name, scene, {
      vertexSource, fragmentSource: `
        precision highp float;
        uniform vec3 haze, climate;
        varying float opacity;
        void main() { gl_FragColor = vec4(${color},opacity); }`,
    }, {
      attributes: ["position", "uv"], uniforms: [...relativeUniforms], needAlphaBlending: true,
    });
    daylight.bind(material);
    material.backFaceCulling = false;
    const mesh = new Mesh(name,scene);
    mesh.material = material;
    mesh.isPickable = mesh.isVisible = false;
    return { mesh, material };
  }

  const rain = batch("valley.rain", rainSource, "haze*.55+vec3(.34,.41,.48)*(.63+.37*climate.x)");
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

  const flock = batch("valley.birds", birdSource, "haze*.21+vec3(.031,.034,.062)");
  const wings = new VertexData();
  const points: number[] = [], phase: number[] = [], faces: number[] = [];
  for (let i = 0; i < 6; i++) {
    const x = (i % 2 ? -1 : 1)*i*1.81, y = sample()*2.5, z = -i*3.52 + sample();
    for (const side of [-1,1]) {
      const n = points.length/3;
      points.push(x,y,z+.25, x+.49*side,y+.06,z+.08, x+.94*side,y,z-.26, x,y,z-.29);
      phase.push(0,i, .38,i, 1,i, 0,i);
      faces.push(n,n+1,n+3, n+1,n+2,n+3);
    }
  }
  wings.positions = points;
  wings.uvs = phase;
  wings.indices = faces;
  wings.applyToMesh(flock.mesh);
  // Both batches start hidden. Give the driver time to compile the
  // shaders before the first flock enters or rain is switched on.
  scene.onAfterRenderObservable.addOnce(() => {
    flock.material.isReady(flock.mesh, false);
    rain.material.isReady(rain.mesh, false);
  });
  const origin = new Vector3();
  let last = -1;

  function update(seconds: number, car?: Vector3, yaw = 0) {
    rain.mesh.isVisible = daylight.weather === "rain";
    const flight = Math.floor(seconds/53), t = seconds%53 - 24;
    const visible = !!car && daylight.climate.x > .37 && Math.abs(t) <= 14 && !rain.mesh.isVisible;
    flock.mesh.isVisible = visible;
    if (!visible || !car) return;
    // Lock the flight path when it first comes into range. Turning the
    // camera or reversing leaves the flock travelling over the same valley.
    if (last !== flight) {
      last = flight;
      origin.set(car.x+125*Math.sin(yaw), car.y+29, car.z+125*Math.cos(yaw));
      flock.mesh.rotation.y = yaw + (flight % 2 ? -1.24 : 1.43);
    }
    const heading = flock.mesh.rotation.y;
    flock.mesh.position.set(origin.x + Math.sin(heading)*12*t,origin.y + Math.sin(.42*t),
      origin.z + Math.cos(heading)*12*t);
  }
  function dispose() {
    for (const { mesh, material } of [rain,flock]) {
      mesh.dispose();
      material.dispose();
    }
  }
  return { velocity, update, dispose };
}
