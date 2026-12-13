import { Finish, type Tint } from "../sceneryMesh";

export const soot: Tint = [0.105, 0.113, 0.122];
export const slate: Tint = [0.23, 0.258, 0.272];
export const jade: Tint = [0.176, 0.38, 0.362, Finish.enamel];
export const cream: Tint = [0.842, 0.777, 0.624];
export const zinc: Tint = [0.53, 0.551, 0.537, Finish.metal];
export const rust: Tint = [0.48, 0.243, 0.143, Finish.metal];
export const red: Tint = [0.625, 0.178, 0.113, Finish.enamel];
export const plaster: Tint = [0.64, 0.602, 0.521];
export const step: Tint = [0.438, 0.408, 0.358];
export const tile: Tint = [0.804, 0.826, 0.756, Finish.enamel];
export const brick: Tint = [0.565, 0.294, 0.195, Finish.wood];
export const pane: Tint = [0.116, 0.217, 0.236, Finish.cloth];
export const amber: Tint = [1, 0.706, 0.34, Finish.lamp];
export const tube: Tint = [0.721, 1, 0.9, Finish.lamp];
export const shadow: Tint = [0.078, 0.076, 0.082];

export function tint(t: Tint, f: number): Tint {
  return [t[0] * f, t[1] * f, t[2] * f, t[3]];
}

export function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
