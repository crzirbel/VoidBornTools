// Rolls a whole colonist from the character creation tables (rulebook pages
// 5-9) and builds a sheet the extension can import. Pure apart from the dice,
// which can be passed in (tests use fixed rolls). No Owlbear SDK here: the
// /create page uses this outside Owlbear.

import type { CharacterSheet, StatKey } from "./types";
import { emptySheet } from "./types";
import { ABILITY_CATALOG, abilityFromCatalog } from "./data/abilities";
import type { AbilityCatalogEntry } from "./data/abilities";
import {
  BACKGROUND,
  BACKGROUND_BONUS,
  BOND_KINDS,
  BOND_TYPES,
  DEFINING_TRAIT,
  FEMININE_NAME,
  HANDLE,
  MASCULINE_NAME,
  OLD_INJURY,
  OLD_INJURY_STAT,
  ROLES,
  SURNAME,
  TRINKET,
  gridCell,
  gridColumn,
  speciesFor,
} from "./data/creation";
import { rollD10, rollD100 } from "./dice";

export type NameStyle = "any" | "masculine" | "feminine";

export interface Dice {
  d10(): number; // 0-9
  d100(): number; // 0-99
}

const realDice: Dice = { d10: rollD10, d100: rollD100 };

/** One line of the roll record shown on the page. */
export interface ColonistStep {
  label: string;
  die: "D10" | "D100";
  roll: number;
  result: string;
}

export interface RolledColonist {
  sheet: CharacterSheet;
  steps: ColonistStep[];
}

const STAT_LABEL: Record<StatKey | "fgt", string> = {
  mov: "MOV",
  str: "STR",
  agl: "AGL",
  tgh: "TGH",
  int: "INT",
  wil: "WIL",
  prs: "PRS",
  fgt: "FGT",
};

function pad(roll: number, die: "D10" | "D100"): string {
  return die === "D100" ? String(roll).padStart(2, "0") : String(roll);
}

export function stepText(step: ColonistStep): string {
  return `${step.label}: ${pad(step.roll, step.die)} → ${step.result}`;
}

function abilityFor(role: string, roll: number): AbilityCatalogEntry {
  return ABILITY_CATALOG.find((a) => a.role === role && a.roll === roll)!;
}

export function rollColonist(nameStyle: NameStyle = "any", dice: Dice = realDice): RolledColonist {
  const steps: ColonistStep[] = [];
  const step = (label: string, die: "D10" | "D100", roll: number, result: string) =>
    steps.push({ label, die, roll, result });
  const sheet = emptySheet();

  // Species: base stats.
  const speciesRoll = dice.d10();
  const species = speciesFor(speciesRoll);
  Object.assign(sheet, species.stats);
  sheet.species = species.name;
  step("Species", "D10", speciesRoll, species.name);

  // Starting gold is the sheet default (50, rulebook p. 12).

  // Defining Trait.
  const traitRoll = dice.d100();
  sheet.trait = gridCell(DEFINING_TRAIT, traitRoll);
  step("Defining Trait", "D100", traitRoll, sheet.trait);

  // Background: +1 to a stat, +50 Gold, or +Ability.
  const bgRoll = dice.d100();
  const background = gridCell(BACKGROUND, bgRoll);
  const bonus = BACKGROUND_BONUS[gridColumn(BACKGROUND.columns, bgRoll)];
  let bgAbilityRole: string | null = null;
  let bgText = background;
  if (bonus.kind === "stat") {
    sheet[bonus.stat] += 1;
    bgText += ` (+1 ${STAT_LABEL[bonus.stat]})`;
  } else if (bonus.kind === "gold") {
    sheet.gold += bonus.amount;
    bgText += ` (+${bonus.amount} Gold)`;
  } else {
    // The +Ability column's backgrounds are the ten Role names: roll on that Role's table.
    bgAbilityRole = background;
    bgText += " (+Ability)";
  }
  step("Background", "D100", bgRoll, bgText);

  // Old Injury: -1 to a stat.
  const injuryRoll = dice.d100();
  const injury = gridCell(OLD_INJURY, injuryRoll);
  const injuryStat = OLD_INJURY_STAT[gridColumn(OLD_INJURY.columns, injuryRoll)];
  sheet[injuryStat] -= 1;
  sheet.injuries = `Old Injury: ${injury} (-1 ${STAT_LABEL[injuryStat]})`;
  step("Old Injury", "D100", injuryRoll, `${injury} (-1 ${STAT_LABEL[injuryStat]})`);

  // Role: +1 to a stat (Warrior: STR or AGL, picked at random) and an Ability.
  const roleRoll = dice.d10();
  const role = ROLES[roleRoll];
  const roleStat = role.statOptions.length > 1 ? role.statOptions[dice.d10() % role.statOptions.length] : role.statOptions[0];
  sheet[roleStat] += 1;
  step("Role", "D10", roleRoll, `${role.name} (+1 ${STAT_LABEL[roleStat]})`);
  const abilityRoll = dice.d10();
  const ability = abilityFor(role.name, abilityRoll);
  sheet.abilities.push(abilityFromCatalog(ability));
  step(`${role.name} Ability`, "D10", abilityRoll, ability.name);
  sheet.past = `${background} / ${role.name}`;

  if (bgAbilityRole) {
    // Reroll a duplicate of the Role ability (at most 20 tries).
    let roll = dice.d10();
    let extra = abilityFor(bgAbilityRole, roll);
    for (let i = 0; i < 20 && extra.name === ability.name; i++) {
      roll = dice.d10();
      extra = abilityFor(bgAbilityRole, roll);
    }
    sheet.abilities.push(abilityFromCatalog(extra));
    step(`${bgAbilityRole} Ability (Background)`, "D10", roll, extra.name);
  }

  // Name: first name, surname and one handle.
  const style = nameStyle === "any" ? (dice.d10() < 5 ? "masculine" : "feminine") : nameStyle;
  const firstGrid = style === "masculine" ? MASCULINE_NAME : FEMININE_NAME;
  const firstRoll = dice.d100();
  const surnameRoll = dice.d100();
  const handleRoll = dice.d100();
  const first = gridCell(firstGrid, firstRoll);
  const surname = gridCell(SURNAME, surnameRoll);
  sheet.name = `${first} ${surname}`;
  sheet.handle = gridCell(HANDLE, handleRoll);
  step(firstGrid.title, "D100", firstRoll, first);
  step("Surname", "D100", surnameRoll, surname);
  step("Handle", "D100", handleRoll, sheet.handle);

  // Bonds: Within, Without and Beyond. Who they are is for the player to decide.
  const bondLines: string[] = [];
  for (const kind of BOND_KINDS) {
    const roll = dice.d10();
    bondLines.push(`${kind.title}: ${BOND_TYPES[roll]}`);
    step(`Bond ${kind.title}`, "D10", roll, BOND_TYPES[roll]);
  }
  sheet.bonds = bondLines.join("\n");

  // Trinket.
  const trinketRoll = dice.d100();
  sheet.trinket = gridCell(TRINKET, trinketRoll);
  step("Trinket", "D100", trinketRoll, sheet.trinket);

  sheet.updatedAt = Date.now();
  return { sheet, steps };
}
