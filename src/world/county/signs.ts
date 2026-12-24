import { RawTexture, type Scene } from "../../babylon";
import { Props } from "../props";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";
import { random } from "./palette";

export const stores = [
  "白帝照相馆",
  "三峡理发店",
  "夔门副食",
  "爱民药房",
  "家电维修",
  "竹枝茶社",
  "永安旅社",
  "夔州面馆",
  "五金交电",
  "鱼复百货",
  "三峡土特产",
  "诗城书屋",
  "三峡鱼庄",
  "晨光文具",
  "钟表眼镜",
  "江畔客栈",
  "永安裁缝铺",
  "夔州书画",
  "奉节脐橙",
  "明良快印",
  "幸福小卖部",
  "家电维修部",
  "脐橙鲜榨",
  "白帝茶庄",
  "自行车修理",
  "光明电器",
  "奉节盬子鸡",
  "滨江商场",
  "夔门鲜花",
  "诗城饭店",
  "三峡茶庄",
  "便民诊所",
] as const;
export const streetNames = [
  "夔州路", "诗城路", "永安路", "夔州西路", "诗城西路", "滨江路", "奉利路", "甘钦线",
];
const lettering = [
  ...stores,
  "人民电影院",
  "奉节汽车站",
  "县纺织厂",
  "工人文化宫",
  "永安中学",
  "诗城百货",
  "奉节宾馆",
  "农贸市场",
  ...streetNames,
  "奉节县",
  "拆",
  "夔门广场",
  "下站：本站",
  "前方施工",
  "今日放映",
  "内有空房",
  "门面转让",
  "修车",
  "住宿",
  "理发",
  "茶社",
  "小吃",
  "旅社",
  "百货",
  "影院",
];

export const COL = 512,
  ROW = 64;
export const W = COL * 4,
  H = ROW * 16;
// The vertical shop signs only sample the middle 108 px of their cells.
// Reuse a blank end of the first one for the right-to-left gate inscription.
const tablet = { u: COL - 100, v: 14 * ROW + 32 };
const paint = [
  ["#9e3222", "#fff2b4"],
  ["#e1d3ad", "#ad271c"],
  ["#215a64", "#f5e0ba"],
  ["#247461", "#fffadd"],
  ["#244477", "#eaddb9"],
  ["#883133", "#f5c377"],
  ["#dde0cb", "#871f1c"],
  ["#b84220", "#f8e8c5"],
];
export function signAtlas(scene: Scene) {
  const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  let pixels = new Uint8Array(4);
  if (canvas) {
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext("2d");
    if (c) {
      const rand = random(97);
      lettering.forEach((title, i) => {
        const x = (i % 4) * COL,
          y = Math.floor(i / 4) * ROW;
        const [bg, fg] = i >= 40 && i < 48 ? ["#235f77", "#f9f7e6"] : paint[i % 8];
        c.fillStyle = bg;
        c.fillRect(x, y, COL, ROW);
        c.fillStyle = fg;
        c.strokeStyle = fg;
        if (title === "拆") {
          c.save();
          c.translate(x + 256, y + 32);
          c.rotate(-0.14);
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.font = 'bold 39px "Kaiti SC", "KaiTi", serif';
          c.fillText(title, 0, 1);
          c.beginPath();
          c.lineWidth = 2.7;
          c.ellipse(0, 0, 26, 27, 0.1, 0.03, 6.2);
          c.stroke();
          c.restore();
          return;
        }
        c.lineWidth = 1.6;
        if (i < 56) c.strokeRect(x + 5, y + 3, COL - 10, ROW - 6);
        c.textAlign = "center";
        c.textBaseline = "middle";

        const vertical = i >= 56;
        const advance = vertical ? 54 : 416 / title.length;
        c.font =
          "900 48px " +
          (i % 3 === 0 ? '"Songti SC", "Noto Serif CJK SC", serif' : '"Microsoft YaHei","Noto Sans CJK SC", sans-serif');
        Array.from(title).forEach((s, j) => {
          c.save();
          c.translate(x + 256 + (j - (title.length - 1) / 2) * advance, y + 32);
          if (vertical) c.rotate(-Math.PI / 2);
          else if (i >= 40 && i < 48) c.scale(Math.min(2.65, advance / 51), 1);
          else c.scale(Math.min(1.48, advance / 59), 1);
          c.fillText(s, 0, 1);
          c.restore();
        });
        if (i < 40) {
          c.font = "bold 16px sans-serif";
          c.fillText("★", x + 29, y + 32);
          c.fillText("★", x + 483, y + 32);
        }
        for (let k = 0; k < 420; k++) {
          c.fillStyle = rand() < 0.47 ? "#312d234d" : "#d4c9a94d";
          c.fillRect(x + 2 + rand() * 502, y + 2 + rand() * 55, rand() * 5, 0.6 + rand() * 2.5);
        }
      });
      c.fillStyle = "#c8c4af";
      c.fillRect(tablet.u - 94, tablet.v - 32, 188, 64);
      c.fillStyle = "#282a28";
      c.font = 'bold 47px "Kaiti SC", "KaiTi", "Noto Serif CJK SC", serif';
      for (const [i, glyph] of Array.from("門威來").entries()) {
        c.fillText(glyph, tablet.u + 56 * (i - 1), tablet.v + 1);
      }
      pixels = new Uint8Array(c.getImageData(0, 0, W, H).data.buffer);
    }
  }
  const tex = RawTexture.CreateRGBATexture(
    pixels,
    pixels.length > 4 ? W : 1,
    pixels.length > 4 ? H : 1,
    scene,
    true,
    false,
  );
  tex.name = "county.signs";
  tex.anisotropicFilteringLevel = 8;
  return tex;
}

// Negative U bands encode a continuous, filterable detail on the surface.
// Positive U is reserved for the sign atlas, (0,0) for plain geometry.
const panels = { window: 1, barred: 2, shutter: 3, factory: 4 } as const;

/** In right-handed mode an observer on -Z sees +X on the left. */
export class Building extends Props {
  protected override uvs: number[] = [];

  /** The full height of a stack of windows occupies a single quad.
   * Horizontal coordinates count bays, vertical coordinates count floors. */
  bays(color: Tint, a: Vertex, b: Vertex, height: number, columns: number, floors: number, balcony = false) {
    const up = ([x,y,z]: Vertex): Vertex => [x, y+height, z];
    this.quad(color, a, b, up(b), up(a));
    const u = balcony ? -32 : -12;
    this.mapLastQuad(u, floors, u - columns, 0);
  }

  /** Offset the UV range of an entire silhouette. A tile can now draw
   * distant shop houses and full-time hillside blocks in the same pass. */
  distant(draw: () => void) {
    this.groupUV(0,0);
    const first = this.uvs.length;
    draw();
    this.groupUV(0,0);
    for (let i=first; i<this.uvs.length; i+=2) this.uvs[i] -= 40;
  }

  panel(kind: keyof typeof panels, color: Tint, x: number, y: number, z: number, w: number, h: number) {
    const u = -2 * panels[kind];
    this.quad(
      color,
      [x + w / 2, y - h / 2, z],
      [x - w / 2, y - h / 2, z],
      [x - w / 2, y + h / 2, z],
      [x + w / 2, y + h / 2, z],
    );
    this.mapLastQuad(u - 0.5, -0.5, u + 0.5, 0.5);
  }

  demolitionMark(x: number, y: number, z: number) {
    const u = COL + COL / 2,
      v = 12 * ROW + ROW / 2;
    this.quad(
      [1, 1, 1],
      [x + 0.68, y - 0.68, z],
      [x - 0.68, y - 0.68, z],
      [x - 0.68, y + 0.68, z],
      [x + 0.68, y + 0.68, z],
    );
    this.mapLastQuad((u - 31) / W, (v - 31) / H, (u + 31) / W, (v + 31) / H);
  }

  gateTablet(y: number, z: number) {
    this.quad([1, 1, 1, Finish.enamel],
      [.95, y-.32, z], [-.95, y-.32, z], [-.95, y+.32, z], [.95, y+.32, z]);
    const { u, v } = tablet;
    this.mapLastQuad((u-89)/W, (v-30)/H, (u+89)/W, (v+30)/H);
  }

  sign(id: number, x: number, y: number, z: number, w: number, h: number, lit = false, angle = 0) {
    const at = (u: number, v: number): Vertex => [x + u * Math.cos(angle), y + v, z - u * Math.sin(angle)];
    const a = at(w * 0.5, -h * 0.5),
      b = at(-w * 0.5, -h * 0.5),
      c = at(-w * 0.5, h * 0.5),
      d = at(w * 0.5, h * 0.5);
    const vertical = id >= 56;
    const pigment = [1, 1, 1, lit ? Finish.lamp : Finish.enamel] as const;
    if (vertical) this.quad(pigment, d, a, b, c);
    else this.quad(pigment, a, b, c, d);
    const u = (id % 4) * COL,
      v = Math.floor(id / 4) * ROW;
    this.mapLastQuad((u + (vertical ? 202 : 2)) / W, (v + 2) / H, (u + (vertical ? 310 : 510)) / W, (v + 62) / H);
  }
}
