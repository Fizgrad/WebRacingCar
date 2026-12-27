import { ShaderMaterial, type Mesh, type Scene } from "../babylon";
import type { Course, CoursePoint } from "../game/courses";
import { SceneryMesh, type Tint } from "../world/sceneryMesh";
import { relativeGLSL, relativeUniforms } from "./relative";

const mint: Tint = [.38, 1, .79], cream: Tint = [1, .97, .82];
const ink: Tint = [.12, .105, .19], pink: Tint = [1, .5, .66];

function banner(p: CoursePoint, finish: boolean) {
  const shape = new SceneryMesh();
  const accent = finish ? pink : mint;
  const n = Math.ceil(p.half / .44);
  const side = p.half / n;
  for (let i = -n; i < n; ++i) {
    for (let row = 0; row < 2; ++row) {
      const u = i*side, z = (row-1)*side;
      shape.quad((i+row)%2 ? ink : accent, [u,.14,z], [u+side,.14,z],
        [u+side,.14,z+side], [u,.14,z+side]);
    }
  }
  for (const sign of [-1,1]) {
    const x = p.half * sign;
    shape.box(ink, x, 2.4, 0, .67, 4.8, .16);
    shape.box(accent, x, 4.69, 0, .69, .26, .18);
    shape.box(accent, x - sign*.3, 2.32, 0, .09, 4.55, .18);
    for (let i = 0; i < 3; ++i) {
      const y = 2.1 + i*.77;
      for (const up of [-1,1]) {
        shape.beam(cream, [x + sign*.18, y + up*.29, -.1], [x - sign*.14, y, -.1], .1, .1);
      }
    }
    shape.box(accent, x, .41, 0, .7, .27, .19);
    if (finish) shape.box(pink, x, 5.24, 0, .26, 1, .16);
  }
  if (finish) {
    for (let i = -n; i < n; ++i) {
      for (let j = 0; j < 2; ++j) {
        shape.box((i+j)%2 ? ink : cream, (i+.5)*side, 5.41+j*side, 0, side, side, .12);
      }
    }
  } else {
    for (const sign of [-1,1]) shape.beam(accent, [0,4.1,0], [sign*.94,4.75,0], .21, .21);
  }
  return shape;
}

/** Two draws per run. The guidance paint and gate have no collision
 * bodies and never become part of the permanently streamed road data. */
export function createMarkers(scene: Scene, course: Course) {
  const material = new ShaderMaterial("trial.guide", scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      uniform mat4 world;
      ${relativeGLSL}
      varying vec4 tint;
      void main() {
        vec3 v=relativePoint(world,position);
        tint=vec4(color.rgb,1.-smoothstep(85.,225.,length(v)));
        gl_Position=projectRelative(v);
      }`,
    fragmentSource: `
      precision mediump float;
      varying vec4 tint;
      void main() { gl_FragColor=tint; }`,
  }, { attributes: ["position","color"], uniforms: relativeUniforms, needAlphaBlending: true });
  material.backFaceCulling = false;
  const paint = new SceneryMesh();
  for (let s = 9; s < course.length - 4;) {
    const p = course.at(s);
    // A near U-turn must stay amber even as its sine falls back to zero.
    const turn = course.at(s+10).yaw - course.at(s-10).yaw;
    const bend = Math.cos(turn) < 0 ? 1 : Math.abs(Math.sin(turn));
    const grade = (course.at(s+1).y - course.at(s-1).y) * .5;
    const color: Tint = bend > .52 ? [1,.72,.31] : mint;
    paint.place(p.x,p.y+.148,p.z,p.yaw, () => {
      for (const sign of [-1,1]) {
        paint.quad(color, [0,grade*.8,.8], [sign*.87,-grade*.4,-.4],
          [sign*.87,-grade*.97,-.97], [0,grade*.23,.23]);
      }
    });
    s += bend > .26 ? 5 : 13;
  }
  const trail = paint.mesh(scene, "trial.arrows", material);
  trail.freezeWorldMatrix();
  let gate: Mesh | undefined;
  let previous: CoursePoint | undefined;
  return {
    aim(p: CoursePoint) {
      if (previous === p) return;
      previous = p;
      gate?.dispose();
      gate = banner(p, p === course.gates.at(-1)).mesh(scene,"trial.gate",material);
      gate.position.set(p.x,p.y,p.z);
      gate.rotation.y = p.yaw;
      gate.freezeWorldMatrix();
    },
    dispose() {
      trail.dispose();
      gate?.dispose();
      material.dispose();
    },
  };
}
