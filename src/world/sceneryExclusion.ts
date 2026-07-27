/** Circular world-space zone where procedural scenery must not be placed. */
export interface SceneryExclusion {
  x: number;
  z: number;
  radius: number;
}

export function isInsideSceneryExclusion(
  x: number,
  z: number,
  zone: SceneryExclusion,
  padding = 0,
): boolean {
  const radius = Math.max(0, zone.radius + padding);
  const dx = x - zone.x;
  const dz = z - zone.z;
  return dx * dx + dz * dz < radius * radius;
}

export function isInsideAnySceneryExclusion(
  x: number,
  z: number,
  zones: ReadonlyArray<SceneryExclusion>,
  padding = 0,
): boolean {
  return zones.some((zone) => isInsideSceneryExclusion(x, z, zone, padding));
}
