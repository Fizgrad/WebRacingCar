/**
 * The same metre-scale profile drives road vertices, off-road tiles and props.
 * Ease out of the flat paddock, then mix two long swells with shorter diagonal
 * folds. No road-distance dependency: crossings and streamed joins agree.
 */
function ease(t: number, apron: number): number {
  const u = Math.max(0, Math.abs(t) - apron);
  return Math.sign(t) * (u - 40 * Math.atan(u / 40));
}

export function elevation(x: number, z: number): number {
  const u = ease(x, 13);
  const v = ease(z, 46);
  return (
    4.55 * Math.sin(v * 0.012 + u * 0.005) +
    2.45 * Math.sin(u * 0.018 - v * 0.005) +
    1.1 * Math.sin(u * 0.013 + v * 0.019)
  );
}

export const elevationGLSL = `
float elevation(vec2 p) {
  vec2 d = max(abs(p) - vec2(13.,46.), vec2(0.));
  vec2 q = sign(p) * (d - 40.*atan(d/40.));
  return 4.55*sin(dot(q,vec2(.005,.012)))
    + 2.45*sin(dot(q,vec2(.018,-.005)))
    + 1.1*sin(dot(q,vec2(.013,.019)));
}
`;

/** The optional height distinguishes a bridge deck from the street below. */
export type Elevation = (x: number, z: number, level?: number) => number;

/** Rise per metre along local X and Z for an upright object on a slope. */
export function localSlope(x: number, z: number, yaw: number, sample: Elevation = elevation, level?: number): [number, number] {
  const dx = (sample(x + 1, z, level) - sample(x - 1, z, level)) / 2;
  const dz = (sample(x, z + 1, level) - sample(x, z - 1, level)) / 2;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [dx * c - dz * s, dz * c + dx * s];
}
