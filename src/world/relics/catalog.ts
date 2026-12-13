import type { Relic } from "./workshop";
import { domestic } from "./domestic";
import { school } from "./school";
import { signal } from "./signal";
import { transit } from "./transit";
import { childhood } from "./childhood";
import { civic } from "./civic";
import { botanical } from "./botanical";
import { architecture } from "./architecture";
import { celestial } from "./celestial";
import { coast } from "./coast";
import { midnight } from "./midnight";

export const relics: readonly Relic[] = [
  ...domestic,
  ...school,
  ...signal,
  ...transit,
  ...childhood,
  ...civic,
  ...botanical,
  ...architecture,
  ...celestial,
  ...coast,
  ...midnight,
];
