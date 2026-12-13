import { RawTexture, type Scene } from "../../babylon";
import { Props } from "../props";
import { Finish, type Tint, type Vertex } from "../sceneryMesh";
import { random } from "./palette";

export const stores = [
  "春风照相馆",
  "红星理发店",
  "惠民副食",
  "爱民药房",
  "家电维修",
  "新星录像厅",
  "永安旅社",
  "回川面馆",
  "五金交电",
  "国营百货",
  "大众浴池",
  "新华书店",
  "和平饭店",
  "晨光文具",
  "钟表眼镜",
  "南华招待所",
  "双喜裁缝铺",
  "回川邮电",
  "建华粮店",
  "人民印刷厂",
  "幸福小卖部",
  "电视机修理",
  "红梅冷饮",
  "江南布店",
  "自行车修理",
  "光明电器",
  "向阳早点",
  "东风商场",
  "照相冲印",
  "回川饭店",
  "长青茶庄",
  "便民诊所",
] as const;
const lettering = [
  ...stores,
  "人民电影院",
  "回川县汽车站",
  "县纺织厂",
  "工人文化宫",
  "回川中学",
  "第二百货",
  "回川宾馆",
  "农贸市场",
  "解放路",
  "车站路",
  "建设路",
  "幸福巷",
  "向阳街",
  "河西路",
  "人民路",
  "厂前街",
  "回川县",
  "拆",
  "欢迎回家",
  "下站：本站",
  "前方施工",
  "今日放映",
  "内有空房",
  "门面转让",
  "修车",
  "住宿",
  "理发",
  "录像",
  "小吃",
  "旅社",
  "百货",
  "影院",
];

export const COL = 512,
  ROW = 64;
export const W = COL * 4,
  H = ROW * 16;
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
