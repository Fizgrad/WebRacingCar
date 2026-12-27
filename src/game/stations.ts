import { CHAMBER_TRACKS } from "./chamber";
import { CLUB_TRACKS } from "./club";
import { REVERIES } from "./reveries";
import { DREAM_TRACKS, type Score } from "./score";

interface Station {
  id: string;
  label: string;
  tracks: readonly Score[];
}

export const stations: readonly Station[] = [
  { id:"dream", label:"梦核音乐", tracks:[...REVERIES,...DREAM_TRACKS] },
  { id:"classical", label:"古典乐", tracks:CHAMBER_TRACKS },
  { id:"electronic", label:"电音", tracks:CLUB_TRACKS },
];
