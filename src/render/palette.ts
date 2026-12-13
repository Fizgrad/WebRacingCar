/**
 * Base dreamcore colors. Landscape and paint use the same chapter lighting.
 */
import { Color3, Color4 } from "../babylon";

export const palette = {
  sky: new Color4(0.68, 0.74, 0.92, 1.0),
  fog: new Color3(0.89, 0.77, 0.82),
  cloud: new Color3(1.0, 0.96, 0.91),
  cream: new Color3(1.0, 0.94, 0.83),
  pink: new Color3(0.94, 0.52, 0.68),
  lavender: new Color3(0.55, 0.49, 0.76),
  mint: new Color3(0.55, 0.77, 0.68),
  cyan: new Color3(0.47, 0.74, 0.82),
  mauve: new Color3(0.32, 0.24, 0.42),
} as const;
