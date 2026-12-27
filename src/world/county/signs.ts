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
  "诗城冷饮",
  "脐橙鲜榨",
  "白帝茶庄",
  "自行车修理",
  "光明电器",
  "奉节盬子鸡",
  "滨江商场",
  "夔门鲜花",
  "诗城饭店",
  "夔州小面",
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
  "奉节公交",
  "奉节旅游集散中心",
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
// Both ends of each cell in the last two rows can hold inscriptions.
const tablets = {
  gate: [0, "門威來", "#c8c4af", "#282a28"],
  museum: [1, "夔州博物馆", "#f0e5cb", "#885118"],
  hospital: [2, "奉节县人民医院", "#e6efe6", "#007765"],
  tower: [3, "耀奎塔", "#ecdfbc", "#813718"],
  primary: [4, "重庆市奉节师范学校附属小学", "#f7ecd8", "#941b15"],
  experimental: [5, "奉节县实验初级中学", "#f4ebdb", "#922017"],
  hotel: [6, "奉节饭店", "#e3e3e9", "#bd6114"],
  hotelEntry: [7, "奉节饭店", "#9b141b", "#ffd88a"],
  roofHotel: [8, "FENG JIE HOTEL", "#30303b", "#f5ce8c"],
  yangyang: [9, "洋洋百货", "#b01c37", "#fff6bf"],
  countyHall: [10, "奉节县人民政府", "#fdf8e9", "#261d18"],
  countyRoad: [11, "县政路 88 号", "#215977", "#f8f5e4"],
  tollClosed: [12, "入口关闭", "#b71b22", "#fff8ec"],
  tollRoad: [13, "G42 沪蓉高速", "#00694b", "#fffdf2"],
  tollName: [14, "奉节", "#739bb6", "#991324"],
  tollETC: [15, "ETC 专用", "#0a1b1c", "#51f7a4"],
} as const;
type Tablet = keyof typeof tablets;
const tabletU = (slot: number) => slot % 4 * COL + (slot % 8 < 4 ? COL - 100 : 100);
const tabletV = (slot: number) => (14 + Math.floor(slot / 8)) * ROW + ROW / 2;
const verticalTablet = (id: number) => id === tablets.tower[0] || id === tablets.hotel[0] || id === tablets.countyHall[0];

// Two ink-wash banks frame a gap in the hills on the station fascia.
function gorge(c: CanvasRenderingContext2D, u: number, v: number) {
  c.save();
  c.translate(u, v);
  const light = c.createLinearGradient(0,-31,0,31);
  light.addColorStop(0,"#88b7de");
  light.addColorStop(.63,"#eef6ed");
  light.addColorStop(1,"#a7cce4");
  c.fillStyle = light;
  c.fillRect(-94,-32,188,64);
  for (const side of [-1,1]) {
    c.save();
    c.scale(side,1);
    for (let i=0;i<3;i++) {
      c.fillStyle = ["#719ac56b","#477cbf69","#195984ac"][i];
      c.beginPath();
      c.moveTo(94,32);
      for (let x=94;x>=6+i*19;x-=2) {
        const y = 19+i*9-.4*x+6*Math.sin(x*.095+i+side)+2*Math.sin(x*.43);
        c.lineTo(x,y);
      }
      c.lineTo(6+i*19,32);
      c.fill();
    }
    c.restore();
  }
  c.restore();
}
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
  // Draw Chinese lettering at two samples per atlas unit when supported.
  // The logical UVs remain identical on smaller WebGL implementations.
  const scale=scene.getEngine().getCaps().maxTextureSize>=2*W ? 2 : 1;
  let pixels = new Uint8Array(4);
  if (canvas) {
    canvas.width = scale*W;
    canvas.height = scale*H;
    const c = canvas.getContext("2d");
    if (c) {
      c.scale(scale,scale);
      const rand = random(97);
      lettering.forEach((title, i) => {
        const x = (i % 4) * COL,
          y = Math.floor(i / 4) * ROW;
        const shop = i < stores.length;
        const frame = shop ? [2,1,3,0,4,2,0,1,4,0,1,2,3,4,0,2][i%16] : 0;
        const [bg, fg] = i === 33 || i === 52 ? ["#192643", "#f0f3fa"]
          : i === 36 ? ["#782f28", "#ffe29c"] : !shop ? (i >= 40 && i < 48 ? ["#235f77", "#f9f7e6"] : paint[i%8])
          : frame === 2 ? ["#45332c", "#fde5ad"]
          : frame === 4 ? ["#faf1db", i%2 ? "#284a67" : "#bd362a"]
          : paint[(i+Math.floor(i/8)*3)%8];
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
        if (frame === 1 || frame === 4) {
          c.fillRect(x,y+ROW-5,COL,4);
          c.fillRect(x+7,y+8,6,ROW-22);
          c.fillRect(x+COL-13,y+8,6,ROW-22);
        } else if (frame === 2 || (!shop && i < 56)) {
          c.strokeRect(x + 5, y + 3, COL - 10, ROW - 6);
        } else if (frame === 3) {
          // Citrus, produce and food shops use the county's orange motif.
          c.fillStyle = "#f4a233";
          c.beginPath();
          c.arc(x+42,y+35,18,0,2*Math.PI);
          c.fill();
          c.fillStyle = "#529052";
          c.beginPath();
          c.ellipse(x+50,y+11,12,5,-.42,0,2*Math.PI);
          c.fill();
          c.fillStyle = fg;
        }
        c.textAlign = "center";
        c.textBaseline = "middle";

        const vertical = i >= 56;
        const advance = vertical ? 54 : (shop ? [402,443,376,389,431][frame] : 416) / title.length;
        c.font =
          (frame === 2 ? 'bold 48px "Kaiti SC", "KaiTi", ' : "900 48px ") +
          (frame === 2 || i % 3 === 0 ? '"Songti SC", "Noto Serif CJK SC", serif' : '"Microsoft YaHei","Noto Sans CJK SC", sans-serif');
        Array.from(title).forEach((s, j) => {
          c.save();
          c.translate(x + (frame === 3 ? 274 : 256) + (j - (title.length - 1) / 2) * advance, y + 32);
          if (vertical) c.rotate(-Math.PI / 2);
          else if (i >= 40 && i < 48) c.scale(Math.min(2.65, advance / 51), 1);
          else c.scale(Math.min(1.48, advance / 59), 1);
          c.fillText(s, 0, 1);
          c.restore();
        });
        if (i >= 32 && i < 40 && i !== 33 && i !== 36) {
          c.font = "bold 16px sans-serif";
          c.fillText("★", x + 29, y + 32);
          c.fillText("★", x + 483, y + 32);
        }
        for (let k = 0; k < 300; k++) {
          c.fillStyle = rand() < 0.47 ? "#312d2337" : "#d4c9a92d";
          c.fillRect(x + 2 + rand() * 502, y + 2 + rand() * 55, rand() * 2.98, 0.3 + rand() * 1.31);
        }
      });
      for (const [slot, name, paper, ink] of Object.values(tablets)) {
        const u = tabletU(slot), v = tabletV(slot), advance = 168 / name.length;
        c.fillStyle = paper;
        c.fillRect(u - 94, v - 32, 188, 64);
        if (slot === tablets.tollName[0]) gorge(c,u,v);
        c.fillStyle = ink;
        c.font = slot === tablets.tollName[0] ? 'bold 51px "Kaiti SC", "KaiTi", "Noto Serif CJK SC", serif' :
          slot === tablets.hospital[0] || slot >= 6 ? '900 41px "Noto Sans CJK SC", sans-serif' :
          'bold 47px "Kaiti SC", "KaiTi", "Noto Serif CJK SC", serif';
        if (slot === tablets.tollRoad[0] || slot === tablets.tollETC[0]) {
          c.fillText(name,u,v+1,163);
          continue;
        }
        for (const [i, glyph] of Array.from(name).entries()) {
          c.save();
          c.translate(u + (slot === tablets.tollName[0] ? 62 : advance) * (i - (name.length - 1) / 2), v + 1);
          if (slot === tablets.tollName[0]) c.scale(.51,1);
          if (verticalTablet(slot)) {
            c.rotate(-Math.PI / 2);
            c.scale(1, Math.min(1, advance/45));
          }
          c.fillText(glyph, 0, 0, advance * .95);
          c.restore();
        }
      }
      pixels = new Uint8Array(c.getImageData(0, 0, W*scale, H*scale).data.buffer);
    }
  }
  const tex = RawTexture.CreateRGBATexture(
    pixels,
    pixels.length > 4 ? W*scale : 1,
    pixels.length > 4 ? H*scale : 1,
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
// U bands shared with windowsGLSL. Even the widest facade leaves room for
// the distant outline's separate UV tag at -64.
export type WindowStyle = boolean | "grille" | "curtain" | "display";
const panels = { window: 1, barred: 2, shutter: 3, factory: 4 } as const;

/** In right-handed mode an observer on -Z sees +X on the left. */
export class Building extends Props {
  protected override uvs: number[] = [];

  /** Preserve the panel and lettering atlas while marking the plain
   * surfaces seen through a single plane of display-case glass. */
  behindGlass(draw: () => void) {
    this.groupUV(0,0);
    const first = this.uvs.length;
    draw();
    this.groupUV(0,0);
    for (let i=first; i<this.uvs.length; i+=2) {
      if (this.uvs[i]===0 && this.uvs[i+1]===0) this.uvs[i+1]=1;
    }
  }

  /** The full height of a stack of windows occupies a single quad.
   * Horizontal coordinates count bays, vertical coordinates count floors.
   * A distant facade can extend below the lobby without shifting its lamps. */
  bays(color: Tint, a: Vertex, b: Vertex, height: number, columns: number, floors: number, style: WindowStyle = false, baseFloor = 0) {
    const up = ([x,y,z]: Vertex): Vertex => [x, y+height, z];
    this.quad(color, a, b, up(b), up(a));
    const u = style === "grille" ? -48 : style === "display" ? -42 : style === "curtain" ? -22 : style ? -32 : -12;
    this.mapLastQuad(u, floors, u - columns, baseFloor);
  }

  /** Offset the UV range of an entire silhouette. A tile can now draw
   * distant shop houses and full-time hillside blocks in the same pass. */
  distant(draw: () => void) {
    this.groupUV(0,0);
    const first = this.uvs.length;
    draw();
    this.groupUV(0,0);
    for (let i=first; i<this.uvs.length; i+=2) this.uvs[i] -= 64;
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

  tablet(key: Tablet, x: number, y: number, z: number, w: number, h: number) {
    const slot = tablets[key][0], u = tabletU(slot), v = tabletV(slot);
    const a: Vertex = [x+w/2,y-h/2,z], b: Vertex = [x-w/2,y-h/2,z];
    const c: Vertex = [x-w/2,y+h/2,z], d: Vertex = [x+w/2,y+h/2,z];
    const lit = key === "hospital" || key === "hotelEntry" || key === "roofHotel" || key === "yangyang" ||
      key === "tollClosed" || key === "tollETC" || key === "tollName";
    const pigment: Tint = [1,1,1,lit ? Finish.lamp : Finish.enamel];
    if (verticalTablet(slot)) this.quad(pigment,d,a,b,c);
    else this.quad(pigment,a,b,c,d);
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
