import { elevation, type Elevation } from "../world/elevation";
import { Mesh, ShaderMaterial, Vector3, VertexData } from "../babylon";
import type { RenderContext } from "../render/scene";
import { relativeGLSL } from "../render/relative";
import type { Vec2 } from "../track/spline";
import type { CarSpec } from "../vehicle/cars";
import type { Vehicle } from "../vehicle/vehicle";
import type { Impact } from "../vehicle/damage";

const TRAIL_PAIRS = 138;
const PUFF_PAIRS = 28;
const QUADS = (TRAIL_PAIRS + PUFF_PAIRS) * 2;

/** Both trails and smoke use the same fixed-size mesh. A quad stores its
 * emission time and strength, so drifting never creates meshes per frame. */
export class TireEffects {
  private mesh: Mesh;
  private material: ShaderMaterial;
  private positions = new Float32Array(QUADS * 12);
  private params = new Float32Array(QUADS * 16);
  private last: (Vec2 | undefined)[] = [];
  private mark = 0;
  private puff = 0;
  private clock = 0;
  private next = 0;
  private nextSteam = 0;
  private nextPuff = 0;
  private readonly daylight: RenderContext["daylight"];
  private lastEmission = 0;
  private readonly origin = new Vector3();

  private readonly height: Elevation;

  constructor({ scene, daylight, elevation: height = elevation }: RenderContext) {
    this.height = height;
    this.daylight = daylight;
    const data = new VertexData();
    data.positions = this.positions;
    data.colors = this.params;
    data.uvs = [];
    data.indices = [];
    for (let i = 0; i < QUADS; i++) {
      const first = i * 4;
      data.uvs.push(-1, -1, 1, -1, 1, 1, -1, 1);
      data.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    this.mesh = new Mesh("tire.effects", scene);
    data.applyToMesh(this.mesh, true);
    this.material = tireMaterial(scene);
    daylight.bind(this.material);
    this.mesh.material = this.material;
    this.mesh.isPickable = false;
    this.mesh.isVisible = false;
    this.material.setFloat("now", 0);
    // Start compiling with the preview instead of during the first skid.
    scene.onAfterRenderObservable.addOnce(() => this.material.isReady(this.mesh, false));
  }

  update(vehicle: Vehicle, yaw: number, speedMs: number, dt: number, car: CarSpec, hit?: Impact): void {
    const { root, tireSlip: slip, meadowWheels, damage } = vehicle;
    const pos = root.position;
    this.clock += dt;
    this.material.setFloat("now", this.clock);
    if (this.clock > this.lastEmission + 12) this.mesh.isVisible = false;
    // Reuse the tyre smoke pool, even when the wreck has stopped moving.
    // Emission points follow the shell; emitted clouds stay in world space.
    let changed = false;
    if (hit && hit.strength > .24) {
      this.origin.set(hit.x, hit.y, hit.z).applyRotationQuaternionInPlace(root.rotationQuaternion!).addInPlace(pos);
      this.cloud(hit.strength, hit.loose ? 2 : 1, .36);
      if (hit.strength > .58) this.cloud(hit.strength, 2, .84);
      changed = true;
    }
    if (damage >= .65 && this.clock >= this.nextSteam) {
      this.origin.set(.14, .38, 1.58).applyRotationQuaternionInPlace(root.rotationQuaternion!).addInPlace(pos);
      this.cloud((damage - .5) * .78, 1, .09);
      this.nextSteam = this.clock + .14;
      changed = true;
    }
    const spray = this.daylight.weather === "rain" && speedMs > 9;
    const rolling = (spray || slip > .32 || (meadowWheels & 12) !== 0) && speedMs > 7;
    const canPuff = this.clock >= this.nextPuff;
    if (!rolling) this.last.length = 0;
    if (!rolling || this.clock < this.next) {
      if (changed) this.upload();
      return;
    }
    const bike = car.id === "motorcycle";
    const { rearX, rearZ } = car.wheelLocalPos;
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const dust = Math.min(.87, speedMs / 52 + .23 * slip);
    let emitting = false;
    for (const side of bike ? [0] : [-1, 1]) {
      const k = side > 0 ? 0 : 1;
      // Bits 2 and 3 are the rear +X and -X suspension contacts.
      const mask = bike ? 12 : 1 << (2 + k);
      if (!(vehicle.groundedWheels & mask)) {
        this.last[k] = undefined;
        continue;
      }
      const x = pos.x - dx * rearZ + side * dz * rearX;
      const z = pos.z - dz * rearZ - side * dx * rearX;
      const previous = this.last[k];
      const grass = (meadowWheels & mask) !== 0;
      const strength = grass ? dust : slip;
      const marking = !grass && slip > .32;
      if (previous && marking) {
        const vx = x - previous.x, vz = z - previous.z;
        const d = Math.hypot(vx, vz);
        if (d > 0.015 && d < 9) {
          const w = (car.profile ? car.profile.tyreWidth/2 : .152) / d;
          const u = vz * w, v = -vx * w;
          const idx = this.mark * 2 + k;
          const lastY = this.height(previous.x, previous.z, pos.y) + .082, y = this.height(x, z, pos.y) + .082;
          this.positions.set([
            previous.x - u, lastY, previous.z - v, previous.x + u, lastY, previous.z + v,
            x + u, y, z + v, x - u, y, z - v,
          ], idx * 12);
          this.stamp(idx, strength * (spray ? .52 : 1), 0);
          changed = true;
        }
      }
      if (canPuff && (spray || grass || slip > .55)) {
        emitting = true;
        const idx = (TRAIL_PAIRS + this.puff) * 2 + k;
        const y = this.height(x, z, pos.y) + .306;
        for (let i = 0; i < 4; i++) this.positions.set([x, y, z], idx * 12 + i * 3);
        this.stamp(idx, spray ? dust : strength, (side || 1) * (spray ? 3 : grass ? 2 : 1));
      }
      this.last[k] = marking ? { x, z } : undefined;
    }
    if (changed || emitting) this.upload();
    if (changed) this.mark = (this.mark + 1) % TRAIL_PAIRS;
    if (emitting) {
      this.puff = (this.puff + 1) % PUFF_PAIRS;
      this.nextPuff = this.clock + .045 / this.daylight.quality.particles;
    }
    if (navigator.vibrate && slip > 0.6) navigator.vibrate(25);
    this.next = this.clock + 0.045;
  }

  private cloud(strength: number, type: number, spread: number) {
    const { x, y, z } = this.origin;
    for (const side of [-1, 1]) {
      const idx = (TRAIL_PAIRS + this.puff) * 2 + (side > 0 ? 1 : 0);
      const point = [x + side * spread, y + spread * .41, z - spread * .32];
      for (let j = 0; j < 4; j++) this.positions.set(point, idx * 12 + j * 3);
      this.stamp(idx, strength, type * side);
    }
    this.puff = (this.puff + 1) % PUFF_PAIRS;
  }

  private upload() {
    this.mesh.updateVerticesData("position", this.positions, true);
    this.mesh.updateVerticesData("color", this.params);
    this.mesh.isVisible = true;
    this.lastEmission = this.clock;
  }

  private stamp(idx: number, strength: number, smoke: number): void {
    const params = [this.clock, strength, smoke, idx * 0.654];
    for (let j = 0; j < 4; j++) this.params.set(params, 16 * idx + 4 * j);
  }

  clear(): void {
    this.mesh.isVisible = false;
    this.params.fill(0);
    this.positions.fill(0);
    this.last.length = 0;
    this.mark = this.puff = this.clock = this.next = 0;
    this.nextSteam = this.nextPuff = this.lastEmission = 0;
  }

  dispose(): void {
    this.mesh.dispose();
    this.material.dispose();
  }
}

function tireMaterial(scene: RenderContext["scene"]) {
  const mat = new ShaderMaterial("tire.effects", scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      attribute vec2 uv;
      ${relativeGLSL}
      uniform float now;
      varying vec4 params;
      varying vec2 local, noiseUV;
      void main() {
        float t = now-color.r;
        local = uv;
        params = vec4(t,color.gba);
        vec3 p=position-cameraPosition;
        if (abs(color.b)>.5) {
          vec3 across=vec3(view[0].x,view[1].x,view[2].x);
          bool wet = abs(color.b)>2.5;
          p += across*(uv.x*(.54+.88*t) + color.b*t*.227);
          p.y += (uv.y*(.294+.55*t)+.698*t)*(wet ? .59 : 1.);
          noiseUV = uv*.135 + vec2(color.a,-t*.103);
        } else {
          noiseUV=position.xz*.47;
        }
        gl_Position=projectRelative(p);
      }`,
    fragmentSource: `
      precision highp float;
      varying vec4 params;
      varying vec2 local, noiseUV;
      uniform sampler2D noiseMap;
      uniform vec3 haze;
      void main() {
        float t = params.x;
        if (params.y<.001 || t>12.) discard;
        vec4 tex = texture2D(noiseMap,noiseUV);
        if (abs(params.z)>.5) {
          float plume = 1.-smoothstep(.06,.99,length(local)+.49*(tex.b-.5));
          float alpha = plume*(1.-smoothstep(.01,1.235,t))*(.14+.232*tex.g);
          bool wet = abs(params.z)>2.5;
          if (wet) alpha *= 1.-smoothstep(.04,.56,t);
          bool dust = !wet && abs(params.z) > 1.5;
          vec3 tint = dust ? vec3(.632,.467,.288) : wet ? vec3(.674,.779,.875) : vec3(.802,.807,.793);
          gl_FragColor=vec4(mix(haze,tint,dust ? .79 : .611),alpha*params.y);
        } else {
          float u=abs(local.x);
          float tread = 1.-.48*smoothstep(.883,1.,cos(23.*u));
          float mark = tread*(1.-smoothstep(.71,1.,u))*(.443+.152*tex.r);
          gl_FragColor=vec4(.033,.034,.046,mark*params.y*(1.-smoothstep(4.,12.,t)));
        }
      }`,
  }, { attributes: ["position", "color", "uv"], uniforms: ["view", "projection", "cameraPosition"], needAlphaBlending: true });
  mat.backFaceCulling = false;
  mat.zOffset = -4;
  return mat;
}
