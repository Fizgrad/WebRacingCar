import type { DreamRadio } from "./radio";
import { stations } from "./stations";

/** The timer replaces the radio in races. Its pause dialog offers the
 * same playlist, including on phones without the G/H/N shortcuts. */
export function radioControls(radio: DreamRadio, preset: string | null) {
  const root = document.getElementById("dreamRadio")!;
  const station = document.querySelector<HTMLSelectElement>("#musicStation")!;
  const track = document.querySelector<HTMLSelectElement>("#musicTrack")!;
  const toggle = document.querySelector<HTMLButtonElement>("#musicToggle")!;
  const race = document.querySelector<HTMLSelectElement>("#trialRadio")!;
  const counter = document.getElementById("musicStatus")!;
  const events = new AbortController();
  const options = { signal:events.signal };
  const memory = new Map<string,string>();
  const key = "rallydream.radio.track";
  const number = (n: number) => String(n).padStart(2,"0");
  let auto = true;
  let last = "";

  for (const [i,item] of stations.entries()) {
    station.add(new Option(number(i+1)+"  "+item.label,item.id));
    const group = document.createElement("optgroup");
    group.label = item.label;
    for (const song of item.tracks) group.append(new Option("♪  "+song.label,song.id));
    race.append(group);
  }
  const start = stations.find(item => item.id === preset);
  if (start) radio.setTrack(start.tracks[0].id);
  else {
    try { radio.setTrack(localStorage.getItem(key) ?? ""); } catch { /* Session only. */ }
  }

  function sync() {
    const { currentStation: channel, currentTrack: id, isPlaying } = radio;
    if (track.dataset.station !== channel.id) {
      track.dataset.station = channel.id;
      station.value = channel.id;
      track.replaceChildren(...channel.tracks.map(song => new Option(song.label,song.id)));
    }
    track.value = id;
    counter.textContent = number(track.selectedIndex+1)+" / "+number(track.length);
    const label = isPlaying ? "暂停电台" : "播放电台";
    toggle.title = label+" (G)";
    toggle.setAttribute("aria-label",label);
    toggle.setAttribute("aria-pressed",String(isPlaying));
    root.classList.toggle("playing",isPlaying);
    race.value = isPlaying ? id : "";
    race.options[0].text = isPlaying ? "暂停电台" : "电台已暂停";
    race.title = isPlaying ? channel.label+" · "+track.selectedOptions[0].text : "选择电台曲目";
    if (last !== id) {
      last = id;
      memory.set(channel.id,id);
      try { localStorage.setItem(key,id); } catch { /* Session only. */ }
    }
  }
  radio.onChange = sync;
  sync();

  function tune(index: number) {
    const item = stations[index];
    radio.setTrack(memory.get(item.id) ?? item.tracks[0].id);
    auto = true;
    radio.start();
  }
  function pauseOrPlay() {
    radio.toggle();
    auto = radio.isPlaying;
  }
  toggle.addEventListener("click",event => {
    if (event.detail) toggle.blur();
    pauseOrPlay();
  },options);
  station.addEventListener("change",() => {
    tune(station.selectedIndex);
    station.blur();
  },options);
  for (const picker of [race,track]) picker.addEventListener("change",() => {
    auto = !!picker.value;
    if (auto) {
      radio.setTrack(picker.value);
      radio.start();
    } else radio.stop();
    picker.blur();
  },options);

  return {
    autoplay() { if (auto) radio.start(); },
    shortcut(code: string) {
      if (code === "KeyG") pauseOrPlay();
      else if (code === "KeyH") tune((station.selectedIndex+1)%stations.length);
      else if (code === "KeyN") {
        radio.nextTrack();
        auto = true;
        radio.start();
      } else return;
      return radio.isPlaying ? radio.currentStation.label+" · "+track.selectedOptions[0].text : "电台已暂停";
    },
    dispose() { events.abort(); radio.onChange = undefined; },
  };
}
