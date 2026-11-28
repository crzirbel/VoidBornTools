// Store items from Departmento Colonia v.0-2, pages 12-15 ("Buy Gear"),
// transcribed verbatim from the PDF. This is the single source for item
// stats and prices: the /store page renders these rows directly, and the
// character sheet's weapon/wargear catalogs (weapons.ts, wargear.ts) are
// derived from them, so a fix here lands in both places.
//
// Transcription notes: inch marks are normalised to a plain " (the PDF mixes
// ", ” and “). Cells that hold two stacked values in the PDF (the
// Grenade and Missile Launchers' two firing modes) are arrays.

export type Cell = string | string[];

export interface WeaponRow {
  name: string;
  gold: string;
  rng: Cell;
  atk: string;
  hit: string;
  dmg: Cell;
  traits: Cell;
}

export interface DescRow {
  name: string;
  gold: string;
  description: string;
}

export interface VehicleRow {
  name: string;
  gold: string;
  mov: string;
  str: string;
  agl: string;
  tgh: string;
  fgt: string;
  sav: string;
  seats: string;
  traits: string;
}

interface SectionBase {
  id: string;
  page: number;
  /** Heading the section sits under on the page, e.g. "Cold Market" groups or "Medical Attention". */
  group: string | null;
  title: string;
}
export type StoreSection =
  | (SectionBase & { kind: "weapon"; rows: WeaponRow[] })
  | (SectionBase & { kind: "desc"; rows: DescRow[] })
  | (SectionBase & { kind: "vehicle"; rows: VehicleRow[] });

export const STORE_INTRO = {
  title: "Buy Gear, you have 50 Gold.",
  subtitle: "Each Session you gain a Salary of 10 Gold.",
};

export const COLD_MARKET_INTRO = {
  title: "Cold Market",
  subtitle: "Gain access through abilities and bonds",
};

/** Cold Market groups, in page order. */
export const COLD_MARKET_GROUPS = ["Aeldari", "Ork", "Other Xenos", "Chaos"] as const;

export const STORE_SECTIONS: StoreSection[] = [
  {
    id: "pistols",
    page: 12,
    group: null,
    title: "Pistols",
    kind: "weapon",
    rows: [
      { name: "Thrown Weapon", gold: "0", rng: "STR", atk: "1D10", hit: "STR", dmg: "3", traits: "-" },
      { name: "Handbow", gold: "0", rng: "6\"", atk: "1D10", hit: "PRS", dmg: "3", traits: "-" },
      { name: "Autopistol", gold: "5", rng: "12\"", atk: "2D10", hit: "PRS", dmg: "3", traits: "-" },
      { name: "Laspistol", gold: "5", rng: "12\"", atk: "1D10", hit: "PRS", dmg: "3", traits: "Precise" },
      { name: "Radium Pistol", gold: "15", rng: "12\"", atk: "3D10", hit: "PRS", dmg: "3", traits: "-" },
      { name: "Arc Pistol", gold: "10", rng: "12\"", atk: "2D10", hit: "PRS", dmg: "6", traits: "Hazard" },
      { name: "Bolt Pistol", gold: "10", rng: "12\"", atk: "2D10", hit: "PRS", dmg: "5", traits: "-" },
      { name: "Hand Flamer", gold: "20", rng: "-", atk: "1D10", hit: "PRS", dmg: "4", traits: "Burn, Spew" },
      { name: "Inferno Pistol", gold: "40", rng: "6\"", atk: "1D10", hit: "PRS", dmg: "8", traits: "Pierce" },
      { name: "Plasma Pistol", gold: "40", rng: "12\"", atk: "1D10", hit: "PRS", dmg: "7", traits: "Blast 3\", Hazard" },
      { name: "Archaeotech Pistol", gold: "30", rng: "12\"", atk: "2D10", hit: "PRS", dmg: "8", traits: "Hazard" },
      { name: "Needle Pistol", gold: "40", rng: "12\"", atk: "1D10", hit: "PRS", dmg: "7", traits: "Poison" },
      { name: "Grav Pistol", gold: "40", rng: "12\"", atk: "2D10", hit: "PRS", dmg: "-", traits: "Grav" },
      { name: "Web Pistol", gold: "40", rng: "12\"", atk: "1D10", hit: "PRS", dmg: "-", traits: "Blast 3\", Web" },
    ],
  },
  {
    id: "guns",
    page: 12,
    group: null,
    title: "Guns",
    kind: "weapon",
    rows: [
      { name: "Bow", gold: "0", rng: "12\"", atk: "2D10", hit: "AGL", dmg: "3", traits: "-" },
      { name: "Crossbow", gold: "0", rng: "24\"", atk: "1D10", hit: "AGL", dmg: "3", traits: "-" },
      { name: "Musket", gold: "0", rng: "-", atk: "-", hit: "-", dmg: "3", traits: "Hazard, Spew" },
      { name: "Autogun", gold: "10", rng: "24\"", atk: "2D10", hit: "AGL", dmg: "3", traits: "-" },
      { name: "Shotgun", gold: "10", rng: "-", atk: "-", hit: "-", dmg: "3", traits: "Spew" },
      { name: "Sniper Rifle", gold: "20", rng: "36\"", atk: "1D10", hit: "PRS", dmg: "5", traits: "Precise, Heavy" },
      { name: "Lasgun", gold: "5", rng: "24\"", atk: "1D10", hit: "AGL", dmg: "3", traits: "Precise" },
      { name: "Long Las", gold: "10", rng: "36\"", atk: "1D10", hit: "AGL", dmg: "3", traits: "Precise" },
      { name: "Radium Carbine", gold: "15", rng: "12\"", atk: "3D10", hit: "AGL", dmg: "3", traits: "-" },
      { name: "Radium Jezzail", gold: "25", rng: "48\"", atk: "3D10", hit: "PRS", dmg: "3", traits: "Precise, Heavy" },
      { name: "Arc Rifle", gold: "15", rng: "24\"", atk: "2D10", hit: "AGL", dmg: "6", traits: "Hazard" },
      { name: "Boltgun", gold: "15", rng: "24\"", atk: "2D10", hit: "AGL", dmg: "5", traits: "-" },
      { name: "Flamer", gold: "20", rng: "-", atk: "-", hit: "-", dmg: "5", traits: "Burn, Spew" },
      { name: "Meltagun", gold: "40", rng: "12\"", atk: "1D10", hit: "AGL", dmg: "8", traits: "Pierce" },
      { name: "Plasma Gun", gold: "40", rng: "24\"", atk: "1D10", hit: "AGL", dmg: "7", traits: "Blast 3\", Hazard" },
      { name: "Archaeotech Rifle", gold: "30", rng: "24\"", atk: "2D10", hit: "AGL", dmg: "8", traits: "Hazard" },
      { name: "Needler", gold: "40", rng: "36\"", atk: "1D10", hit: "PRS", dmg: "7", traits: "Precise, Poison" },
      { name: "Graviton Gun", gold: "40", rng: "18\"", atk: "2D10", hit: "AGL", dmg: "-", traits: "Grav" },
      { name: "Webber", gold: "40", rng: "24\"", atk: "1D10", hit: "AGL", dmg: "-", traits: "Blast 3\", Web" },
      { name: "Ion Blaster", gold: "30", rng: "18\"", atk: "2D10", hit: "AGL", dmg: "6", traits: "Pierce" },
    ],
  },
  {
    id: "cannons",
    page: 12,
    group: null,
    title: "Cannons",
    kind: "weapon",
    rows: [
      { name: "Heavy Stubber", gold: "20", rng: "36\"", atk: "5D10", hit: "STR", dmg: "3", traits: "Heavy" },
      { name: "Ripper Gun", gold: "20", rng: "18\"", atk: "3D10", hit: "STR", dmg: "5", traits: "Heavy" },
      { name: "Grenade Launcher", gold: "20", rng: ["24\"", "24\""], atk: "1D10", hit: "STR", dmg: ["3", "6"], traits: ["Blast 3\", Heavy", "Heavy"] },
      { name: "Missile Launcher", gold: "40", rng: ["48\"", "48\""], atk: "1D10", hit: "STR", dmg: ["3", "6"], traits: ["Blast 5\", Heavy", "Heavy"] },
      { name: "Las-Volley", gold: "20", rng: "18\"", atk: "2D10", hit: "STR", dmg: "5", traits: "Precise, Heavy" },
      { name: "Lascannon", gold: "60", rng: "48\"", atk: "1D10", hit: "STR", dmg: "9", traits: "Precise, Heavy" },
      { name: "Heavy Bolter", gold: "30", rng: "36\"", atk: "3D10", hit: "STR", dmg: "5", traits: "Heavy" },
      { name: "Heavy Arc Rifle", gold: "30", rng: "36\"", atk: "2D10", hit: "STR", dmg: "8", traits: "Hazard, Heavy" },
      { name: "Heavy Flamer", gold: "30", rng: "-", atk: "-", hit: "STR", dmg: "6", traits: "Burn, Spew, Heavy" },
      { name: "Multi-Melta", gold: "60", rng: "18\"", atk: "2D10", hit: "STR", dmg: "8", traits: "Pierce, Heavy" },
      { name: "Plasma Cannon", gold: "60", rng: "36\"", atk: "1D10", hit: "STR", dmg: "7", traits: "Blast 5\", Hazard, Heavy" },
      { name: "Harpoon Launcher", gold: "30", rng: "24\"", atk: "1D10", hit: "STR", dmg: "8", traits: "Heavy, Pierce" },
      { name: "Archaeotech Cannon", gold: "50", rng: "36\"", atk: "4D10", hit: "STR", dmg: "8", traits: "Hazard, Heavy" },
      { name: "Psycannon", gold: "50", rng: "36\"", atk: "2D10", hit: "WIL", dmg: "6", traits: "Heavy" },
    ],
  },
  {
    id: "grenades",
    page: 12,
    group: null,
    title: "Grenades",
    kind: "weapon",
    rows: [
      { name: "Frag Grenade", gold: "5", rng: "STR\"", atk: "1D10", hit: "STR", dmg: "3", traits: "Blast 3\"" },
      { name: "Krak Grenade", gold: "10", rng: "STR\"", atk: "1D10", hit: "STR", dmg: "6", traits: "-" },
      { name: "Smoke Grenade", gold: "10", rng: "STR\"", atk: "1D10", hit: "STR", dmg: "-", traits: "Smoke in 5\" Blast" },
      { name: "Plasma Grenade", gold: "40", rng: "STR\"", atk: "1D10", hit: "STR", dmg: "7", traits: "Blast 5\", Hazard" },
      { name: "Melta Bomb", gold: "40", rng: "-", atk: "1D10", hit: "STR", dmg: "8", traits: "Remote, Pierce" },
      { name: "Molotov Cocktail", gold: "0", rng: "STR\"", atk: "1D10", hit: "STR", dmg: "3", traits: "Burn" },
    ],
  },
  {
    id: "one-handed-melee",
    page: 13,
    group: null,
    title: "One-Handed Melee",
    kind: "weapon",
    rows: [
      { name: "Knife", gold: "0", rng: "1\"", atk: "FGT", hit: "-", dmg: "3", traits: "Varied" },
      { name: "Sword", gold: "5", rng: "1\"", atk: "FGT", hit: "-", dmg: "4", traits: "Varied, Parry" },
      { name: "Club", gold: "5", rng: "1\"", atk: "FGT", hit: "STR", dmg: "4", traits: "Shock" },
      { name: "Axe", gold: "5", rng: "1\"", atk: "FGT", hit: "STR", dmg: "5", traits: "-" },
      { name: "Chainsword", gold: "10", rng: "1\"", atk: "FGT", hit: "-", dmg: "4", traits: "Varied, Pierce, Parry" },
      { name: "Chainaxe", gold: "10", rng: "1\"", atk: "FGT", hit: "STR", dmg: "5", traits: "Pierce" },
      { name: "Chainfist", gold: "40", rng: "1\"", atk: "FGT", hit: "STR", dmg: "9", traits: "Pierce" },
      { name: "Power Knife", gold: "30", rng: "1\"", atk: "FGT", hit: "-", dmg: "5", traits: "Varied" },
      { name: "Power Sword", gold: "30", rng: "1\"", atk: "FGT", hit: "-", dmg: "6", traits: "Varied, Parry" },
      { name: "Power Maul", gold: "30", rng: "1\"", atk: "FGT", hit: "STR", dmg: "6", traits: "Shock" },
      { name: "Power Axe", gold: "30", rng: "1\"", atk: "FGT", hit: "STR", dmg: "7", traits: "-" },
      { name: "Power Fist", gold: "50", rng: "1\"", atk: "FGT", hit: "STR", dmg: "9", traits: "Shock" },
      { name: "Plasma Knife", gold: "30", rng: "1\"", atk: "FGT", hit: "-", dmg: "6", traits: "Varied, Hazard" },
      { name: "Plasma Axe", gold: "30", rng: "1\"", atk: "FGT", hit: "STR", dmg: "8", traits: "Hazard" },
      { name: "Arco-Flail", gold: "20", rng: "1\"", atk: "FGT", hit: "STR", dmg: "5", traits: "Shock, Varied" },
      { name: "Force Sword", gold: "40", rng: "1\"", atk: "FGT", hit: "WIL", dmg: "6", traits: "Parry" },
      { name: "Force Axe", gold: "40", rng: "1\"", atk: "FGT", hit: "WIL", dmg: "7", traits: "-" },
    ],
  },
  {
    id: "two-handed-melee",
    page: 13,
    group: null,
    title: "Two-Handed Melee",
    kind: "weapon",
    rows: [
      { name: "Greatsword", gold: "5", rng: "1\"", atk: "FGT", hit: "STR", dmg: "5", traits: "Parry" },
      { name: "Maul", gold: "5", rng: "1\"", atk: "FGT", hit: "STR", dmg: "5", traits: "Shock" },
      { name: "Battleaxe", gold: "5", rng: "1\"", atk: "FGT", hit: "STR", dmg: "6", traits: "-" },
      { name: "Power Glaive", gold: "40", rng: "2\"", atk: "FGT", hit: "AGL", dmg: "8", traits: "-" },
      { name: "Eviscerator", gold: "10", rng: "1\"", atk: "FGT", hit: "STR", dmg: "5", traits: "Parry, Pierce" },
      { name: "Omnissiah Axe", gold: "40", rng: "1\"", atk: "FGT+1", hit: "STR", dmg: "6", traits: "Shock" },
      { name: "Thunder Hammer", gold: "50", rng: "1\"", atk: "FGT", hit: "STR", dmg: "9", traits: "Shock" },
      { name: "Lightning Claws", gold: "50", rng: "1\"", atk: "FGT+1", hit: "-", dmg: "7", traits: "Varied" },
      { name: "Heavy Plasma Axe", gold: "30", rng: "2\"", atk: "FGT", hit: "STR", dmg: "9", traits: "Hazard" },
      { name: "Force Staff", gold: "40", rng: "2\"", atk: "FGT", hit: "WIL", dmg: "7", traits: "-" },
      { name: "Force Halberd", gold: "50", rng: "2\"", atk: "FGT", hit: "WIL", dmg: "8", traits: "Pierce" },
    ],
  },
  {
    id: "wargear",
    page: 13,
    group: null,
    title: "Wargear",
    kind: "desc",
    rows: [
      { name: "Eldar Cloak", gold: "20", description: "Grants Cover to the wearer" },
      { name: "Grapnel Launcher", gold: "20", description: "Move through the air in straight lines. Must end on solid ground" },
      { name: "Holy Water", gold: "20", description: "+1 to HIT for melee weapon" },
      { name: "Holy/Unholy Relic", gold: "20", description: "Automatically pass one PRS test of your choice." },
      { name: "Icon/Flag", gold: "20", description: "When activating this unit, you can choose to activate a second unit at the same time that is within 6\". Any broken models within 6\" also rally." },
      { name: "Jump Pack", gold: "20", description: "MOV becomes 12\", can fly" },
      { name: "Lascutter", gold: "20", description: "Move through walls or other terrain features" },
      { name: "Lucky Charm", gold: "20", description: "Can ignore first Wound per game to the model carrying the charm." },
      { name: "Medipack", gold: "20", description: "Ignore first Wound per game to a model within 3\", but not the bearer" },
      { name: "Round - Executioner", gold: "20", description: "Add Precise to a ranged weapon" },
      { name: "Rounds - Hellfire", gold: "20", description: "+1D10 ATK to a ranged weapon" },
      { name: "Rounds - Kraken", gold: "20", description: "Add Pierce to a ranged weapon" },
      { name: "Sight - Infra", gold: "20", description: "Ignore Cover for a ranged weapon" },
      { name: "Sight - Laser", gold: "20", description: "+1 HIT for a ranged weapon" },
      { name: "Stimms", gold: "20", description: "+2 to all rolls for one turn. -2 to all rolls for the next turn." },
      { name: "Vox Caster", gold: "20", description: "When activating this unit, you can choose to activate a second unit at the same time that is within 12\"" },
    ],
  },
  {
    id: "protection",
    page: 13,
    group: null,
    title: "Protection",
    kind: "desc",
    rows: [
      { name: "Flak Armor", gold: "10", description: "Gives wearer 2 SAV" },
      { name: "Mesh Armor", gold: "20", description: "Gives wearer 3 SAV" },
      { name: "Carapace Armor", gold: "40", description: "Gives wearer 4 SAV" },
      { name: "Power Armor", gold: "60", description: "Gives wearer 5 SAV" },
      { name: "Terminator Armor", gold: "120", description: "Gives wearer 6 SAV" },
      { name: "Refractor Field", gold: "50", description: "Gives wearer 3 Invulnerable SAV" },
      { name: "Conversion Field", gold: "100", description: "Gives wearer 5 Invulnerable SAV" },
      { name: "Combat Shield", gold: "20", description: "Gives wearer SAV +1" },
      { name: "Boarding Shield", gold: "20", description: "Grants Cover to the wearer" },
      { name: "Storm Shield", gold: "20", description: "Gives wearer TGH +1" },
    ],
  },
  {
    id: "bionics",
    page: 14,
    group: "Medical Attention",
    title: "Bionics",
    kind: "desc",
    rows: [
      { name: "Bionic Arm", gold: "100", description: "Removes the Amputated Arm Injury" },
      { name: "Bionic Ear", gold: "100", description: "Removes the Deafened Injury" },
      { name: "Bionic Eye", gold: "100", description: "Removes the Lost an Eye Injury" },
      { name: "Bionic Leg", gold: "100", description: "Removes the Amputated Leg Injury" },
      { name: "Bionic Organs", gold: "100", description: "Removes the Sepsis Injury" },
    ],
  },
  {
    id: "medicae-treatment",
    page: 14,
    group: "Medical Attention",
    title: "Medicae Treatment",
    kind: "desc",
    rows: [
      { name: "Mend Arm", gold: "50", description: "Removes the Broken Arm Injury" },
      { name: "Mend Leg", gold: "50", description: "Removes the Broken Leg Injury" },
      { name: "Metal Hip", gold: "50", description: "Removes the Smashed Hip Injury" },
      { name: "Rejuvenat", gold: "50", description: "Removes the Disfiguring Scars Injury" },
      { name: "Re-Education", gold: "50", description: "Removes the Amnesia Injury" },
    ],
  },
  {
    id: "vehicles",
    page: 14,
    group: null,
    title: "Vehicles",
    kind: "vehicle",
    rows: [
      { name: "Steed", gold: "75", mov: "9\"", str: "4", agl: "5", tgh: "4", fgt: "+1D10", sav: "3", seats: "2", traits: "-" },
      { name: "Warbike", gold: "75", mov: "12\"", str: "4", agl: "5", tgh: "4", fgt: "-", sav: "3", seats: "2", traits: "-" },
      { name: "Warsuit", gold: "100", mov: "8\"", str: "5", agl: "4", tgh: "5", fgt: "+1D10", sav: "5", seats: "1", traits: "-" },
      { name: "Ridgerunner", gold: "125", mov: "12\"", str: "5", agl: "4", tgh: "6", fgt: "-", sav: "4", seats: "6", traits: "-" },
      { name: "Taurox", gold: "125", mov: "10\"", str: "5", agl: "3", tgh: "6", fgt: "-", sav: "4", seats: "11", traits: "-" },
      { name: "Arvus Lighter", gold: "200", mov: "12\"", str: "5", agl: "4", tgh: "6", fgt: "-", sav: "4", seats: "11", traits: "Fly" },
      { name: "Goliath Truck", gold: "200", mov: "10\"", str: "6", agl: "3", tgh: "6", fgt: "-", sav: "5", seats: "8", traits: "-" },
      { name: "Cargo-8", gold: "250", mov: "10\"", str: "7", agl: "3", tgh: "7", fgt: "-", sav: "6", seats: "16", traits: "-" },
      { name: "Rhino", gold: "500", mov: "10\"", str: "7", agl: "3", tgh: "8", fgt: "-", sav: "7", seats: "11", traits: "-" },
      { name: "Gunship", gold: "1000", mov: "16\"", str: "7", agl: "4", tgh: "8", fgt: "-", sav: "7", seats: "16", traits: "Fly" },
    ],
  },
  {
    id: "pets",
    page: 14,
    group: "Other Random Stuff",
    title: "Pets",
    kind: "weapon",
    rows: [
      { name: "Rat", gold: "10", rng: "1\"", atk: "1D10", hit: "3", dmg: "3", traits: "Can access areas that are small" },
      { name: "Cyber-Mastiff", gold: "20", rng: "1\"", atk: "2D10", hit: "4", dmg: "4", traits: "Loyal Companion" },
      { name: "Cherubim", gold: "20", rng: "1\"", atk: "1D10", hit: "3", dmg: "3", traits: "Fly. +10 to rolls on the Wound Table" },
      { name: "Servo-skull", gold: "30", rng: "-", atk: "-", hit: "-", dmg: "-", traits: "Fly. Can be equipped with a purchased gun" },
      { name: "Drakolithe", gold: "30", rng: "1\"", atk: "3D10", hit: "5", dmg: "5", traits: "-" },
      { name: "Psyber-Raven", gold: "30", rng: "1\"", atk: "1D10", hit: "4", dmg: "4", traits: "Fly. Test WIL to see through eyes. Reroll Perils roll" },
      { name: "Gyrinx", gold: "30", rng: "1\"", atk: "2D10", hit: "4", dmg: "4", traits: "+1D10 to Psychic Rolls. Reroll Perils roll" },
      { name: "Jokaero", gold: "50", rng: "24\"", atk: "1D10", hit: "5", dmg: "8", traits: "Weapons gain +2 DMG and one Trait" },
      { name: "Razorwing", gold: "50", rng: "1\"", atk: "3D10", hit: "5", dmg: "5", traits: "Fly" },
      { name: "Wyvach", gold: "50", rng: "1\"", atk: "2D10", hit: "5", dmg: "5", traits: "Fly. +1D10 to Psychic Rolls. Reroll Perils roll" },
    ],
  },
  {
    id: "bottle-of",
    page: 14,
    group: "Other Random Stuff",
    title: "Bottle of…",
    kind: "desc",
    rows: [
      { name: "Corpse Ale", gold: "5", description: "After 10 minutes, Drunk for D10 Hours (-1 AGL, -1 TGH, -1 PRS)" },
      { name: "Amasec", gold: "10", description: "Quickened (+2 AGL). After 10 minutes, Drunk for D10 Hours" },
      { name: "Fungus Hooch", gold: "10", description: "Bolstered (+2 STR). After 10 minutes, Drunk for D10 Hours" },
      { name: "Grog", gold: "10", description: "Emboldened (+2 PRS). After 10 minutes, Drunk for D10 Hours" },
      { name: "Navis Gyn", gold: "10", description: "Focused (+2 INT). After 10 minutes, Drunk for D10 Hours" },
      { name: "Rotgut", gold: "10", description: "Toughened (+2 TGH). After 10 minutes, Drunk for D10 Hours" },
      { name: "Rhum", gold: "10", description: "Boisterous (+2 WIL). After 10 minutes, Drunk for D10 Hours" },
      { name: "Devilberry Liqueur", gold: "20", description: "Enraged (+3 STR). After 10 minutes, Drunk for D10 Hours" },
      { name: "Gleece", gold: "20", description: "Hastened (+3 AGL). After 10 minutes, Drunk for D10 Hours" },
      { name: "Joiliq", gold: "20", description: "Galvanized (+3 TGH). After 10 minutes, Drunk for D10 Hours" },
    ],
  },
  {
    id: "taste-of",
    page: 14,
    group: "Other Random Stuff",
    title: "Taste of…",
    kind: "desc",
    rows: [
      { name: "Black Cap Tea", gold: "5", description: "After 10 minutes, Hallucinate for D10 Minutes" },
      { name: "Khat Leaf", gold: "10", description: "Quickened (+2 AGL). After 10 minutes, Hallucinate for D10 Minutes" },
      { name: "Grox-Horn Stew", gold: "10", description: "Bolstered (+2 STR). After 10 minutes, Hallucinate for D10 Minutes" },
      { name: "Knife Grass", gold: "10", description: "Emboldened (+2 PRS). After 10 minutes, Hallucinate for D10 Minutes" },
      { name: "Steelpalm Paste", gold: "10", description: "Focused (+2 INT). After 10 minutes, Hallucinate for D10 Minutes" },
      { name: "Urchin Needle", gold: "10", description: "Toughened (+2 TGH). After 10 minutes, Hallucinate for D10 Minutes" },
      { name: "Jellyfish Aspic", gold: "10", description: "Boisterous (+2 WIL). After 10 minutes, Hallucinate for D10 Minutes" },
      { name: "Stinkhorn Soup", gold: "20", description: "Enlightened (+3 INT). After 10 minutes, Hallucinate for D10 Minutes" },
      { name: "Priest’s Bloodwort", gold: "20", description: "Shielded (+3 WIL). After 10 minutes, Hallucinate for D10 Minutes" },
      { name: "Laced Lho Stick", gold: "20", description: "Enigmatic (+3 PRS). After 10 minutes, Hallucinate for D10 Minutes" },
    ],
  },
  {
    id: "aeldari-one-handed",
    page: 15,
    group: "Aeldari",
    title: "One-Handed",
    kind: "weapon",
    rows: [
      { name: "Shuriken Pistol", gold: "10", rng: "12\"", atk: "1D10", hit: "PRS", dmg: "5", traits: "Pierce" },
      { name: "Neuro Disruptor", gold: "50", rng: "-", atk: "-", hit: "-", dmg: "9", traits: "Spew" },
      { name: "Splinter Pistol", gold: "15", rng: "12\"", atk: "1D10", hit: "PRS", dmg: "4", traits: "Pierce, Poison" },
      { name: "Phantasm Grenades", gold: "50", rng: "STR\"", atk: "1D10", hit: "STR", dmg: "-", traits: "Blast 5\", Craze" },
      { name: "Agonizer", gold: "30", rng: "1\"", atk: "FGT", hit: "AGL", dmg: "7", traits: "Pierce, Poison" },
      { name: "Witchblade", gold: "40", rng: "1\"", atk: "FGT", hit: "WIL", dmg: "6", traits: "Parry" },
    ],
  },
  {
    id: "aeldari-two-handed",
    page: 15,
    group: "Aeldari",
    title: "Two-Handed",
    kind: "weapon",
    rows: [
      { name: "Shuriken Catapult", gold: "20", rng: "24\"", atk: "2D10", hit: "AGL", dmg: "5", traits: "Pierce" },
      { name: "Shuriken Cannon", gold: "20", rng: "24\"", atk: "2D10", hit: "STR", dmg: "5", traits: "Pierce" },
      { name: "Ranger Long Rifle", gold: "40", rng: "48\"", atk: "1D10", hit: "PRS", dmg: "5", traits: "Precise, Pierce" },
      { name: "Wraithcannon", gold: "50", rng: "18\"", atk: "1D10", hit: "STR", dmg: "8", traits: "Pierce, Heavy" },
      { name: "Singing Spear", gold: "50", rng: "2\"", atk: "FGT", hit: "WIL", dmg: "8", traits: "-" },
    ],
  },
  {
    id: "ork-one-handed",
    page: 15,
    group: "Ork",
    title: "One-Handed",
    kind: "weapon",
    rows: [
      { name: "Choppa", gold: "5", rng: "1\"", atk: "FGT", hit: "STR", dmg: "5", traits: "-" },
      { name: "Grotwhip", gold: "15", rng: "3\"", atk: "FGT", hit: "AGL", dmg: "4", traits: "Precise" },
      { name: "Power Klaw", gold: "50", rng: "1\"", atk: "FGT", hit: "STR", dmg: "9", traits: "Shock" },
    ],
  },
  {
    id: "ork-two-handed",
    page: 15,
    group: "Ork",
    title: "Two-Handed",
    kind: "weapon",
    rows: [
      { name: "Snazzgun", gold: "30", rng: "24\"", atk: "4D10", hit: "STR", dmg: "6", traits: "Heavy" },
      { name: "Tankhammer", gold: "50", rng: "1\"", atk: "FGT", hit: "STR", dmg: "9", traits: "Shock" },
    ],
  },
  {
    id: "other-xenos-one-handed",
    page: 15,
    group: "Other Xenos",
    title: "One-Handed",
    kind: "weapon",
    rows: [
      { name: "Khrave Ether-Blade", gold: "30", rng: "1\"", atk: "FGT", hit: "STR", dmg: "5", traits: "Craze" },
      { name: "Scythian Venom Talon", gold: "40", rng: "1\"", atk: "FGT", hit: "AGL", dmg: "7", traits: "Parry, Craze" },
      { name: "Galthite Lacerator", gold: "50", rng: "1\"", atk: "FGT", hit: "STR", dmg: "8", traits: "Pierce" },
    ],
  },
  {
    id: "other-xenos-two-handed",
    page: 15,
    group: "Other Xenos",
    title: "Two-Handed",
    kind: "weapon",
    rows: [
      { name: "Kroot Hunting Rifle", gold: "30", rng: "36\"", atk: "2D10", hit: "PRS", dmg: "4", traits: "Precise" },
      { name: "Hrud Fusil", gold: "50", rng: "48\"", atk: "1D10", hit: "WIL", dmg: "8", traits: "Precise" },
      { name: "Xenarch Death-Arc", gold: "60", rng: "12\"", atk: "4D10", hit: "AGL", dmg: "8", traits: "-20 to Injury Roll" },
      { name: "Necron Gauss Flayer", gold: "40", rng: "30\"", atk: "1D10", hit: "AGL", dmg: "6", traits: "Pierce" },
      { name: "Extinction Carbine", gold: "40", rng: "36\"", atk: "1D10", hit: "AGL", dmg: "7", traits: "Blast 3\", Craze" },
      { name: "Londaxi Tribalest", gold: "40", rng: "18\"", atk: "3D10", hit: "STR", dmg: "6", traits: "Pierce" },
      { name: "Darkstar Glaive", gold: "50", rng: "2\"", atk: "FGT", hit: "STR", dmg: "8", traits: "-20 to Injury Roll" },
      { name: "Necron Warscythe", gold: "75", rng: "2\"", atk: "FGT", hit: "STR", dmg: "8", traits: "Pierce, Varied" },
    ],
  },
  {
    id: "chaos-one-handed",
    page: 15,
    group: "Chaos",
    title: "One-Handed",
    kind: "weapon",
    rows: [
      { name: "Screamer Pistol", gold: "60", rng: "12\"", atk: "1D10", hit: "PRS", dmg: "7", traits: "Psyk" },
      { name: "Daemon Weapon", gold: "100+", rng: "1\"", atk: "FGT", hit: "STR", dmg: "9", traits: "1-3 Daemon Traits" },
    ],
  },
  {
    id: "chaos-two-handed",
    page: 15,
    group: "Chaos",
    title: "Two-Handed",
    kind: "weapon",
    rows: [
      { name: "Sonic Blaster", gold: "60", rng: "24\"", atk: "2D10", hit: "AGL", dmg: "7", traits: "Psyk" },
      { name: "Plague Belcher", gold: "60", rng: "-", atk: "-", hit: "-", dmg: "7", traits: "Spew, Poison" },
      { name: "Daemon Pistol", gold: "100+", rng: "12\"", atk: "2D10", hit: "PRS", dmg: "9", traits: "1-3 Daemon Traits" },
      { name: "Daemon Gun", gold: "100+", rng: "24\"", atk: "2D10", hit: "AGL", dmg: "9", traits: "1-3 Daemon Traits" },
    ],
  },
];

/** Daemon Traits (D10), page 15 - rolled for Daemon weapons (1-3 traits each). */
export const DAEMON_TRAITS: { roll: number; name: string; desc: string }[] = [
  { roll: 0, name: "Bane", desc: "+2 to HIT and DMG 9 when fighting other daemons." },
  { roll: 1, name: "Bound", desc: "Only can be used by the character who acquired it." },
  { roll: 2, name: "Corrupt", desc: "When rolling for Injury also roll on the Corruption Table." },
  { roll: 3, name: "Deflect", desc: "Can Parry melee and ranged weapons." },
  { roll: 4, name: "Fatigue", desc: "When you DMG a creature, they roll TGH with a -4." },
  { roll: 5, name: "Flight", desc: "You can fly while holding this weapon." },
  { roll: 6, name: "Gnawing", desc: "If you HIT your target, roll 2 extra DMG dice." },
  { roll: 7, name: "Lashing", desc: "Range becomes 4\" as the weapon reaches out to its target." },
  { roll: 8, name: "Screech", desc: "Enemy must test WIL to SAV instead of their normal SAV." },
  { roll: 9, name: "Vampyre", desc: "Any permanent injuries you cause increase the appropriate Stat." },
];
