import type { WargearEntry } from "../types";
import { makeId, emptyWargearEffects } from "../types";
import { STORE_SECTIONS } from "./store";
import type { DescRow, StoreSection, VehicleRow, WeaponRow } from "./store";

export interface WargearCatalogEntry {
  name: string;
  category: string;
  gold: number;
  description: string;
  // Only set on the handful of items that actually move the sheet's math
  // (armor, fields, shields, and a few named Wargear pieces). Everything
  // else is flavor-only and gets emptyWargearEffects() at add-time.
  effects?: Partial<import("../types").WargearEffects>;
}

// The catalog is derived from the store data (store.ts, transcribed from the
// rulebook's Buy Gear pages), so prices and descriptions only live in one
// place. Vehicles and Pets have stat columns in the rulebook; their catalog
// description is built from those columns.

/** Catalog category for each store table (Bottle of… and Taste of… are both Consumables). */
const CATEGORY: Record<string, string> = {
  Protection: "Armor",
  Wargear: "Wargear",
  Bionics: "Bionics",
  "Medicae Treatment": "Medicae",
  Vehicles: "Vehicles",
  Pets: "Pets",
  "Bottle of…": "Consumables",
  "Taste of…": "Consumables",
};

// Only the items that actually move the sheet's math (armor, fields,
// shields, and a few named Wargear pieces). Everything else is flavor-only
// and gets emptyWargearEffects() at add-time.
const EFFECTS: Record<string, WargearCatalogEntry["effects"]> = {
  "Flak Armor": { savBonus: 2, savCategory: "armorOrField" },
  "Mesh Armor": { savBonus: 3, savCategory: "armorOrField" },
  "Carapace Armor": { savBonus: 4, savCategory: "armorOrField" },
  "Power Armor": { savBonus: 5, savCategory: "armorOrField" },
  "Terminator Armor": { savBonus: 6, savCategory: "armorOrField" },
  "Refractor Field": { savBonus: 3, savCategory: "armorOrField" },
  "Conversion Field": { savBonus: 5, savCategory: "armorOrField" },
  "Combat Shield": { savBonus: 1, savCategory: "shield" },
  "Storm Shield": { tghBonus: 1, savCategory: "shield" },
  "Holy Water": { meleeHitBonus: 1 },
  "Rounds - Hellfire": { rangedAtkBonus: 1 },
  "Sight - Laser": { rangedHitBonus: 1 },
};

const blank = (v: string) => !v || v === "-";

function vehicleDescription(v: VehicleRow): string {
  const parts = [`MOV ${v.mov}`, `STR ${v.str}`, `AGL ${v.agl}`, `TGH ${v.tgh}`];
  if (!blank(v.fgt)) parts.push(`FGT ${v.fgt}`);
  parts.push(`SAV ${v.sav}`, `${v.seats} ${v.seats === "1" ? "Seat" : "Seats"}`);
  if (!blank(v.traits)) parts.push(v.traits);
  return parts.join(", ");
}

function petDescription(p: WeaponRow): string {
  const traits = blank(String(p.traits)) ? "" : String(p.traits);
  if (blank(p.atk)) return traits; // Servo-skull: no attack profile
  const stats = `RNG ${p.rng}, ATK ${p.atk}, HIT ${p.hit}, DMG ${p.dmg}`;
  return traits ? `${stats}. ${traits}` : stats;
}

function rowsToCatalog(section: StoreSection): WargearCatalogEntry[] {
  const category = CATEGORY[section.title];
  if (!category) return [];
  return (section.rows as (DescRow | VehicleRow | WeaponRow)[]).map((row) => {
    const description =
      section.kind === "vehicle"
        ? vehicleDescription(row as VehicleRow)
        : section.kind === "weapon"
          ? petDescription(row as WeaponRow)
          : (row as DescRow).description;
    const effects = EFFECTS[row.name];
    return {
      name: row.name,
      category,
      gold: Number.parseInt(row.gold, 10) || 0,
      description,
      ...(effects ? { effects } : {}),
    };
  });
}

// Same order the catalog has always used.
const CATEGORY_ORDER = ["Armor", "Wargear", "Bionics", "Medicae", "Vehicles", "Pets", "Consumables"];

export const WARGEAR_CATALOG: WargearCatalogEntry[] = STORE_SECTIONS.flatMap(rowsToCatalog).sort(
  (a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
);

export function wargearFromCatalog(entry: WargearCatalogEntry): WargearEntry {
  return {
    id: makeId("wg"),
    name: entry.name,
    quantity: 1,
    description: entry.description,
    equipped: false,
    effects: { ...emptyWargearEffects(), ...(entry.effects ?? {}) },
  };
}

export function searchWargearCatalog(query: string): WargearCatalogEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return WARGEAR_CATALOG;
  return WARGEAR_CATALOG.filter(
    (w) => w.name.toLowerCase().includes(q) || w.category.toLowerCase().includes(q) || w.description.toLowerCase().includes(q)
  );
}
