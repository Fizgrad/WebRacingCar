/**
 * Dreamcore palette. The scene stays deliberately small and flat-shaded;
 * the uncanny feeling comes from slightly "wrong" nostalgic pastels rather
 * than textures, PBR, or post-processing.
 */
import { Color3, Color4 } from "../babylon";

export const palette = {
  sky: new Color4(0.68, 0.74, 0.92, 1.0),
  fog: new Color3(0.89, 0.77, 0.82),
  cloud: new Color3(1.0, 0.96, 0.91),
  cloudBlush: new Color3(0.96, 0.78, 0.84),
  sun: new Color3(1.0, 0.84, 0.63),
  ground: new Color3(0.63, 0.73, 0.61),
  groundDark: new Color3(0.49, 0.60, 0.55),
  road: new Color3(0.31, 0.28, 0.39),
  roadEdge: new Color3(0.96, 0.77, 0.83),
  carBody: new Color3(0.91, 0.35, 0.42),
  carDark: new Color3(0.15, 0.14, 0.22),
  cone: new Color3(0.98, 0.63, 0.50),
  shadow: new Color3(0.22, 0.18, 0.28),
  cream: new Color3(1.0, 0.94, 0.83),
  pink: new Color3(0.94, 0.52, 0.68),
  lavender: new Color3(0.55, 0.49, 0.76),
  mint: new Color3(0.55, 0.77, 0.68),
  cyan: new Color3(0.47, 0.74, 0.82),
  mauve: new Color3(0.32, 0.24, 0.42),
} as const;
