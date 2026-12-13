import { Props, iron, steel, tau, ivory, brass, oak, rubber, warm } from "../props";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";

// Each object is modelled in its own natural proportions. Face the -Z side
// towards the passing driver; the field enlarges it to a roadside landmark.
export interface Relic {
  id: string;
  title: string;
  /** Non-solid optical phenomena, such as a local rain shower. */
  intangible?: boolean;
  build(g: Workshop): void;
}

export const mint: Tint = [0.32, 0.68, 0.57, Finish.enamel];
export const red: Tint = [0.77, 0.153, 0.105, Finish.enamel];
export const navy: Tint = [0.093, 0.18, 0.256, Finish.enamel];
export const gold: Tint = [0.96, 0.641, 0.117, Finish.enamel];
export const violet: Tint = [0.42, 0.34, 0.55, Finish.cloth];
export const green: Tint = [0.146, 0.326, 0.198];
export const cold: Tint = [0.59, 0.96, 1.17, Finish.lamp];
export const paper: Tint = [0.91, 0.85, 0.723, Finish.cloth];

export class Workshop extends Props {
  feet(x: number, y: number, z: number, w: number, tint: Tint = iron) {
    for (const a of [-x, x]) for (const b of [-z, z]) this.box(tint, a, y / 2, b, w, y, w);
  }

  ring(tint: Tint, x: number, y: number, z: number, r: number, tube: number, horizontal = false) {
    this.pipe(
      tint,
      Array.from({ length: 28 }, (_, i): Vertex => {
        const a = (tau * i) / 28,
          h = r * Math.sin(a);
        return [x + r * Math.cos(a), y + (horizontal ? 0 : h), z + (horizontal ? h : 0)];
      }),
      tube,
      7,
      true,
    );
  }

  face(tint: Tint, x: number, y: number, z: number, radius: number, depth = 0.06) {
    this.disc(tint, [x, y, z], radius, depth, "z", 24);
  }

  // Thin rubber gasket, bevelled trim and inset glass.
  display(x: number, y: number, z: number, w: number, h: number, glass: Tint = navy) {
    this.soft(iron, x, y, z, w + 0.09, h + 0.09, 0.095, 0.17);
    this.soft(glass, x, y, z - 0.055, w, h, 0.077, 0.23);
    this.box(steel, x, y + h * 0.4, z - 0.095, w * 0.83, 0.017, 0.008);
  }

  panel(x: number, y: number, z: number, w: number, h: number, tint: Tint = ivory) {
    this.box(iron, x, y, z, w + 0.018, h + 0.018, 0.037);
    this.box(tint, x, y, z - 0.032, w, h, 0.05);
    this.box(brass, x, y + h * 0.24, z - 0.085, w * 0.37, 0.039, 0.054);
  }

  dots(x: number, y: number, z: number, n: number, gap: number, r: number, tint: Tint = steel) {
    for (let i = 0; i < n; i++) this.face(tint, x + i * gap, y, z, r, r * 0.7);
  }

  book(x: number, y: number, z: number, w: number, h: number, tint: Tint = oak) {
    this.box(paper, x, y + h * 0.5, z, w, h, 0.49);
    this.box(tint, x, y + h * 0.5, z - 0.25, w, h, 0.04);
    this.box(warm, x, y + h * 0.7, z - 0.276, w * 0.75, 0.023, 0.01);
  }

  cable(...path: Vertex[]) {
    this.pipe(rubber, path, 0.023);
    const [x, y, z] = path[path.length - 1];
    this.soft(iron, x, y, z, 0.122, 0.179, 0.083);
    for (const d of [-1, 1]) this.box(steel, x + 0.032 * d, y + 0.12, z, 0.013, 0.094, 0.026);
  }
}
