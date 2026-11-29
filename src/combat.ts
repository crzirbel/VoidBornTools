import type { CharacterSheet, StatKey, TestAttribute, Weapon, WeaponKind } from "./types";
import { rollD10 } from "./dice";

export interface ComputedBonuses {
  meleeAtkBonus: number;
  meleeHitBonus: number;
  rangedAtkBonus: number;
  rangedHitBonus: number;
  dmgBonus: number;
  savBonus: number;
  tghBonus: number;
  critThreshold: number;
  rerollRangedCritFail: boolean;
  /** Temporary per-stat changes for this session (e.g. -1 INT from a disease). */
  conditionMods: Partial<Record<StatKey, number>>;
}

// Temporary stat changes that apply to the sheet this window is showing -
// currently a session disease (-1 to one stat). They are never saved into
// the sheet: main.ts sets them from the shared session record, and every
// effective-value calculation below picks them up. The Arbitrator's NPC
// slots and the Roster's view of other players never get any (main.ts only
// sets them for a player's own sheet).
let conditionMods: Partial<Record<StatKey, number>> = {};

export function setConditionModifiers(mods: Partial<Record<StatKey, number>>): void {
  conditionMods = { ...mods };
}

/**
 * Sums the automatic effects of every ability (always active once added -
 * no equip toggle for those) plus every *equipped* wargear item's effects.
 *
 * SAV from wargear stacks per the game's rule: armor and fields don't stack
 * with each other (only the single highest "armorOrField" SAV source
 * applies), but shields always stack on top of that.
 */
export function computeBonuses(sheet: CharacterSheet): ComputedBonuses {
  const totals: ComputedBonuses = {
    meleeAtkBonus: 0,
    meleeHitBonus: 0,
    rangedAtkBonus: 0,
    rangedHitBonus: 0,
    dmgBonus: 0,
    savBonus: 0,
    tghBonus: 0,
    critThreshold: 1,
    rerollRangedCritFail: false,
    conditionMods: { ...conditionMods },
  };

  for (const ability of sheet.abilities) {
    const e = ability.effects;
    if (!e) continue;
    totals.meleeAtkBonus += e.meleeAtkBonus || 0;
    totals.meleeHitBonus += e.meleeHitBonus || 0;
    totals.rangedAtkBonus += e.rangedAtkBonus || 0;
    totals.rangedHitBonus += e.rangedHitBonus || 0;
    totals.dmgBonus += e.dmgBonus || 0;
    totals.savBonus += e.savBonus || 0;
    totals.critThreshold = Math.max(totals.critThreshold, e.critThreshold || 1);
    totals.rerollRangedCritFail = totals.rerollRangedCritFail || !!e.rerollRangedCritFail;
  }

  let bestArmorOrFieldSav = 0;
  let shieldSavTotal = 0;
  for (const item of sheet.wargear ?? []) {
    if (!item.equipped || !item.effects) continue;
    const e = item.effects;
    // Sheet-wide bonuses (not tied to a specific weapon).
    totals.meleeHitBonus += e.meleeHitBonus || 0;
    totals.tghBonus += e.tghBonus || 0;
    if (e.savCategory === "shield") {
      shieldSavTotal += e.savBonus || 0;
    } else {
      bestArmorOrFieldSav = Math.max(bestArmorOrFieldSav, e.savBonus || 0);
    }
    // rangedHitBonus/rangedAtkBonus are weapon-linked (Laser Sight, Hellfire
    // Rounds) and applied per-weapon in weaponHitTarget/weaponAtkDiceCount
    // below - not folded into the sheet-wide totals here.
  }
  totals.savBonus += bestArmorOrFieldSav + shieldSavTotal;

  return totals;
}

/**
 * Sums the ranged HIT/ATK bonuses from equipped wargear that's specifically
 * linked to this weapon (Laser Sight, Hellfire Rounds, etc. - each is worded
 * "for A weapon", so it only applies to whichever one it's attached to).
 */
export function wargearBonusForWeapon(
  sheet: CharacterSheet,
  weapon: Weapon
): { hitBonus: number; atkBonus: number } {
  let hitBonus = 0;
  let atkBonus = 0;
  if (weapon.kind === "ranged") {
    for (const item of sheet.wargear ?? []) {
      if (!item.equipped || !item.effects) continue;
      if (item.effects.linkedWeaponId !== weapon.id) continue;
      hitBonus += item.effects.rangedHitBonus || 0;
      atkBonus += item.effects.rangedAtkBonus || 0;
    }
  }
  return { hitBonus, atkBonus };
}

/**
 * How many D10s a weapon's ATK pool gathers.
 * Melee: FGT + ability melee-ATK bonuses + this weapon's own ATK selector
 * (0 = "FGT", 1 = "FGT+1") + this weapon's Effects bonus.
 * Ranged: this weapon's own dice count (1-4) + ability ranged-ATK bonuses +
 * this weapon's Effects bonus. FGT never applies to ranged weapons.
 */
export function weaponAtkDiceCount(
  sheet: CharacterSheet,
  weapon: Weapon,
  bonuses: ComputedBonuses = computeBonuses(sheet)
): number {
  const wargearAtkBonus = wargearBonusForWeapon(sheet, weapon).atkBonus;
  const count =
    weapon.kind === "melee"
      ? sheet.fgt + bonuses.meleeAtkBonus + weapon.baseDice + weapon.atkBonus
      : weapon.baseDice + bonuses.rangedAtkBonus + weapon.atkBonus + wargearAtkBonus;
  return Math.max(1, count);
}

/** The effective attribute value a weapon's HIT roll is tested against (before any situational modifier). */
export function weaponHitTarget(
  sheet: CharacterSheet,
  weapon: Weapon,
  bonuses: ComputedBonuses = computeBonuses(sheet)
): number {
  if (!weapon.hit) return 0;
  const base = attributeValue(sheet, weapon.hit, bonuses);
  // bonuses.meleeHitBonus already includes sheet-wide equipped-wargear melee
  // bonuses (e.g. Holy Water) since those apply to every melee weapon;
  // ranged HIT bonuses from wargear are weapon-linked, so they're added
  // separately here rather than living in the sheet-wide total.
  const abilityBonus = weapon.kind === "melee" ? bonuses.meleeHitBonus : bonuses.rangedHitBonus;
  const wargearHitBonus = weapon.kind === "ranged" ? wargearBonusForWeapon(sheet, weapon).hitBonus : 0;
  return base + abilityBonus + wargearHitBonus + weapon.hitBonus;
}

/**
 * SAV has no base/species value - it's purely the computed total from
 * equipped armor/field/shield (plus the rare ability like Wary), unless the
 * Arbitrator has set a manual override for this sheet, in which case that
 * override REPLACES the computed total rather than adding to it.
 */
export function effectiveSav(
  sheet: CharacterSheet,
  bonuses: ComputedBonuses = computeBonuses(sheet)
): number {
  return sheet.savOverride ? sheet.sav : bonuses.savBonus;
}

/** Effective TGH = base stat + ability/wargear bonuses (e.g. equipped Storm Shield). */
export function effectiveTgh(
  sheet: CharacterSheet,
  bonuses: ComputedBonuses = computeBonuses(sheet)
): number {
  return sheet.tgh + bonuses.tghBonus + (bonuses.conditionMods.tgh ?? 0);
}

/**
 * A stat's effective value: base plus any bonuses. TGH includes equipped
 * gear and abilities; every stat includes this session's condition
 * modifiers (e.g. -1 from a disease).
 */
export function effectiveStat(
  sheet: CharacterSheet,
  stat: StatKey,
  bonuses: ComputedBonuses = computeBonuses(sheet)
): number {
  if (stat === "tgh") return effectiveTgh(sheet, bonuses);
  return (Number(sheet[stat]) || 0) + (bonuses.conditionMods[stat] ?? 0);
}

/** The value an attribute is rolled or calculated against (its effective value; see effectiveStat). */
export function attributeValue(
  sheet: CharacterSheet,
  attribute: TestAttribute,
  bonuses: ComputedBonuses = computeBonuses(sheet)
): number {
  return effectiveStat(sheet, attribute.toLowerCase() as StatKey, bonuses);
}

/**
 * Parses a weapon's DMG field, which accepts either a flat number ("5") or
 * an attribute-based formula ("STR+2", "AGL-1", or just "STR"). Pulls the
 * first number and first attribute code found anywhere in the string, so
 * either order works.
 */
export function parseDamageFormula(text: string): { base: number; attribute: TestAttribute | null } {
  // Spaces are dropped first so "STR - 1" reads the same as "STR-1"
  // (otherwise the minus sign is separated from its number and lost).
  const cleaned = (text || "").toUpperCase().replace(/\s+/g, "");
  const attrMatch = cleaned.match(/\b(STR|AGL|TGH|INT|WIL|PRS)\b/);
  const numMatch = cleaned.match(/-?\d+/);
  return {
    base: numMatch ? parseInt(numMatch[0], 10) : 0,
    attribute: attrMatch ? (attrMatch[1] as TestAttribute) : null,
  };
}

/** The effective target number a weapon's DMG roll is tested against. */
export function weaponDamageTarget(
  sheet: CharacterSheet,
  weapon: Weapon,
  bonuses: ComputedBonuses = computeBonuses(sheet)
): number {
  const { base, attribute } = parseDamageFormula(weapon.dmg);
  const attrValue = attribute ? attributeValue(sheet, attribute, bonuses) : 0;
  return base + attrValue + bonuses.dmgBonus + weapon.dmgBonus;
}

// ---- Situational (one-roll-only, never saved) HIT modifiers ----

export interface SituationalModifier {
  label: string;
  delta: number;
}

export const SHOOT_MODIFIERS: SituationalModifier[] = [
  { label: "Cover or Smoke", delta: -1 },
  { label: "Target Down", delta: -1 },
  { label: "Aim", delta: 1 },
  { label: "Laser Sight", delta: 1 },
  { label: "Large Target", delta: 1 },
];

export const FIGHT_MODIFIERS: SituationalModifier[] = [
  { label: "Cover or Smoke", delta: -1 },
  { label: "2+ Enemies", delta: -1 },
  { label: "Target Down", delta: 1 },
  { label: "Charge", delta: 1 },
  { label: "Large Target", delta: 1 },
];

export function modifiersForKind(kind: WeaponKind): SituationalModifier[] {
  return kind === "melee" ? FIGHT_MODIFIERS : SHOOT_MODIFIERS;
}

/**
 * The situational modifiers to offer for one weapon. The Laser Sight box is
 * left out when an equipped Laser Sight (or any linked ranged HIT bonus) is
 * already attached to this weapon - that +1 is applied automatically, and
 * ticking the box too would count it twice (B7).
 */
export function modifiersForWeapon(sheet: CharacterSheet, weapon: Weapon): SituationalModifier[] {
  const list = modifiersForKind(weapon.kind);
  if (weapon.kind === "ranged" && wargearBonusForWeapon(sheet, weapon).hitBonus > 0) {
    return list.filter((m) => m.label !== "Laser Sight");
  }
  return list;
}

export interface AttackDie {
  value: number;
  outcome: "hit" | "crit-hit" | "fail" | "crit-fail";
  /** Set when this die replaced a rerolled 0 (Trained): the 0 it replaced. */
  rerolledFrom?: number;
}

export interface AttackResult {
  dice: AttackDie[];
  target: number;
  hits: number; // count of "hit" + "crit-hit" dice - each is a separate HIT to resolve
  crits: number;
}

/**
 * Attack roll: gather N D10s (the weapon's ATK pool) and roll each against
 * the HIT target. Every die that succeeds is a separate HIT (unlike a
 * standard Test, where extra dice just pick the best result). 0 is always a
 * Critical Fail. 1 is a Critical Hit by default, or up to `critThreshold`
 * with abilities like Scalpel ("critical hit on a 1 or 2"). If
 * `rerollCritFailOnce` is set (e.g. Trained, ranged only), any die that
 * rolls a 0 is rerolled a single time.
 */
export function rollAttack(
  numDice: number,
  target: number,
  critThreshold = 1,
  rerollCritFailOnce = false
): AttackResult {
  const classify = (value: number): AttackDie => {
    let outcome: AttackDie["outcome"];
    if (value === 0) outcome = "crit-fail";
    else if (value <= critThreshold) outcome = "crit-hit";
    else if (value <= target) outcome = "hit";
    else outcome = "fail";
    return { value, outcome };
  };

  let dice: AttackDie[] = Array.from({ length: Math.max(1, numDice) }, () => classify(rollD10()));

  if (rerollCritFailOnce) {
    dice = dice.map((d) => (d.outcome === "crit-fail" ? { ...classify(rollD10()), rerolledFrom: d.value } : d));
  }

  const hits = dice.filter((d) => d.outcome === "hit" || d.outcome === "crit-hit").length;
  const crits = dice.filter((d) => d.outcome === "crit-hit").length;

  return { dice, target, hits, crits };
}

/**
 * How many DMG dice a given number of HITs produces. Normally 1 die per HIT;
 * a weapon with extraDmgDicePerHit (e.g. Gnawing: "roll 2 extra DMG dice" per
 * HIT) adds that many additional dice for every HIT that landed.
 */
export function weaponDamageDiceCount(hits: number, weapon: Weapon): number {
  return Math.max(0, hits) * (1 + (weapon.extraDmgDicePerHit || 0));
}

export interface DamageDie {
  value: number;
  success: boolean;
}

export interface DamageResult {
  dice: DamageDie[];
  target: number;
  successes: number;
}

/**
 * Damage roll: one D10 per successful HIT, equal/under the DMG target
 * succeeds. Unlike HIT, there's no critical success/fail on DMG rolls.
 */
export function rollDamage(numDice: number, target: number): DamageResult {
  const dice: DamageDie[] = Array.from({ length: Math.max(0, numDice) }, () => {
    const value = rollD10();
    return { value, success: value <= target };
  });
  return { dice, target, successes: dice.filter((d) => d.success).length };
}
