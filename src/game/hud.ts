import { formatLap, type RaceSnapshot } from "./race";

/** Instruments are fixed nodes; only rewrite values that actually changed. */
export function createHud(root: HTMLElement) {
  let lastSpeed = -1;
  const speed = root.querySelector<HTMLElement>("#speed")!;
  const bar = root.querySelector<HTMLElement>(".speedTrack i")!;
  const trip = root.querySelector<HTMLElement>("#odometer")!;
  const timing = root.querySelector<HTMLElement>(".race")!;
  const lap = root.querySelector<HTMLElement>("#lap")!;
  const checkpoint = root.querySelector<HTMLElement>("#checkpoint")!;
  const current = root.querySelector<HTMLElement>("#lapTime")!;
  const best = root.querySelector<HTMLElement>("#bestTime")!;
  const hints = root.querySelector<HTMLElement>("#driveHints")!;

  function put(node: HTMLElement, value: string) {
    if (value !== node.textContent) node.textContent = value;
  }

  return (kmh: number, meters: number, race: RaceSnapshot | undefined, showHints: boolean) => {
    const k = Math.round(kmh);
    if (lastSpeed !== k) {
      lastSpeed = k;
      put(speed, String(k).padStart(3, "0"));
      bar.style.transform = "scaleX(" + Math.min(1, k / 300) + ")";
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
