/**
 * Progressive UI corruption used only by the endless road. Core controls
 * remain interactive; the class only drives CSS offsets/ghosting and
 * produces optional corrupted status copy.
 */
export class UiFracture {
  private readonly root: HTMLElement;
  private readonly hud: HTMLElement | null;
  private readonly collapseLayer: HTMLElement | null;
  private amount = 0;
  private lastNoiseTick = -1;

  constructor(root: HTMLElement, hud: HTMLElement | null) {
    this.root = root;
    this.hud = hud;
    this.collapseLayer = root.querySelector<HTMLElement>("#signalCollapse");
    this.reset();
  }

  get level(): number {
    return this.amount;
  }

  get isTerminal(): boolean {
    return this.amount >= 0.88;
  }

  update(amount: number, elapsedSeconds: number): void {
    this.amount = clamp01(amount);
    if (this.amount < 0.015) {
      this.resetStyles();
      return;
    }

    const collapse = smoothstep01((this.amount - 0.62) / 0.38);
    const tick = Math.floor(elapsedSeconds * (3 + this.amount * 12));
    const x = signedHash(tick * 11 + 1) * this.amount * (7 + collapse * 19);
    const y = signedHash(tick * 17 + 2) * this.amount * (4 + collapse * 11);
    const ghostX = signedHash(tick * 23 + 3) * (2 + this.amount * 9 + collapse * 21);
    const rotation = signedHash(tick * 29 + 4) * this.amount * (0.7 + collapse * 1.1);
    const scanY = hash01(tick * 31 + 5) * 96;

    this.root.classList.add("ui-fracture");
    this.root.classList.toggle("ui-collapse", collapse > 0.02);
    this.root.style.setProperty(
      "--fracture-opacity",
      Math.min(0.78, this.amount * 0.4 + collapse * 0.36).toFixed(3),
    );
    this.root.style.setProperty("--fracture-terminal-opacity", collapse.toFixed(3));
    this.root.style.setProperty("--fracture-x", `${x.toFixed(2)}px`);
    this.root.style.setProperty("--fracture-y", `${y.toFixed(2)}px`);
    this.root.style.setProperty("--fracture-ghost-x", `${ghostX.toFixed(2)}px`);
    this.root.style.setProperty("--fracture-rotation", `${rotation.toFixed(3)}deg`);
    this.root.style.setProperty("--fracture-scan-y", `${scanY.toFixed(2)}vh`);

    if (this.hud) {
      const source = this.hud.textContent ?? "";
      this.hud.dataset.ghost = this.corruptText(source, elapsedSeconds, 0.42 + collapse * 0.58);
    }

    if (this.collapseLayer && collapse > 0.015) {
      const noiseTick = Math.floor(elapsedSeconds * (1.5 + collapse * 5));
      if (noiseTick !== this.lastNoiseTick) {
        this.lastNoiseTick = noiseTick;
        this.collapseLayer.textContent = buildNoiseField(noiseTick, collapse);
      }
    }
  }

  corruptText(text: string, elapsedSeconds: number, strength = 1): string {
    if (this.amount < 0.12 || text.length === 0) return text;
    const tick = Math.floor(elapsedSeconds * (4.5 + this.amount * 4));
    const collapse = smoothstep01((this.amount - 0.62) / 0.38);
    const probability = clamp01(
      (this.amount * 0.24 + collapse * 0.8) * clamp01(strength),
    );
    const glyphs = "·/\\?_#01▓▒░※⌁⊘⌇◌∆";
    let result = "";
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const keepSpace = char === " " && collapse < 0.72;
      if (char === "\n" || keepSpace || hash01(tick * 101 + i * 37) >= probability) {
        result += char;
        continue;
      }
      const glyphIndex = Math.floor(hash01(tick * 53 + i * 71) * glyphs.length);
      result += glyphs[glyphIndex];
    }
    return result;
  }

  reset(): void {
    this.amount = 0;
    this.resetStyles();
  }

  dispose(): void {
    this.reset();
  }

  private resetStyles(): void {
    this.root.classList.remove("ui-fracture");
    this.root.classList.remove("ui-collapse");
    this.root.style.setProperty("--fracture-opacity", "0");
    this.root.style.setProperty("--fracture-terminal-opacity", "0");
    this.root.style.setProperty("--fracture-x", "0px");
    this.root.style.setProperty("--fracture-y", "0px");
    this.root.style.setProperty("--fracture-ghost-x", "0px");
    this.root.style.setProperty("--fracture-rotation", "0deg");
    this.root.style.setProperty("--fracture-scan-y", "0vh");
    if (this.hud) this.hud.dataset.ghost = "";
    if (this.collapseLayer) this.collapseLayer.textContent = "";
    this.lastNoiseTick = -1;
  }
}

function buildNoiseField(seed: number, collapse: number): string {
  const glyphs = "01/\\?▓▒░#※⌁⊘⌇◌∆◇◍";
  const rows: string[] = [];
  const density = 0.08 + collapse * 0.78;
  for (let row = 0; row < 52; row++) {
    let line = "";
    const tear = hash01(seed * 97 + row * 31) < collapse * 0.34;
    for (let column = 0; column < 132; column++) {
      const value = hash01(seed * 131 + row * 47 + column * 19);
      if (!tear && value > density) {
        line += " ";
        continue;
      }
      const glyphIndex = Math.floor(
        hash01(seed * 71 + row * 113 + column * 53) * glyphs.length,
      );
      line += glyphs[glyphIndex];
    }
    rows.push(line);
  }
  return rows.join("\n");
}

function hash01(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function signedHash(seed: number): number {
  return hash01(seed) * 2 - 1;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep01(value: number): number {
  const clamped = clamp01(value);
  return clamped * clamped * (3 - 2 * clamped);
}
