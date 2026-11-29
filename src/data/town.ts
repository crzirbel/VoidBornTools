// Session tables from Departmento Colonia v.0-2, page 10 ("Build Your Town"),
// transcribed verbatim. Used by the Arbitrator's Begin Session panel and
// shown on the /rules page.

import type { Season, StatKey } from "../types";

export const OUTBREAK_INTRO = "Recent Outbreak: roll D100, decrease stat by 1 while Diseased. 50% chance to start diseased.";

/**
 * Recent Outbreak (D100). The tens digit picks the row and the ones digit
 * picks the column; the column also decides which stat the disease lowers.
 */
export const OUTBREAK_COLUMNS: { label: string; range: [number, number]; stat: StatKey; statLabel: string }[] = [
  { label: "0", range: [0, 0], stat: "mov", statLabel: "-MOV" },
  { label: "1-2", range: [1, 2], stat: "str", statLabel: "-STR" },
  { label: "3-4", range: [3, 4], stat: "agl", statLabel: "-AGL" },
  { label: "5-6", range: [5, 6], stat: "tgh", statLabel: "-TGH" },
  { label: "7", range: [7, 7], stat: "int", statLabel: "-INT" },
  { label: "8", range: [8, 8], stat: "wil", statLabel: "-WIL" },
  { label: "9", range: [9, 9], stat: "prs", statLabel: "-PRS" },
];

/** Rows by tens digit: OUTBREAK_ROWS[3] is the "30" row. Names are in OUTBREAK_COLUMNS order. */
export const OUTBREAK_ROWS: { label: string; names: string[] }[] = [
  { label: "00", names: ["Grave Fever", "Emperor’s Peace", "Corpse Bloom", "Chapel Rot", "Grief Mold", "Warp Blister", "Casket Cough"] },
  { label: "10", names: ["Carrion Flux", "Widow’s Blight", "Gallow’s Breath", "Crimson Wither", "Gloom Fever", "Pale Communion", "Psalm of Flesh"] },
  { label: "20", names: ["Bone Plague", "Cinder Flesh", "Hexlung", "Hollow Blood", "Mourning Pox", "Soul Scabs", "Crypt Fever"] },
  { label: "30", names: ["Halo Necrosis", "Sable Rot", "Consumption", "Void Pox", "Skull Rash", "Confessor’s Pox", "Charnel Blight"] },
  { label: "40", names: ["Black Blood", "Shroud Blight", "Carrion Lung", "Black Litany", "Gilded Decay", "Saint’s Scourge", "Carrion Skin"] },
  { label: "50", names: ["White Choir", "Dusk Fever", "Snakebite Rash", "Iron Wasting", "Warp Leech", "Pale Curse", "Crystal Sepsis"] },
  { label: "60", names: ["Gellar Rot", "Rotfather", "Eldritch Bloom", "Gangrene", "Omnissiah Rust", "Blood Psalm", "Commissar’s Pox"] },
  { label: "70", names: ["Father’s Pus", "Spore Fever", "Hive Scab", "Leprosy", "Maledictum", "Martyr’s Pox", "Ruinstorm"] },
  { label: "80", names: ["Mother’s Tears", "The Shadow", "Ash Fever", "Bone Rust", "Pariah Chill", "Doom of Isha", "Wax Brain"] },
  { label: "90", names: ["Ripper Guts", "Dark Rot", "Candle Moss", "Crown of Flies", "Noctilith Pus", "The Wasting", "Red Blight"] },
];

export interface OutbreakResult {
  roll: number;
  name: string;
  stat: StatKey;
}

/** Disease and stat for a D100 roll (0-99). */
export function outbreakFor(roll: number): OutbreakResult {
  const row = OUTBREAK_ROWS[Math.floor(roll / 10)];
  const ones = roll % 10;
  const colIndex = OUTBREAK_COLUMNS.findIndex((c) => ones >= c.range[0] && ones <= c.range[1]);
  return { roll, name: row.names[colIndex], stat: OUTBREAK_COLUMNS[colIndex].stat };
}

export const WEATHER_INTRO = "Weather: roll D10 each session. Compare to your current season.";

export const SEASONS: Season[] = ["Monsoon", "The Bloom", "Midsummer", "The Harvest", "Wintertide"];

/** Weather (D10) by season: WEATHER[roll][seasonIndex], seasons in SEASONS order. */
export const WEATHER: string[][] = [
  ["Sun Shower", "Sunny", "Sunny", "Sunny", "Sunny"],
  ["Drizzle", "Partly Cloudy", "Drought", "Foggy Morning", "Partly Cloudy"],
  ["Steady Rain", "Mostly Cloudy", "Windy", "Crisp Wind", "Mostly Cloudy"],
  ["Rain & Fog", "Cloudy", "Fire Watch", "Cloudy", "Cloudy"],
  ["Thunderstorm", "Foggy Morning", "Dusty", "Steady Rain", "Thundersnow"],
  ["Hail & Winds", "Light Rain", "Sunny", "Drizzle", "Winter Rain"],
  ["Afternoon Showers", "Isolated Storms", "Scattered Storms", "Freezing Rain", "Freezing Rain"],
  ["Cloudy", "Mostly Cloudy", "Hurricane", "Sleet", "Sleet"],
  ["Tornado", "Partly Cloudy", "Forest Fire", "Partly Cloudy", "Snow"],
  ["Freak Blizzard", "Sunny", "Smoke", "Freak Blizzard", "Blizzard"],
];

export function weatherFor(season: Season, roll: number): string {
  return WEATHER[roll][SEASONS.indexOf(season)];
}
