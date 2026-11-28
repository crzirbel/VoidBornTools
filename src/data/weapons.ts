import type { TestAttribute, Weapon, WeaponKind } from "../types";
import { makeId } from "../types";
import { STORE_SECTIONS } from "./store";
import type { StoreSection, WeaponRow } from "./store";

export interface WeaponCatalogEntry {
  name: string;
  category: string;
  gold: number;
  rng: string;
  kind: WeaponKind;
  baseDice: number; // melee: 0 = "FGT" (all core melee weapons use plain FGT); ranged: dice count
  hit: TestAttribute | "";
  dmg: string;
  traits: string;
}

// The catalog is derived from the store data (store.ts, transcribed from the
// rulebook's Buy Gear pages), so prices and stats only live in one place.
// Mapping from the printed columns to the sheet's weapon model:
// - ATK "FGT" / "FGT+1" -> melee, baseDice 0 / 1 (extra dice on top of FGT)
// - ATK "nD10" -> ranged with n dice; "-" (Spew weapons, which auto-hit) -> 1
// - "-" in HIT, DMG or Traits -> empty (HIT "-" means the weapon is Varied or
//   has no HIT roll)
// - Gold "100+" (Daemon weapons) -> 100
// - Weapons with two stacked profiles (Grenade/Missile Launcher) become one
//   catalog entry per profile, labelled by that profile's DMG.

const TEST_ATTRIBUTES: readonly string[] = ["STR", "AGL", "TGH", "INT", "WIL", "PRS"];

/** Catalog category for each store section (the sheet's catalog groups Cold Market items by faction). */
function categoryFor(section: StoreSection): string {
  return section.group ?? section.title;
}

const dash = (v: string) => (v === "-" ? "" : v);

function catalogEntriesFor(row: WeaponRow, category: string): WeaponCatalogEntry[] {
  const melee = row.atk.startsWith("FGT");
  const baseDice = melee ? (row.atk === "FGT+1" ? 1 : 0) : Number.parseInt(row.atk, 10) || 1;
  const hit = (TEST_ATTRIBUTES.includes(row.hit) ? row.hit : "") as TestAttribute | "";
  const profiles = Array.isArray(row.dmg) ? row.dmg.length : 1;
  const pick = (cell: string | string[], i: number) => (Array.isArray(cell) ? cell[i] : cell);
  return Array.from({ length: profiles }, (_, i) => ({
    name: profiles > 1 ? `${row.name} (DMG ${pick(row.dmg, i)})` : row.name,
    category,
    gold: Number.parseInt(row.gold, 10) || 0,
    rng: pick(row.rng, i),
    kind: (melee ? "melee" : "ranged") as WeaponKind,
    baseDice,
    hit,
    dmg: dash(pick(row.dmg, i)),
    traits: dash(pick(row.traits, i)),
  }));
}

// Pets share the weapon-table layout but are bought as wargear (wargear.ts).
const WEAPON_SECTIONS = STORE_SECTIONS.filter(
  (s): s is Extract<StoreSection, { kind: "weapon" }> => s.kind === "weapon" && s.title !== "Pets"
);

// Same order the catalog has always used: melee first, then ranged, then Cold Market factions.
const CATEGORY_ORDER = [
  "One-Handed Melee", "Two-Handed Melee", "Pistols", "Guns", "Cannons", "Grenades",
  "Aeldari", "Other Xenos", "Ork", "Chaos",
];

export const WEAPON_CATALOG: WeaponCatalogEntry[] = CATEGORY_ORDER.flatMap((category) =>
  WEAPON_SECTIONS.filter((s) => categoryFor(s) === category).flatMap((s) =>
    s.rows.flatMap((row) => catalogEntriesFor(row, category))
  )
);

export function weaponFromCatalog(entry: WeaponCatalogEntry): Weapon {
  return {
    id: makeId("w"),
    name: entry.name,
    rng: entry.rng,
    kind: entry.kind,
    baseDice: entry.baseDice,
    hit: entry.hit,
    dmg: entry.dmg,
    traits: entry.traits,
    atkBonus: 0,
    hitBonus: 0,
    dmgBonus: 0,
    extraDmgDicePerHit: 0,
  };
}

export function searchWeaponCatalog(query: string): WeaponCatalogEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return WEAPON_CATALOG;
  return WEAPON_CATALOG.filter(
    (w) => w.name.toLowerCase().includes(q) || w.category.toLowerCase().includes(q) || w.traits.toLowerCase().includes(q)
  );
}
