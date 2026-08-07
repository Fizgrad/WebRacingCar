/**
 * Progressive UI corruption used only by the endless road. Core controls
 * remain interactive; the class only drives CSS offsets/ghosting and
 * produces optional corrupted status copy.
 */
export class UiFracture {
  private readonly root: HTMLElement;
  private readonly hud: HTMLElement | null;
  private amount = 0;

  constructor(root: HTMLElement, hud: HTMLElement | null) {
    this.root = root;
    this.hud = hud;
    this.reset();
  }

  get level(): number {
    return this.amount;
  }

  update(amount: number, elapsedSeconds: number): void {
    this.amount = clamp01(amount);
    if (this.amount < 0.015) {
      this.resetStyles();
      return;
    }

    const tick = Math.floor(elapsedSeconds * (3 + this.amount * 9));
    const x = signedHash(tick * 11 + 1) * this.amount * 7;
    const y = signedHash(tick * 17 + 2) * this.amount * 4;
    const ghostX = signedHash(tick * 23 + 3) * (2 + this.amount * 9);
    const rotation = signedHash(tick * 29 + 4) * this.amount * 0.7;
    const scanY = hash01(tick * 31 + 5) * 96;

    this.root.classList.add("ui-fracture");
    this.root.style.setProperty("--fracture-opacity", (this.amount * 0.34).toFixed(3));
    this.root.style.setProperty("--fracture-x", `${x.toFixed(2)}px`);
    this.root.style.setProperty("--fracture-y", `${y.toFixed(2)}px`);
    this.root.style.setProperty("--fracture-ghost-x", `${ghostX.toFixed(2)}px`);
    this.root.style.setProperty("--fracture-rotation", `${rotation.toFixed(3)}deg`);
    this.root.style.setProperty("--fracture-scan-y", `${scanY.toFixed(2)}vh`);

    if (this.hud) {
      const source = this.hud.textContent ?? "";
      this.hud.dataset.ghost = this.corruptText(source, elapsedSeconds, 0.4);
    }
  }

  corruptText(text: string, elapsedSeconds: number, strength = 1): string {
    if (this.amount < 0.12 || text.length === 0) return text;
    const tick = Math.floor(elapsedSeconds * 4.5);
    const probability = this.amount * 0.18 * clamp01(strength);
    const glyphs = "·/\\?_#01";
    let result = "";
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === " " || char === "\n" || hash01(tick * 101 + i * 37) >= probability) {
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
    this.root.style.setProperty("--fracture-opacity", "0");
    this.root.style.setProperty("--fracture-x", "0px");
    this.root.style.setProperty("--fracture-y", "0px");
    this.root.style.setProperty("--fracture-ghost-x", "0px");
    this.root.style.setProperty("--fracture-rotation", "0deg");
    this.root.style.setProperty("--fracture-scan-y", "0vh");
    if (this.hud) this.hud.dataset.ghost = "";
  }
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
