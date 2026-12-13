import {
  adaptiveSmooth,
  catmullRom,
  catmullRomClosed,
  dedupe,
  laplacianSmooth,
  resampleByArcLength,
  resampleClosedByArcLength,
  roundSharpCorners,
  roundSharpCornersClosed,
  type Vec2,
} from "./spline";

export const DEFAULT_ROAD_WIDTH = 8; // meters
const SAMPLES_PER_SEGMENT = 5;
/** Distance between accepted drawn points. Must be on the order of the road
 *  half-width so a hand-scribbled cluster of points doesn't create a chain
 *  of micro-corners that no fillet large enough to clear the road ribbon
 *  can fit between. */
const MIN_INPUT_STEP = 5.0;
const RESAMPLE_STEP = 0.5; // meters along the smoothed spline
/** Corner radius is derived from each road's width so the offset ribbon on
 *  the inside of a curve never crosses the centerline. */
const SHARP_ANGLE_DEG = 8; // anything that turns more than this is rounded
const ARC_SAMPLES = 12;
const SMOOTH_LAMBDA = 0.4;
const SMOOTH_ITERS = 6;

/** Plan the final centreline without creating meshes, colliders, or scenery.
 * The editor preview and the physical road must agree at tight corners. */
export function planCourse(drawn: readonly Vec2[], closed: boolean, roadWidth = DEFAULT_ROAD_WIDTH): Vec2[] | null {
  if (drawn.length < 2) return null;

  const minCornerRadius = roadWidth * 1.25;

  const source = closed && distance2(drawn[0], drawn[drawn.length - 1]) < 1e-6 ? drawn.slice(0, -1) : drawn;
  if (source.length < 2) return null;

  // 1. Clean input.
  const cleaned = dedupe(source, MIN_INPUT_STEP);
  if (cleaned.length < (closed ? 3 : 2)) return null;

  // 2. Round the actual control polygon first. Smoothing the four corners
  // of a long hairpin directly can collapse both straights into its base.
  const rounded = closed
    ? roundSharpCornersClosed(cleaned, minCornerRadius, SHARP_ANGLE_DEG, ARC_SAMPLES)
    : roundSharpCorners(cleaned, minCornerRadius, SHARP_ANGLE_DEG, ARC_SAMPLES);

  // 3. Uniform Catmull-Rom needs evenly spaced controls. At the join
  // between a long straight and a short fillet its tangent would otherwise
  // fold the ribbon backwards. Limit smoothing to a few metres of road.
  const resample = closed ? resampleClosedByArcLength : resampleByArcLength;
  const length = polylineLength(rounded, closed);
  if (length < MIN_INPUT_STEP) return null;
  const count = Math.min(1500, Math.max(3, Math.ceil(length / 2)));
  const uniform = resample(rounded, length / count);
  const controls = closed ? laplacianSmooth(uniform, 0.4, 6, true) : adaptiveSmooth(uniform, 0.4, 6);
  const interpolate = closed ? catmullRomClosed : catmullRom;
  const smoothed = interpolate(controls, SAMPLES_PER_SEGMENT);

  // Adapt the resample step to total path length: very long tracks (presets
  // like a 5 km straight) would otherwise blow up to 10 000+ samples and
  // dominate raycast / minimap cost. Cap centerline at ~1500 samples.
  const totalLen = polylineLength(smoothed, closed);
  const step = Math.max(RESAMPLE_STEP, totalLen / 1500);
  const resampled = resample(smoothed, step);
  if (resampled.length < (closed ? 3 : 2)) return null;

  // 4. Final low-pass: a few Laplacian passes wipe out residual jitter from
  //    the hand-drawn path while leaving large-scale shape intact. Open
  //    endpoints are pinned; a closed loop is smoothed cyclically at its seam.
  return laplacianSmooth(resampled, SMOOTH_LAMBDA, SMOOTH_ITERS, closed);
}

function distance2(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}

function polylineLength(points: ReadonlyArray<Vec2>, closed = false): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dz = points[i].z - points[i - 1].z;
    total += Math.hypot(dx, dz);
  }
  if (closed && points.length > 1) {
    total += Math.hypot(points[0].x - points[points.length - 1].x, points[0].z - points[points.length - 1].z);
  }
  return total;
}
