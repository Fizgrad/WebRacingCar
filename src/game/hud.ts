/** Instruments are fixed nodes; only rewrite values that actually changed. */
export function createHud(root: HTMLElement) {
  let lastRevs = -1;
  // textContent on an element replaces the whole text node. Reuse the
  // four instrument labels through speed changes and gear shifts.
  const label = (id: string) => root.querySelector(id)!.firstChild!;
  const gear = label("#gear");
  const meter = root.querySelector<HTMLElement>(".meter")!;
  const speed = label("#speed");
  const bar = root.querySelector<HTMLElement>(".speedTrack i")!;
  const trip = label("#odometer");
  const condition = label("#condition");
  const health = root.querySelector<HTMLElement>(".condition")!;
  const hints = root.querySelector<HTMLElement>("#driveHints")!;

  function put(node: ChildNode, value: string) {
    if (value !== node.nodeValue) node.nodeValue = value;
  }

  return (kmh: number, ratio: number, revs: number, meters: number,
    showHints: boolean, damage: number) => {
    put(speed, String(Math.round(kmh)).padStart(3, "0"));
    put(gear, ratio < 0 ? "R" : ratio === 0 ? "–" : String(ratio));
    const remaining = damage >= 1 ? 0 : Math.max(1, Math.round(100 * (1 - damage)));
    if (condition.nodeValue !== remaining + "%") {
      condition.nodeValue = remaining + "%";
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
  };
}
