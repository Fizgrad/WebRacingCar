import { formatLap, type RaceSnapshot } from "./race";

/** Instruments are fixed nodes; only rewrite values that actually changed. */
export function createHud(root: HTMLElement) {
  let lastRevs = -1;
  const gear = root.querySelector<HTMLElement>("#gear")!;
  const meter = root.querySelector<HTMLElement>(".meter")!;
  const speed = root.querySelector<HTMLElement>("#speed")!;
  const bar = root.querySelector<HTMLElement>(".speedTrack i")!;
  const trip = root.querySelector<HTMLElement>("#odometer")!;
  const condition = root.querySelector<HTMLElement>("#condition")!;
  const health = root.querySelector<HTMLElement>(".condition")!;
  const timing = root.querySelector<HTMLElement>(".race")!;
  const lap = root.querySelector<HTMLElement>("#lap")!;
  const checkpoint = root.querySelector<HTMLElement>("#checkpoint")!;
  const current = root.querySelector<HTMLElement>("#lapTime")!;
  const best = root.querySelector<HTMLElement>("#bestTime")!;
  const hints = root.querySelector<HTMLElement>("#driveHints")!;

  function put(node: HTMLElement, value: string) {
    if (value !== node.textContent) node.textContent = value;
  }

  return (kmh: number, ratio: number, revs: number, meters: number, race: RaceSnapshot | undefined,
    showHints: boolean, damage: number) => {
    put(speed, String(Math.round(kmh)).padStart(3, "0"));
    put(gear, ratio < 0 ? "R" : ratio === 0 ? "–" : String(ratio));
    const remaining = damage >= 1 ? 0 : Math.max(1, Math.round(100 * (1 - damage)));
    if (condition.textContent !== remaining + "%") {
      put(condition, remaining + "%");
      health.style.setProperty("--remaining", remaining + "%");
      health.classList.toggle("low", remaining <= 30);
    }
    const percent = Math.round(revs * 100);
    if (lastRevs !== percent) {
      lastRevs = percent;
      bar.style.transform = "scaleX(" + percent / 100 + ")";
      meter.classList.toggle("redline", percent >= 91);
    }
    put(trip, (meters / 1000).toFixed(2) + " km");
    if (hints.hidden === showHints) hints.hidden = !showHints;
    if (timing.hidden === !!race?.enabled) timing.hidden = !race?.enabled;
    if (!race?.enabled) return;
    put(lap, "LAP " + race.lap);
    put(checkpoint, "CP " + (race.checkpoint || race.checkpointCount) + "/" + race.checkpointCount);
    put(current, formatLap(race.currentLapMs));
    put(best, formatLap(race.bestLapMs));
  };
}
