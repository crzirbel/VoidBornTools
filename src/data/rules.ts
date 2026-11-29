// Rules text from Departmento Colonia v.0-2, pages 10 and 16-19, transcribed
// verbatim for the /rules page. The roll tables on pages 17-19 are not
// repeated here: they live in tables.ts (fullName/full) and are referenced by
// id, so the page and the in-app roller can never disagree on ranges.
//
// One deliberate exception to "verbatim": the PDF's "+++Luck Coins+++" box
// (page 16) is an old rule. It is replaced by the Luck & Chaos token pool
// rules, the same text as the Rules box on the extension's Tables tab.
//
// Inline markup: **text** is bold (the PDF's bold words). Everything else is
// plain text; "\n" is a line break inside a cell.

import { CORRUPTION, CRITICAL_FAIL, CRITICAL_HIT, HALLUCINATIONS, INJURY, PERILS_OF_THE_WARP, VEHICLE_DAMAGE } from "./tables";
import type { RollTable } from "./tables";
import { OUTBREAK_COLUMNS, OUTBREAK_INTRO, OUTBREAK_ROWS, SEASONS, WEATHER, WEATHER_INTRO } from "./town";

export type RuleBlock =
  /** Two-column term/definition rows (attributes, actions, traits, combat steps). */
  | { type: "defs"; rows: { term: string; text: string }[] }
  | { type: "para"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  /** Side-by-side modifier lists (Shoot/Fight Modifiers). */
  | { type: "modifiers"; columns: { title: string; rows: [string, string][] }[] }
  /** A short grid of values, e.g. the Getting Better advances. */
  | { type: "grid"; columns: number; items: string[] }
  | { type: "table"; table: RollTable; die: string; footnotes?: string[] }
  | { type: "statblock"; stats: [string, string][]; weapons: string[][]; abilities: [string, string][] }
  /**
   * A grid table with a header row and a label column (page 10). `roll`
   * says which die its Roll button uses and how a roll maps to a cell:
   * "d100-cell" = tens digit picks the row, ones digit the column;
   * "d10-row" = the roll picks the row.
   */
  | { type: "matrix"; corner: string; columns: string[]; rows: { label: string; cells: string[] }[]; footer?: string[]; roll: "d100-cell" | "d10-row" };

export interface RuleSection {
  id: string;
  title: string;
  page: number;
  blocks: RuleBlock[];
  /** Set on the Luck & Chaos section, the one place the page departs from the PDF. */
  note?: string;
}

export const RULE_SECTIONS: RuleSection[] = [
  {
    id: "recent-outbreak",
    title: "Recent Outbreak",
    page: 10,
    blocks: [
      { type: "para", text: OUTBREAK_INTRO.replace(/^Recent Outbreak: /, "") },
      {
        type: "matrix",
        corner: "",
        columns: OUTBREAK_COLUMNS.map((c) => c.label),
        rows: OUTBREAK_ROWS.map((r) => ({ label: r.label, cells: r.names })),
        footer: ["STAT", ...OUTBREAK_COLUMNS.map((c) => c.statLabel)],
        roll: "d100-cell",
      },
    ],
  },
  {
    id: "weather",
    title: "Weather",
    page: 10,
    blocks: [
      { type: "para", text: WEATHER_INTRO.replace(/^Weather: /, "") },
      {
        type: "matrix",
        corner: "",
        columns: SEASONS,
        rows: WEATHER.map((cells, i) => ({ label: String(i), cells })),
        roll: "d10-row",
      },
    ],
  },
  {
    id: "character-attributes",
    title: "Character Attributes",
    page: 16,
    blocks: [
      {
        type: "defs",
        rows: [
          { term: "STR", text: "Fight, Shoot Cannons, Lift, Grapple, Push" },
          { term: "AGL", text: "Shoot Rifles, Avoid Blasts, Hide, Balance, Swim, Jump" },
          { term: "TGH", text: "Avoid Wounds, Resist Poison, Survive Falling" },
          { term: "INT", text: "Use Objects, Hack, Interact with Technology" },
          { term: "WIL", text: "Use Powers, Force weapons, Oppose the Warp" },
          { term: "PRS", text: "Shoot Pistols & Snipers, Perceive, Charm" },
          { term: "MOV", text: "Move across the board in inches" },
          { term: "FGT", text: "When attacking in melee, how many dice you roll." },
        ],
      },
    ],
  },
  {
    id: "turns",
    title: "Turns",
    page: 16,
    blocks: [
      {
        type: "list",
        ordered: true,
        items: [
          "Roll 1D10 each, highest side goes first",
          "Players take turns activating models.",
          "Each model can perform Two Actions.",
        ],
      },
    ],
  },
  {
    id: "single-actions",
    title: "Single Actions",
    page: 16,
    blocks: [
      {
        type: "defs",
        rows: [
          {
            term: "Move",
            text: 'Move up to your movement characteristic. Climb or Jump 3" without a test. Test Agility for longer. If fail, you fall, Hit with STR = distance fell.',
          },
          { term: "Aim", text: "Next Shoot action has +1 to hit" },
          { term: "Hide", text: "AGL to avoid being targeted while in cover" },
          { term: "Test", text: "Use Attributes to do Actions\n+1D10 for Advantage\n+1D10 for Help from Allies" },
          { term: "Recover", text: "Get up from **Down**" },
        ],
      },
    ],
  },
  {
    id: "once-per-turn-actions",
    title: "Once per Turn Actions",
    page: 16,
    blocks: [
      {
        type: "defs",
        rows: [
          { term: "Strike", text: "Attack in melee." },
          { term: "Shoot", text: "Attack with your guns at range" },
          { term: "Ability", text: "Use an ability from your sheet" },
        ],
      },
    ],
  },
  {
    id: "double-actions",
    title: "Double Actions",
    page: 16,
    blocks: [{ type: "defs", rows: [{ term: "Charge", text: 'Move M + D10/2" towards target. If in RNG, then Fight.' }] }],
  },
  {
    id: "luck-and-chaos",
    title: "Luck & Chaos",
    page: 16,
    note: "Replaces the Luck Coins rule printed on page 16.",
    blocks: [
      { type: "para", text: "Start each campaign with 8 shared Luck Tokens between the entire party." },
      { type: "para", text: "Use Luck tokens to do the following:" },
      {
        type: "list",
        ordered: false,
        items: ["Add a die to an ATK", "Cancel a Critical Fail", "Add a die to a Test", "Reroll your Wound roll"],
      },
      {
        type: "para",
        text: "Once you use a Luck Token, they become Chaos Tokens. These are under the control of the Arbitrator.",
      },
      { type: "para", text: "The Arbitrator uses Chaos Tokens to:" },
      {
        type: "list",
        ordered: false,
        items: [
          "Turn a failed ATK into a Critical Fail",
          "Force a reroll on the Injury Table",
          "Force a reroll on Perils of the Warp",
        ],
      },
      { type: "para", text: "Chaos Tokens become Luck Tokens when used and the cycle continues." },
      {
        type: "para",
        text: "If a character is killed they may Burn a Token. They survive but must roll on the Injury Table (reroll if 00-19) and the Corruption Table. The token pool is permanently reduced by 1.",
      },
    ],
  },
  {
    id: "getting-better",
    title: "Getting Better",
    page: 16,
    blocks: [
      { type: "para", text: "When your DM tells you take an **Advance**" },
      {
        type: "grid",
        columns: 3,
        items: ["+1 STR", "+1 INT", "+1 Ability", "+1 AGL", "+1 WIL", "+1 MOV", "+1 TGH", "+1 PRS", "+1 FGT"],
      },
    ],
  },
  {
    id: "combat",
    title: "Combat",
    page: 16,
    blocks: [
      {
        type: "defs",
        rows: [
          { term: "1. Attack", text: "Gather D10s based on **ATK**" },
          { term: "2. Hit", text: "Attacker rolls equal/under **HIT**\n0 = Critical Fail, 1= Critical Hit\nDiscard failures" },
        ],
      },
      {
        type: "modifiers",
        columns: [
          {
            title: "Shoot Modifiers",
            rows: [
              ["Cover or Smoke", "-1"],
              ["Target Down", "-1"],
              ["Aim", "+1"],
              ["Laser Sight", "+1"],
              ["Large Target", "+1"],
            ],
          },
          {
            title: "Fight Modifiers",
            rows: [
              ["Cover or Smoke", "-1"],
              ["2+ Enemies", "-1"],
              ["Target Down", "+1"],
              ["Charge", "+1"],
              ["Large Target", "+1"],
            ],
          },
        ],
      },
      {
        type: "defs",
        rows: [
          { term: "3. Save", text: "Defender rolls equal/under **SAV**\nDiscard successes\nIf failures, Defender **Down**" },
          { term: "4. Damage", text: "Attacker rolls equal/under **DMG**\nDiscard failures\nIf successes, roll to **WND**" },
          { term: "5. Wound", text: "Defender rolls equal/under **TGH**\nIf failures, roll on **Injury Table**" },
        ],
      },
      { type: "para", text: "+++ If enemy moves out of Melee RNG+++\nyou can make a free Attack" },
    ],
  },
  {
    id: "weapon-traits",
    title: "Weapon Traits",
    page: 16,
    blocks: [
      {
        type: "defs",
        rows: [
          { term: "Blast", text: 'Blast Template (3" or 5")\nScatter D10/2" if miss\nUse AGL to SAV if higher' },
          { term: "Burn", text: "If Down, must roll SAV at activation to avoid DMG" },
          { term: "Craze", text: "If Down, test PRS or Hallucinate" },
          { term: "Grav", text: "DMG = SAV of your target" },
          { term: "Hazard", text: "Critical Fail on a 0 or 9" },
          { term: "Heavy", text: "Double Action to Shoot\nIgnore if on a vehicle" },
          { term: "Parry", text: "Roll a D10. If lower than all HIT dice in Melee, discard attack" },
          { term: "Pierce", text: "-1 to SAV" },
          { term: "Pistol", text: "Can shoot while in Melee" },
          { term: "Poison", text: "If Down, must roll TGH at activation to avoid WND" },
          { term: "Precise", text: "Can target a model in Melee" },
          { term: "Psyk", text: "Target rolls WIL to SAV" },
          { term: "Shock", text: "Down if HIT succeeds" },
          { term: "Spew", text: "Template, Auto-Hit\nUse AGL to SAV if higher" },
          { term: "Varied", text: "Can use STR or AGL to HIT" },
          { term: "Web", text: "If HIT succeeds, target can’t MOV for 2 rounds" },
        ],
      },
    ],
  },
  {
    id: "critical-hit",
    title: "Critical Hit",
    page: 17,
    blocks: [{ type: "table", table: CRITICAL_HIT, die: "D10 on 1" }],
  },
  {
    id: "critical-fail",
    title: "Critical Fail",
    page: 17,
    blocks: [{ type: "table", table: CRITICAL_FAIL, die: "D10 on 0" }],
  },
  {
    id: "injury-table",
    title: "Injury Table",
    page: 17,
    blocks: [
      {
        type: "table",
        table: INJURY,
        die: "roll D100",
        footnotes: ["30-41 *Can be fixed with Bionics", "44-60 *Can be healed by a Medicae"],
      },
    ],
  },
  {
    id: "vehicle-damage-table",
    title: "Vehicle Damage Table",
    page: 17,
    blocks: [{ type: "table", table: VEHICLE_DAMAGE, die: "roll D10" }],
  },
  {
    id: "intelligence",
    title: "Intelligence",
    page: 18,
    blocks: [
      {
        type: "para",
        text: '**Mindless:** Fighters that are mindless must be within 6" of a friendly fighter to act normally. Otherwise -2 HIT, Move randomly',
      },
      { type: "para", text: "**Hatred:** Re-roll misses during first round of Fight with a Hated foe." },
    ],
  },
  {
    id: "presence",
    title: "Presence",
    page: 18,
    blocks: [
      { type: "para", text: "**Morale:** Test PRS if 50% of your group is wounded. If failed, flee the battlefield." },
      { type: "para", text: "**Fear:** Test PRS when…" },
      {
        type: "list",
        ordered: false,
        items: [
          "Charging a fighter that causes Fear\nIf fail, don’t move, turn ends",
          "Charged by a fighter that causes Fear\nIf fail, must roll 1’s to SAV",
        ],
      },
      { type: "para", text: "**Frenzy:** Test PRS at start of activation" },
      {
        type: "list",
        ordered: false,
        items: ["If fail, +1 HIT, +1 DMG, and +1 TGH", "Must attempt to charge nearest fighter"],
      },
      { type: "para", text: "**Hallucinations:** Test PRS each turn to shake the hallucination." },
    ],
  },
  {
    id: "hallucinations",
    title: "Hallucinations",
    page: 18,
    blocks: [{ type: "table", table: HALLUCINATIONS, die: "Roll 1D10" }],
  },
  {
    id: "willpower",
    title: "Willpower",
    page: 18,
    blocks: [
      {
        type: "defs",
        rows: [
          {
            term: "Powers",
            text: "Test WIL to use Psychic Power\n+1D10 for extra Action spent\n+1D10 for second Psyker\nAny 0s Trigger Perils Roll",
          },
          { term: "Oppose", text: "Test WIL to resist Psychic Power\nIf success, no effect" },
        ],
      },
    ],
  },
  {
    id: "perils-of-the-warp",
    title: "Perils of the Warp",
    page: 18,
    blocks: [{ type: "table", table: PERILS_OF_THE_WARP, die: "Roll D10" }],
  },
  {
    id: "lesser-daemon",
    title: "Lesser Daemon",
    page: 18,
    blocks: [
      {
        type: "statblock",
        stats: [
          ["MOV", '6"'],
          ["STR", "4"],
          ["AGL", "4"],
          ["TGH", "4"],
          ["INT", "2"],
          ["WIL", "4"],
          ["PRS", "2"],
          ["SAV", "3"],
        ],
        weapons: [
          ["Claws", '1"', "2D10", "5", "5", "Pierce"],
          ["Warp Fire", '12"', "2D10", "5", "5", "Burn"],
        ],
        abilities: [
          ["Banish", "An enemy may use an Action to test WIL. If passed, you are banished back to the warp."],
          ["Corrupting", "If you cause a target to go Down in melee, they must roll on the Corruption table."],
        ],
      },
    ],
  },
  {
    id: "daemonhost",
    title: "Daemonhost",
    page: 18,
    blocks: [
      {
        type: "statblock",
        stats: [
          ["MOV", '+2"'],
          ["STR", "+2"],
          ["AGL", "+2"],
          ["TGH", "+2"],
          ["INT", "-"],
          ["WIL", "+2"],
          ["PRS", "-"],
          ["SAV", "-"],
        ],
        weapons: [
          ["Claws", '1"', "2D10", "STR", "5", "Pierce"],
          ["Warp Fire", '12"', "2D10", "AGL", "5", "Burn"],
          ["Warp Blast", '24"', "1D10", "AGL", "3", 'Blast 3", Burn'],
        ],
        abilities: [
          ["Binding", 'Ally within 6" must test WIL to bind you each turn. Otherwise, you act as if **Frenzied.**'],
          ["Visions", "Test WIL. If passed, target must roll on the Hallucinations table"],
          ["Telekine Shift", 'Test WIL. If passed, move person or object up to 12"'],
        ],
      },
    ],
  },
  {
    id: "corruption",
    title: "Corruption",
    page: 19,
    blocks: [
      {
        type: "table",
        table: CORRUPTION,
        die: "Roll D100",
        footnotes: ["The rulebook has no Corruption result for a roll of 10; a 10 counts as Psychic Awakening (here and in the extension's roller)."],
      },
    ],
  },
];

/** Roll-table sections in page order (for the page's "Tables" menu group). */
export const TABLE_SECTION_IDS = RULE_SECTIONS.filter((s) => s.blocks.some((b) => b.type === "table")).map((s) => s.id);
