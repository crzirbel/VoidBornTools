import type {
  TokenType,
  AbilityEffects,
  AbilityEntry,
  CharacterSheet,
  InventoryEntry,
  RollLogEntry,
  TestAttribute,
  Weapon,
  WeaponKind,
  WargearEffects,
  WargearEntry,
  StatKey,
} from "../types";
import {
  emptyAbilityEffects,
  emptyInventoryEntry,
  emptyWargearEntry,
  emptyWeapon,
  makeId,
  wargearHasEffects,
} from "../types";
import { searchWeaponCatalog, weaponFromCatalog } from "../data/weapons";
import { searchWargearCatalog, wargearFromCatalog } from "../data/wargear";
import { searchAbilityCatalog, abilityFromCatalog } from "../data/abilities";
import { exportSheetAsJpeg } from "../export";
import { exportSheetJsonViaNewTab, readFileAsText } from "../jsonio";
import { migrateSheet } from "../obr";
import { rollTest, rollOnTable, buildTestLogEntry, buildAttackLogEntry, buildDamageLogEntry, buildTableLogEntry } from "../dice";
import { CRITICAL_FAIL, CRITICAL_HIT, INJURY } from "../data/tables";
import type { RollTable } from "../data/tables";
import {
  computeBonuses,
  effectiveSav,
  effectiveStat,
  modifiersForWeapon,
  rollAttack,
  rollDamage,
  weaponAtkDiceCount,
  weaponDamageDiceCount,
  weaponDamageTarget,
  weaponHitTarget,
} from "../combat";
import type { SituationalModifier } from "../combat";
import { showResult } from "./result";

let debounceTimer: ReturnType<typeof setTimeout> | undefined;

// Tracks the last "Hits: N" / pre-filled DMG dice count per weapon id,
// outside of renderSheet's own closures, so it survives a full re-render of
// the sheet tab that happens to land between a player's ATK roll and their
// follow-up DMG roll (e.g. a popout sync, a tab switch and back). Without
// this, any such re-render silently resets the DMG box back to 0 - which
// was the root cause of "DMG box shows 0 after a successful HIT".
const pendingHitsByWeaponId = new Map<string, number>();

// The save the debounce timer will run when it fires, kept so it can be run
// early (flushPendingSave) as well as dropped (cancelPendingSave).
let pendingSave: (() => void) | null = null;

function debounceSave(sheet: CharacterSheet, onSave: (s: CharacterSheet) => void) {
  clearTimeout(debounceTimer);
  console.log("[VoidBorn/sheet.ts] Edit detected, debounce (re)started (300ms)");
  pendingSave = () => onSave(sheet);
  debounceTimer = setTimeout(() => {
    console.log("[VoidBorn/sheet.ts] Debounce fired, calling onSave with current sheet snapshot");
    runPendingSave();
  }, 300);
}

function runPendingSave() {
  const save = pendingSave;
  pendingSave = null;
  save?.();
}

/**
 * Cancels any pending debounced field-edit save. Must be called before any
 * *immediate* save (e.g. importing a JSON file) that replaces the sheet
 * object wholesale - otherwise a debounce timer scheduled from an edit made
 * moments earlier can fire afterwards and silently overwrite the fresh data
 * with the stale pre-import sheet.
 */
export function cancelPendingSave() {
  clearTimeout(debounceTimer);
  pendingSave = null;
}

/**
 * Runs any pending debounced save right now instead of waiting for the
 * timer. Used before switching Arbitrator slots, so an edit typed just
 * before the switch is saved to the slot it was made in rather than lost.
 */
/** True while an edit is waiting on the debounce timer. */
export function hasPendingSave(): boolean {
  return pendingSave !== null;
}

export function flushPendingSave() {
  clearTimeout(debounceTimer);
  runPendingSave();
}

function textField(
  labelText: string,
  value: string,
  locked: boolean,
  onInput: (v: string) => void
): HTMLElement {
  const wrap = document.createElement("div");
  const label = document.createElement("label");
  label.textContent = labelText;
  wrap.appendChild(label);
  const input = document.createElement("input");
  input.type = "text";
  input.value = value;
  input.disabled = locked;
  input.addEventListener("input", () => onInput(input.value));
  wrap.appendChild(input);
  return wrap;
}

/** Things the sheet needs from outside it, beyond the sheet itself. */
export interface SheetExtras {
  /** The token this viewer spends for +1 die: Luck for players, Chaos for the Arbitrator's NPCs. */
  spendType: TokenType;
  /** How many of that token are in the pool right now. */
  available: number;
  /** Flips one token (logged); resolves false if none was left. */
  spend: () => Promise<boolean>;
}

const NO_EXTRAS: SheetExtras = { spendType: "luck", available: 0, spend: async () => false };

type SpendCheck = { input: HTMLInputElement; label: HTMLElement; title: string; type: TokenType };

// The "Spend Luck/Chaos" checkboxes on screen, so a change to the token pool
// can enable or disable them without redrawing the sheet.
let spendChecks: SpendCheck[] = [];

/** Enables or disables every on-screen spend checkbox for the new token count. */
export function updateSpendableTokens(available: number) {
  spendChecks = spendChecks.filter((c) => c.input.isConnected);
  for (const c of spendChecks) applySpendState(c, available);
}

function applySpendState(c: SpendCheck, available: number) {
  const name = c.type === "luck" ? "Luck" : "Chaos";
  const into = c.type === "luck" ? "Chaos" : "Luck";
  c.input.disabled = available <= 0;
  if (available <= 0) c.input.checked = false;
  c.label.classList.toggle("disabled", available <= 0);
  c.label.title =
    available > 0
      ? `${c.title} Turns one ${name} token into ${into} (${available} ${name} left).`
      : `No ${name} tokens left to spend.`;
}

// Follow-up table rolls waiting to be made (F4), kept across re-renders like
// pendingHitsByWeaponId: critical hits/fails from each weapon's last ATK, and
// a failed TGH test (which sends you to the Injury Table).
const pendingCritsByWeaponId = new Map<string, { hit: number; fail: number }>();
let pendingInjuryRoll = false;

/** "Spend Luck (+1 die)" / "Spend Chaos (+1 die)" checkbox; disabled while none are left. */
function luckCheckbox(extras: SheetExtras, title: string): { el: HTMLElement; input: HTMLInputElement } {
  const label = document.createElement("label");
  label.className = "luck-check";
  const input = document.createElement("input");
  input.type = "checkbox";
  label.appendChild(input);
  label.appendChild(document.createTextNode(`Spend ${extras.spendType === "luck" ? "Luck" : "Chaos"} (+1 die)`));
  label.addEventListener("click", (e) => e.stopPropagation());
  const check: SpendCheck = { input, label, title, type: extras.spendType };
  applySpendState(check, extras.available);
  spendChecks.push(check);
  return { el: label, input };
}

/** A small button that rolls a table and logs it, e.g. "Roll Critical Hit". */
function tableFollowUpButton(
  table: RollTable,
  text: string,
  playerName: string,
  onRoll: (entry: RollLogEntry) => void,
  after: () => void
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.className = "btn secondary small follow-up";
  btn.textContent = text;
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    onRoll(buildTableLogEntry(playerName, table, rollOnTable(table)));
    after();
  });
  return btn;
}

export function renderSheet(
  container: HTMLElement,
  sheet: CharacterSheet,
  playerName: string,
  locked: boolean,
  onSave: (sheet: CharacterSheet) => void,
  onRoll: (entry: RollLogEntry) => void,
  onToggleLock: () => void,
  onImport: (sheet: CharacterSheet) => void,
  extras: SheetExtras = NO_EXTRAS
) {
  container.innerHTML = "";

  // Edit / Save toggle
  const lockBar = document.createElement("div");
  lockBar.style.display = "flex";
  lockBar.style.flexWrap = "wrap";
  lockBar.style.justifyContent = "flex-end";
  lockBar.style.gap = "0.4rem";
  lockBar.style.marginBottom = "0.5rem";

  const exportJpegBtn = document.createElement("button");
  exportJpegBtn.className = "btn secondary small";
  exportJpegBtn.textContent = "Export JPEG";
  exportJpegBtn.addEventListener("click", async () => {
    exportJpegBtn.disabled = true;
    const originalText = exportJpegBtn.textContent;
    exportJpegBtn.textContent = "Exporting...";
    try {
      await exportSheetAsJpeg(sheet);
    } catch (err) {
      showResult({ playerName, title: "Export Failed", dice: [], outcome: "info", detail: String(err) });
    } finally {
      exportJpegBtn.disabled = false;
      exportJpegBtn.textContent = originalText;
    }
  });
  lockBar.appendChild(exportJpegBtn);

  const exportJsonBtn = document.createElement("button");
  exportJsonBtn.className = "btn secondary small";
  exportJsonBtn.textContent = "Export JSON";
  exportJsonBtn.title = "Opens the sheet's JSON in a new tab - use the browser's Save As to keep the file";
  exportJsonBtn.addEventListener("click", () => {
    try {
      exportSheetJsonViaNewTab(sheet);
    } catch (err) {
      showResult({ playerName, title: "Export Failed", dice: [], outcome: "info", detail: String(err) });
    }
  });
  lockBar.appendChild(exportJsonBtn);

  const importInput = document.createElement("input");
  importInput.type = "file";
  importInput.accept = ".json,application/json";
  importInput.style.display = "none";
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    importInput.value = ""; // allow re-selecting the same file later
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const parsed = JSON.parse(text);
      const migrated = migrateSheet(parsed);
      if (!confirm(`Import "${migrated.name || "this sheet"}"? This will overwrite your current sheet.`)) {
        return;
      }
      onImport(migrated);
    } catch (err) {
      showResult({ playerName, title: "Import Failed", dice: [], outcome: "info", detail: String(err) });
    }
  });

  const importBtn = document.createElement("button");
  importBtn.className = "btn secondary small";
  importBtn.textContent = "Import JSON";
  importBtn.title = "Overwrites your current sheet with the contents of the file";
  importBtn.addEventListener("click", () => importInput.click());
  lockBar.appendChild(importBtn);
  lockBar.appendChild(importInput);

  const lockBtn = document.createElement("button");
  lockBtn.className = locked ? "btn secondary small" : "btn small";
  lockBtn.textContent = locked ? "Edit Sheet" : "Save & Lock";
  lockBtn.addEventListener("click", onToggleLock);
  lockBar.appendChild(lockBtn);
  container.appendChild(lockBar);

  // Gold box (built near the end); Buy updates it. F9.
  let goldInputRef: HTMLInputElement | null = null;

  /**
   * One catalog result: name, category, price, and two buttons. "Add" adds
   * it for free (loot, starting gear); "Buy" also takes its price from Gold,
   * and is disabled when there isn't enough.
   */
  function fillCatalogRow(row: HTMLElement, entry: { name: string; category: string; gold: number }, add: () => void) {
    const info = document.createElement("span");
    info.textContent = `${entry.name} (${entry.category})`;
    row.appendChild(info);
    const price = document.createElement("span");
    price.className = "catalog-price";
    price.textContent = `${entry.gold} gold`;
    row.appendChild(price);
    const addBtn = document.createElement("button");
    addBtn.className = "btn small secondary";
    addBtn.textContent = "Add";
    addBtn.title = "Add it without paying (loot, starting gear).";
    addBtn.addEventListener("click", () => {
      add();
      onSave(sheet);
    });
    row.appendChild(addBtn);
    const buyBtn = document.createElement("button");
    buyBtn.className = "btn small";
    buyBtn.textContent = "Buy";
    const canAfford = sheet.gold >= entry.gold;
    buyBtn.disabled = !canAfford;
    buyBtn.title = canAfford ? `Add it and pay ${entry.gold} gold.` : `Not enough gold (you have ${sheet.gold}).`;
    buyBtn.addEventListener("click", () => {
      if (sheet.gold < entry.gold) return;
      sheet.gold -= entry.gold;
      if (goldInputRef) goldInputRef.value = String(sheet.gold);
      add();
      onSave(sheet);
    });
    row.appendChild(buyBtn);
  }

  // "Spend Luck" (players) / "Spend Chaos" (Arbitrator) for attribute tests (F3): one checkbox for the whole grid,
  // used by the next test rolled, then cleared.
  const testLuck = locked ? luckCheckbox(extras, "Add a die to your next Test.") : null;

  // "eff. N" note elements by stat, filled in by refreshBonusNotes() below.
  const statNotes = new Map<StatKey, HTMLDivElement>();

  // Name + MOV + FGT row (neither is ever rolled directly)
  const nameRow = document.createElement("div");
  nameRow.className = "name-row";

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.value = sheet.name;
  nameInput.placeholder = "Colonist name";
  nameInput.disabled = locked;
  nameInput.style.fontSize = "1.05rem";
  nameInput.style.fontWeight = "bold";
  nameInput.addEventListener("input", () => {
    sheet.name = nameInput.value;
    debounceSave(sheet, onSave);
  });
  nameRow.appendChild(nameInput);

  for (const attr of [
    { key: "mov" as const, label: "MOV" },
    { key: "fgt" as const, label: "FGT" },
  ]) {
    const box = document.createElement("div");
    box.className = "attr-box compact";
    const label = document.createElement("div");
    label.className = "attr-label";
    label.textContent = attr.label;
    box.appendChild(label);
    const input = document.createElement("input");
    input.type = "number";
    input.value = String(sheet[attr.key]);
    input.disabled = locked;
    input.addEventListener("input", () => {
      (sheet as any)[attr.key] = Number(input.value) || 0;
      debounceSave(sheet, onSave);
      refreshBonusNotes();
    });
    box.appendChild(input);
    // MOV can be lowered by a session disease (FGT can't).
    if (attr.key === "mov") {
      const note = document.createElement("div");
      note.className = "attr-sub-note";
      box.appendChild(note);
      statNotes.set("mov", note);
    }
    nameRow.appendChild(box);
  }
  container.appendChild(nameRow);

  // Handle
  container.appendChild(
    textField("Handle", sheet.handle, locked, (v) => {
      sheet.handle = v;
      debounceSave(sheet, onSave);
    })
  );

  // Attributes: STR AGL TGH INT WIL PRS SAV, one compact row - all rollable
  const attrPanel = document.createElement("div");
  attrPanel.className = "panel";
  const attrGrid = document.createElement("div");
  attrGrid.className = "attr-grid";

  const attrs: { key: keyof CharacterSheet; label: string }[] = [
    { key: "str", label: "STR" },
    { key: "agl", label: "AGL" },
    { key: "tgh", label: "TGH" },
    { key: "int", label: "INT" },
    { key: "wil", label: "WIL" },
    { key: "prs", label: "PRS" },
    { key: "sav", label: "SAV" },
  ];

  let savInputEl: HTMLInputElement | null = null;
  // "eff. N" notes under any stat whose effective value differs from its
  // base: TGH from abilities/equipped wargear (Storm Shield), and any stat
  // lowered by this session's disease. SAV has no base value at all - its
  // box shows the computed total whenever equip state changes elsewhere
  // (e.g. the Wargear panel), unless the Arbitrator has it overridden.
  function refreshBonusNotes() {
    const bonuses = computeBonuses(sheet);
    for (const [stat, note] of statNotes) {
      const eff = effectiveStat(sheet, stat, bonuses);
      const lowered = (bonuses.conditionMods[stat] ?? 0) < 0;
      note.textContent = eff !== (Number(sheet[stat]) || 0) ? `eff. ${eff}` : "";
      note.classList.toggle("condition", lowered);
      note.title = lowered ? "Lowered by this session's disease" : "";
    }
    if (savInputEl && !sheet.savOverride) savInputEl.value = String(bonuses.savBonus);
  }

  for (const attr of attrs) {
    const box = document.createElement("div");
    box.className = "attr-box";
    const label = document.createElement("div");
    label.className = "attr-label";
    label.textContent = attr.label;
    box.appendChild(label);

    const input = document.createElement("input");
    input.type = "number";
    if (attr.key === "sav") {
      savInputEl = input;
      const bonuses = computeBonuses(sheet);
      input.value = String(sheet.savOverride ? sheet.sav : bonuses.savBonus);
      // SAV is auto-computed and never has a species/base value, so it's
      // only editable when the Arbitrator has explicitly turned on the
      // override below - locked or not doesn't matter on its own.
      input.disabled = locked || !sheet.savOverride;
      input.addEventListener("input", () => {
        sheet.sav = Number(input.value) || 0;
        debounceSave(sheet, onSave);
      });
    } else {
      input.value = String(sheet[attr.key]);
      input.disabled = locked;
      input.addEventListener("input", () => {
        (sheet as any)[attr.key] = Number(input.value) || 0;
        debounceSave(sheet, onSave);
        refreshBonusNotes();
      });
    }
    box.appendChild(input);

    if (attr.key === "sav" && !locked) {
      const overrideRow = document.createElement("label");
      overrideRow.className = "sav-override-row";
      overrideRow.title = "SAV is normally auto-set from equipped armor/field/shield. Turn this on to type a manual value instead (e.g. a custom NPC template).";
      const overrideCheckbox = document.createElement("input");
      overrideCheckbox.type = "checkbox";
      overrideCheckbox.checked = sheet.savOverride;
      overrideCheckbox.addEventListener("change", () => {
        sheet.savOverride = overrideCheckbox.checked;
        const bonuses = computeBonuses(sheet);
        if (sheet.savOverride) {
          // Prefill the override with the current computed total as a
          // sensible starting point rather than snapping to 0.
          sheet.sav = bonuses.savBonus;
        } else {
          sheet.sav = 0;
        }
        onSave(sheet);
        input.disabled = locked || !sheet.savOverride;
        input.value = String(sheet.savOverride ? sheet.sav : bonuses.savBonus);
      });
      overrideRow.appendChild(overrideCheckbox);
      overrideRow.appendChild(document.createTextNode("Ovr"));
      box.appendChild(overrideRow);
    }

    if (attr.key !== "sav") {
      const note = document.createElement("div");
      note.className = "attr-sub-note";
      box.appendChild(note);
      statNotes.set(attr.key as StatKey, note);
    }

    if (locked) {
      box.title = attr.key === "sav" ? "Click to roll a SAV test" : `Click to roll a ${attr.label} test (uses the effective value)`;
      box.classList.add("rollable");

      // SAV specifically needs a one-off situational modifier (e.g. -1 when
      // hit by a Piercing weapon). Applied only to the next roll, then reset.
      let savModInput: HTMLInputElement | null = null;
      if (attr.key === "sav") {
        savModInput = document.createElement("input");
        savModInput.type = "number";
        savModInput.value = "0";
        savModInput.className = "sav-mod-input";
        savModInput.title = "Situational modifier for this roll only (e.g. -1 for Piercing). Resets after rolling.";
        savModInput.addEventListener("click", (e) => e.stopPropagation());
        box.appendChild(savModInput);
      }

      box.addEventListener("click", async () => {
        const bonuses = computeBonuses(sheet);
        // Every test rolls against the effective value: equipped gear and
        // abilities, plus this session's disease.
        const base = attr.key === "sav" ? effectiveSav(sheet, bonuses) : effectiveStat(sheet, attr.key as StatKey, bonuses);
        const situational = savModInput ? Number(savModInput.value) || 0 : 0;
        const target = base + situational;
        // Luck adds a die; the test keeps the best one.
        let luck = false;
        if (testLuck?.input.checked) {
          testLuck.input.checked = false;
          luck = await extras.spend();
          if (!luck) return;
        }
        const result = rollTest(target, luck ? 2 : 1);
        const mods: string[] = [];
        if (situational !== 0) mods.push(`${situational > 0 ? "+" : ""}${situational}`);
        if (luck) mods.push(extras.spendType === "luck" ? "Luck" : "Chaos");
        const label = mods.length > 0 ? `${attr.label} Test (${mods.join(", ")})` : `${attr.label} Test`;
        const entry = buildTestLogEntry(playerName, label, result);
        onRoll(entry);
        if (savModInput) savModInput.value = "0";
        if (attr.key === "tgh") {
          pendingInjuryRoll = result.outcome === "fail" || result.outcome === "crit-fail";
          renderAttrFollowUp();
        }
      });
    }

    attrGrid.appendChild(box);
  }

  attrPanel.appendChild(attrGrid);
  // Spend Luck/Chaos sits on its own row below the stats, so the stat boxes get the full width.
  if (testLuck) {
    testLuck.el.classList.add("attr-luck");
    attrPanel.appendChild(testLuck.el);
  }

  // Follow-up row: a failed TGH test means a roll on the Injury Table (F4).
  const attrFollowUp = document.createElement("div");
  attrFollowUp.className = "follow-up-row";
  function renderAttrFollowUp() {
    attrFollowUp.innerHTML = "";
    if (!locked || !pendingInjuryRoll) return;
    attrFollowUp.appendChild(document.createTextNode("Failed TGH: "));
    attrFollowUp.appendChild(
      tableFollowUpButton(INJURY, "Roll Injury Table", playerName, onRoll, () => {
        pendingInjuryRoll = false;
        renderAttrFollowUp();
      })
    );
  }
  renderAttrFollowUp();
  attrPanel.appendChild(attrFollowUp);
  container.appendChild(attrPanel);
  refreshBonusNotes();

  // Species / Trait / Past / Trinket
  const bgPanel = document.createElement("div");
  bgPanel.className = "panel";
  bgPanel.appendChild(sectionTitle("Background"));
  const bgFields: { key: keyof CharacterSheet; label: string }[] = [
    { key: "species", label: "Species" },
    { key: "trait", label: "Defining Trait" },
    { key: "past", label: "Past / Role" },
    { key: "trinket", label: "Trinket" },
  ];
  const bgRow = document.createElement("div");
  bgRow.className = "field-row";
  for (const f of bgFields) {
    const wrap = document.createElement("div");
    const label = document.createElement("label");
    label.textContent = f.label;
    wrap.appendChild(label);
    const input = document.createElement("input");
    input.type = "text";
    input.value = String(sheet[f.key] ?? "");
    input.disabled = locked;
    input.addEventListener("input", () => {
      (sheet as any)[f.key] = input.value;
      debounceSave(sheet, onSave);
    });
    wrap.appendChild(input);
    bgRow.appendChild(wrap);
  }
  bgPanel.appendChild(bgRow);
  container.appendChild(bgPanel);

  // Weapons
  const weaponPanel = document.createElement("div");
  weaponPanel.className = "panel";
  weaponPanel.appendChild(sectionTitle("Weapons"));

  const weaponHeader = document.createElement("div");
  weaponHeader.className = "weapon-row";
  weaponHeader.style.fontWeight = "bold";
  weaponHeader.style.color = "var(--text-dim)";
  weaponHeader.innerHTML = `<span>Name</span><span>RNG</span><span>Kind</span><span>ATK</span><span>HIT</span><span>DMG</span><span></span>`;
  weaponPanel.appendChild(weaponHeader);

  const weaponList = document.createElement("div");
  weaponPanel.appendChild(weaponList);

  function renderWeapons() {
    weaponList.innerHTML = "";
    if (sheet.weapons.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No weapons yet.";
      weaponList.appendChild(empty);
    }
    for (const weapon of sheet.weapons) {
      weaponList.appendChild(renderWeaponBlock(weapon));
    }
  }

  const MELEE_ATK_OPTIONS = [
    { value: 0, label: "FGT" },
    { value: 1, label: "FGT+1" },
  ];
  const RANGED_ATK_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n}D10` }));

  function renderWeaponBlock(weapon: Weapon): HTMLElement {
    const block = document.createElement("div");
    block.className = "weapon-block";

    const row = document.createElement("div");
    row.className = "weapon-row";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = weapon.name;
    nameInput.placeholder = "Weapon";
    nameInput.disabled = locked;
    nameInput.addEventListener("input", () => {
      weapon.name = nameInput.value;
      debounceSave(sheet, onSave);
    });

    const rngInput = document.createElement("input");
    rngInput.type = "text";
    rngInput.value = weapon.rng;
    rngInput.disabled = locked;
    rngInput.addEventListener("input", () => {
      weapon.rng = rngInput.value;
      debounceSave(sheet, onSave);
    });

    const kindSelect = document.createElement("select");
    kindSelect.disabled = locked;
    const kindOptions: WeaponKind[] = ["melee", "ranged"];
    for (const opt of kindOptions) {
      const o = document.createElement("option");
      o.value = opt;
      o.textContent = opt === "melee" ? "Melee" : "Ranged";
      if (opt === weapon.kind) o.selected = true;
      kindSelect.appendChild(o);
    }

    const atkSelect = document.createElement("select");
    atkSelect.disabled = locked;

    function populateAtkOptions() {
      atkSelect.innerHTML = "";
      const options = weapon.kind === "melee" ? MELEE_ATK_OPTIONS : RANGED_ATK_OPTIONS;
      for (const opt of options) {
        const o = document.createElement("option");
        o.value = String(opt.value);
        o.textContent = opt.label;
        if (opt.value === weapon.baseDice) o.selected = true;
        atkSelect.appendChild(o);
      }
      atkSelect.title =
        weapon.kind === "melee"
          ? "Melee ATK dice: FGT, or FGT+1 for weapons with a higher ATK rating"
          : "Ranged ATK dice: this weapon's own dice count";
    }
    populateAtkOptions();

    kindSelect.addEventListener("change", () => {
      weapon.kind = kindSelect.value as WeaponKind;
      // Reset to a sane default for the new kind so the selector never shows
      // a stale/invalid option (e.g. "3" left over from Ranged after switching to Melee).
      weapon.baseDice = weapon.kind === "melee" ? 0 : 1;
      debounceSave(sheet, onSave);
      populateAtkOptions();
      updateHint();
      renderModifiers();
    });

    atkSelect.addEventListener("change", () => {
      weapon.baseDice = Number(atkSelect.value) || 0;
      debounceSave(sheet, onSave);
      updateHint();
    });

    const hitSelect = document.createElement("select");
    hitSelect.disabled = locked;
    const hitOptions: (TestAttribute | "")[] = ["", "STR", "AGL", "TGH", "INT", "WIL", "PRS"];
    for (const opt of hitOptions) {
      const o = document.createElement("option");
      o.value = opt;
      o.textContent = opt || "—";
      if (opt === weapon.hit) o.selected = true;
      hitSelect.appendChild(o);
    }
    hitSelect.addEventListener("change", () => {
      weapon.hit = hitSelect.value as TestAttribute | "";
      debounceSave(sheet, onSave);
      updateHint();
    });

    const dmgInput = document.createElement("input");
    dmgInput.type = "text";
    dmgInput.value = weapon.dmg;
    dmgInput.disabled = locked;
    dmgInput.title = 'DMG target. A flat number ("5") or attribute formula ("STR+2")';
    dmgInput.addEventListener("input", () => {
      weapon.dmg = dmgInput.value;
      debounceSave(sheet, onSave);
      updateHint();
    });

    const actions = document.createElement("div");
    actions.className = "actions-cell";

    let atkRollBtn: HTMLButtonElement | null = null;
    if (locked) {
      atkRollBtn = document.createElement("button");
      atkRollBtn.className = "btn small";
      atkRollBtn.textContent = "Roll ATK";
      actions.appendChild(atkRollBtn);
    } else {
      const delBtn = document.createElement("button");
      delBtn.className = "btn small danger";
      delBtn.textContent = "✕";
      delBtn.addEventListener("click", () => {
        sheet.weapons = sheet.weapons.filter((w) => w.id !== weapon.id);
        pendingHitsByWeaponId.delete(weapon.id);
        pendingCritsByWeaponId.delete(weapon.id);
        // Unlink any wargear (Laser Sight, Hellfire Rounds...) that pointed at it (B12).
        for (const item of sheet.wargear) {
          if (item.effects?.linkedWeaponId === weapon.id) item.effects.linkedWeaponId = "";
        }
        onSave(sheet);
        renderWeapons();
      });
      actions.appendChild(delBtn);
    }

    row.appendChild(nameInput);
    row.appendChild(rngInput);
    row.appendChild(kindSelect);
    row.appendChild(atkSelect);
    row.appendChild(hitSelect);
    row.appendChild(dmgInput);
    row.appendChild(actions);
    block.appendChild(row);

    const hint = document.createElement("div");
    hint.className = "empty-state";
    hint.style.textAlign = "left";
    hint.style.padding = "0.1rem 0 0";
    block.appendChild(hint);

    function updateHint() {
      if (!atkRollBtn) return;
      const bonuses = computeBonuses(sheet);
      const numDice = weaponAtkDiceCount(sheet, weapon, bonuses);
      const target = weaponHitTarget(sheet, weapon, bonuses);
      const dmgTarget = weaponDamageTarget(sheet, weapon, bonuses);
      if (weapon.hit) {
        atkRollBtn.title = `Rolls ${numDice}D10 vs ${weapon.hit} ${target}`;
        hint.textContent = `DMG target: ${dmgTarget}`;
      } else {
        atkRollBtn.title = "Set a HIT attribute first";
        hint.textContent = "";
      }
    }
    updateHint();

    // Traits (Precise, Pierce, Burn, etc.) - display-only, doesn't affect any
    // math. Editable while unlocked; shown as a compact line (like the DMG
    // target hint above) only when locked and non-empty, to stay out of the way.
    if (locked) {
      if (weapon.traits.trim()) {
        const traitsHint = document.createElement("div");
        traitsHint.className = "empty-state";
        traitsHint.style.textAlign = "left";
        traitsHint.style.padding = "0.1rem 0 0";
        traitsHint.textContent = `Traits: ${weapon.traits}`;
        block.appendChild(traitsHint);
      }
    } else {
      const traitsRow = document.createElement("div");
      traitsRow.className = "traits-row";
      const traitsLabel = document.createElement("label");
      traitsLabel.textContent = "Traits";
      traitsRow.appendChild(traitsLabel);
      const traitsInput = document.createElement("input");
      traitsInput.type = "text";
      traitsInput.value = weapon.traits;
      traitsInput.placeholder = "e.g. Precise, Pierce, Burn";
      traitsInput.addEventListener("input", () => {
        weapon.traits = traitsInput.value;
        debounceSave(sheet, onSave);
      });
      traitsRow.appendChild(traitsInput);
      block.appendChild(traitsRow);
    }

    // Situational modifiers (Cover, Aim, Charge, etc.) - checked before rolling
    // ATK, applied only to that one roll, and reset afterward. Never saved.
    let getActiveModifierTotal: () => { delta: number; labels: string[] } = () => ({ delta: 0, labels: [] });
    let resetModifierChecks: () => void = () => {};
    const modBox = document.createElement("div");
    if (locked) block.appendChild(modBox);

    function renderModifiers() {
      modBox.innerHTML = "";
      if (!locked) return;
      const list = modifiersForWeapon(sheet, weapon);
      const toggleBtn = document.createElement("button");
      toggleBtn.className = "btn secondary small";
      toggleBtn.textContent = "Modifiers";
      const optionsBox = document.createElement("div");
      optionsBox.className = "modifiers-box";
      optionsBox.style.display = "none";
      toggleBtn.addEventListener("click", () => {
        optionsBox.style.display = optionsBox.style.display === "none" ? "block" : "none";
      });
      modBox.appendChild(toggleBtn);
      modBox.appendChild(optionsBox);

      const checkboxes: { checkbox: HTMLInputElement; mod: SituationalModifier }[] = [];
      for (const mod of list) {
        const wrap = document.createElement("label");
        wrap.className = "modifier-check";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        wrap.appendChild(cb);
        wrap.appendChild(document.createTextNode(`${mod.label} (${mod.delta > 0 ? "+" : ""}${mod.delta})`));
        optionsBox.appendChild(wrap);
        checkboxes.push({ checkbox: cb, mod });
      }

      getActiveModifierTotal = () => {
        const active = checkboxes.filter((c) => c.checkbox.checked);
        return {
          delta: active.reduce((sum, c) => sum + c.mod.delta, 0),
          labels: active.map((c) => c.mod.label),
        };
      };
      resetModifierChecks = () => {
        for (const c of checkboxes) c.checkbox.checked = false;
      };
    }
    renderModifiers();

    // Roll ATK -> shows hits, then Roll DMG is a separate, manually-triggered
    // step (an Arbitrator's SAV throw between the two can change how many hits land).
    let hitsLabel: HTMLSpanElement | null = null;
    let dmgCountInput: HTMLInputElement | null = null;
    let dmgRollBtn: HTMLButtonElement | null = null;
    // F3: "Spend Luck/Chaos (+1 die)" for this weapon's next ATK.
    const atkLuck = locked && atkRollBtn ? luckCheckbox(extras, "Add a die to this ATK.") : null;
    // F4: buttons for the critical-hit / critical-fail tables after an ATK.
    const critFollowUp = document.createElement("div");
    critFollowUp.className = "follow-up-row";
    function renderCritFollowUp() {
      critFollowUp.innerHTML = "";
      const pending = pendingCritsByWeaponId.get(weapon.id);
      if (!locked || !pending || (pending.hit === 0 && pending.fail === 0)) return;
      const left = (n: number) => (n > 1 ? ` (${n} left)` : "");
      const update = (key: "hit" | "fail") => () => {
        pending[key] -= 1;
        if (pending.hit <= 0 && pending.fail <= 0) pendingCritsByWeaponId.delete(weapon.id);
        renderCritFollowUp();
      };
      if (pending.hit > 0) {
        critFollowUp.appendChild(
          tableFollowUpButton(CRITICAL_HIT, `Roll Critical Hit${left(pending.hit)}`, playerName, onRoll, update("hit"))
        );
      }
      if (pending.fail > 0) {
        critFollowUp.appendChild(
          tableFollowUpButton(CRITICAL_FAIL, `Roll Critical Fail${left(pending.fail)}`, playerName, onRoll, update("fail"))
        );
      }
    }

    if (locked) {
      const combatRow = document.createElement("div");
      combatRow.className = "weapon-combat-row";

      // Rehydrate from the last ATK roll for this weapon, if any survived
      // (see pendingHitsByWeaponId comment above) - otherwise start blank.
      const pendingHits = pendingHitsByWeaponId.get(weapon.id);

      if (atkLuck) combatRow.appendChild(atkLuck.el);

      hitsLabel = document.createElement("span");
      hitsLabel.className = "meta";
      hitsLabel.textContent = pendingHits !== undefined ? `Hits: ${pendingHits}` : "Hits: —";
      combatRow.appendChild(hitsLabel);

      dmgCountInput = document.createElement("input");
      dmgCountInput.type = "number";
      dmgCountInput.min = "0";
      dmgCountInput.value =
        pendingHits !== undefined ? String(weaponDamageDiceCount(pendingHits, weapon)) : "0";
      dmgCountInput.title = "Number of DMG dice to roll - defaults to hits (plus any Extra DMG Dice/Hit effect), adjust if some were saved against";
      combatRow.appendChild(dmgCountInput);

      dmgRollBtn = document.createElement("button");
      dmgRollBtn.className = "btn secondary small";
      dmgRollBtn.textContent = "Roll DMG";
      dmgRollBtn.title = "Auto-hit weapons (Spew trait: Musket, Shotgun, Flamer, etc.) have no ATK roll - just type a dice count and roll DMG directly";
      dmgRollBtn.addEventListener("click", () => {
        const n = Number(dmgCountInput!.value) || 0;
        if (n <= 0) return;
        const bonuses = computeBonuses(sheet);
        const dmgTarget = weaponDamageTarget(sheet, weapon, bonuses);
        const dmg = rollDamage(n, dmgTarget);
        const entry = buildDamageLogEntry(playerName, `${weapon.name || "Weapon"} DMG`, dmg);
        onRoll(entry);

        // DMG has been rolled for this attack - clear the pending hits so a
        // later re-render doesn't keep offering the same stale dice count.
        pendingHitsByWeaponId.delete(weapon.id);
        if (hitsLabel) hitsLabel.textContent = "Hits: —";
        dmgCountInput!.value = "0";
      });
      combatRow.appendChild(dmgRollBtn);

      block.appendChild(combatRow);
      block.appendChild(critFollowUp);
      renderCritFollowUp();
    }

    if (atkRollBtn) {
      atkRollBtn.addEventListener("click", async () => {
        if (!weapon.hit) {
          showResult({ playerName, title: weapon.name || "Weapon", dice: [], outcome: "info", detail: "Set a HIT attribute first." });
          return;
        }
        let luck = false;
        if (atkLuck?.input.checked) {
          atkLuck.input.checked = false;
          luck = await extras.spend();
          if (!luck) return;
        }
        const bonuses = computeBonuses(sheet);
        const { delta: modDelta, labels: modLabels } = getActiveModifierTotal();
        if (luck) modLabels.push(extras.spendType === "luck" ? "Luck" : "Chaos");
        const target = weaponHitTarget(sheet, weapon, bonuses) + modDelta;
        const atk = rollAttack(
          weaponAtkDiceCount(sheet, weapon, bonuses) + (luck ? 1 : 0),
          target,
          bonuses.critThreshold,
          weapon.kind === "ranged" && bonuses.rerollRangedCritFail
        );
        const label =
          modLabels.length > 0
            ? `${weapon.name || "Weapon"} ATK (${modLabels.join(", ")})`
            : `${weapon.name || "Weapon"} ATK`;
        const entry = buildAttackLogEntry(playerName, label, atk);
        onRoll(entry);
        resetModifierChecks();

        pendingHitsByWeaponId.set(weapon.id, atk.hits);
        if (hitsLabel) hitsLabel.textContent = `Hits: ${atk.hits}`;
        if (dmgCountInput) dmgCountInput.value = String(weaponDamageDiceCount(atk.hits, weapon));
        // Every 1 is a Critical Hit and every 0 a Critical Fail, each with a
        // table roll (F4). A new ATK replaces any still waiting.
        pendingCritsByWeaponId.set(weapon.id, {
          hit: atk.crits,
          fail: atk.dice.filter((d) => d.outcome === "crit-fail").length,
        });
        renderCritFollowUp();
      });
    }

    // Per-weapon Effects (hidden unless this specific weapon needs to modify
    // the sheet's math, e.g. a masterwork item with its own bonus).
    if (!locked) {
      const hasEffects =
        weapon.atkBonus !== 0 ||
        weapon.hitBonus !== 0 ||
        weapon.dmgBonus !== 0 ||
        weapon.extraDmgDicePerHit !== 0;
      const effToggle = document.createElement("button");
      effToggle.className = "btn secondary small";
      effToggle.style.marginTop = "0.3rem";
      effToggle.textContent = hasEffects ? "Effects (set)" : "+ Effects";
      const effBox = document.createElement("div");
      effBox.className = "effects-box";
      effBox.style.display = hasEffects ? "block" : "none";
      effToggle.addEventListener("click", () => {
        effBox.style.display = effBox.style.display === "none" ? "block" : "none";
      });
      block.appendChild(effToggle);
      block.appendChild(effBox);

      const effFields: { key: "atkBonus" | "hitBonus" | "dmgBonus" | "extraDmgDicePerHit"; label: string; title?: string }[] = [
        { key: "atkBonus", label: "ATK Bonus" },
        { key: "hitBonus", label: "HIT Bonus" },
        { key: "dmgBonus", label: "DMG Bonus" },
        {
          key: "extraDmgDicePerHit",
          label: "Extra DMG Dice / Hit",
          title: "e.g. Gnawing: \"If you HIT your target, roll 2 extra DMG dice.\" - set to 2",
        },
      ];
      const effGrid = document.createElement("div");
      effGrid.className = "field-row";
      effGrid.style.gridTemplateColumns = "repeat(2, 1fr)";
      for (const f of effFields) {
        const wrap = document.createElement("div");
        const label = document.createElement("label");
        label.textContent = f.label;
        wrap.appendChild(label);
        const input = document.createElement("input");
        input.type = "number";
        if (f.title) input.title = f.title;
        input.value = String(weapon[f.key]);
        input.addEventListener("input", () => {
          weapon[f.key] = Number(input.value) || 0;
          debounceSave(sheet, onSave);
        });
        wrap.appendChild(input);
        effGrid.appendChild(wrap);
      }
      effBox.appendChild(effGrid);
    }

    return block;
  }

  renderWeapons();

  if (!locked) {
    const addRow = document.createElement("div");
    addRow.style.display = "flex";
    addRow.style.gap = "0.4rem";
    addRow.style.marginTop = "0.4rem";

    const addWeaponBtn = document.createElement("button");
    addWeaponBtn.className = "btn secondary small";
    addWeaponBtn.textContent = "+ Add Blank Weapon";
    addWeaponBtn.addEventListener("click", () => {
      sheet.weapons.push(emptyWeapon());
      onSave(sheet);
      renderWeapons();
    });
    addRow.appendChild(addWeaponBtn);

    const catalogToggle = document.createElement("button");
    catalogToggle.className = "btn small";
    catalogToggle.textContent = "+ Add From Catalog";
    addRow.appendChild(catalogToggle);
    weaponPanel.appendChild(addRow);

    const catalogBox = document.createElement("div");
    catalogBox.className = "catalog-box";
    catalogBox.style.display = "none";
    weaponPanel.appendChild(catalogBox);

    catalogToggle.addEventListener("click", () => {
      catalogBox.style.display = catalogBox.style.display === "none" ? "block" : "none";
    });

    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.placeholder = "Search weapons (name, category, or trait)...";
    catalogBox.appendChild(searchInput);

    const resultsList = document.createElement("div");
    resultsList.className = "catalog-results";
    catalogBox.appendChild(resultsList);

    function renderCatalogResults() {
      resultsList.innerHTML = "";
      const matches = searchWeaponCatalog(searchInput.value);
      if (matches.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = "No matches.";
        resultsList.appendChild(empty);
        return;
      }
      for (const entry of matches.slice(0, 40)) {
        const row = document.createElement("div");
        row.className = "catalog-result-row";
        fillCatalogRow(row, entry, () => {
          sheet.weapons.push(weaponFromCatalog(entry));
          renderWeapons();
        });
        resultsList.appendChild(row);
      }
    }
    searchInput.addEventListener("input", renderCatalogResults);
    renderCatalogResults();
  }

  container.appendChild(weaponPanel);

  // Abilities (name + description list)
  const abilityPanel = document.createElement("div");
  abilityPanel.className = "panel";
  abilityPanel.appendChild(sectionTitle("Abilities"));
  const abilityList = document.createElement("div");
  abilityPanel.appendChild(abilityList);

  function renderAbilities() {
    abilityList.innerHTML = "";
    if (sheet.abilities.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No abilities yet.";
      abilityList.appendChild(empty);
    }
    for (const ability of sheet.abilities) {
      abilityList.appendChild(renderAbilityItem(ability));
    }
  }

  function renderAbilityItem(ability: AbilityEntry): HTMLElement {
    const block = document.createElement("div");
    block.className = "list-item";

    const topRow = document.createElement("div");
    topRow.className = "list-item-top";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.placeholder = "Ability name";
    nameInput.value = ability.name;
    nameInput.disabled = locked;
    nameInput.className = "list-item-name";
    nameInput.addEventListener("input", () => {
      ability.name = nameInput.value;
      debounceSave(sheet, onSave);
    });
    topRow.appendChild(nameInput);

    const descInput = document.createElement("input");
    descInput.type = "text";
    descInput.placeholder = "Description";
    descInput.value = ability.description;
    descInput.disabled = locked;
    descInput.className = "list-item-desc";
    descInput.addEventListener("input", () => {
      ability.description = descInput.value;
      debounceSave(sheet, onSave);
    });
    topRow.appendChild(descInput);

    if (!locked) {
      const delBtn = document.createElement("button");
      delBtn.className = "btn small danger";
      delBtn.textContent = "✕";
      delBtn.addEventListener("click", () => {
        sheet.abilities = sheet.abilities.filter((a) => a.id !== ability.id);
        onSave(sheet);
        renderAbilities();
      });
      topRow.appendChild(delBtn);
    }
    block.appendChild(topRow);

    // Effects editor - only shown while editing, and only if this ability
    // actually needs to modify the sheet's math (most are flavor-only).
    if (!locked) {
      const hasEffects = abilityHasEffects(ability.effects);
      const toggleBtn = document.createElement("button");
      toggleBtn.className = "btn secondary small";
      toggleBtn.style.marginTop = "0.3rem";
      toggleBtn.textContent = hasEffects ? "Effects (set)" : "+ Effects";
      const effectsBox = document.createElement("div");
      effectsBox.className = "effects-box";
      effectsBox.style.display = hasEffects ? "block" : "none";
      toggleBtn.addEventListener("click", () => {
        effectsBox.style.display = effectsBox.style.display === "none" ? "block" : "none";
      });
      block.appendChild(toggleBtn);
      block.appendChild(effectsBox);

      const effectFields: { key: keyof AbilityEffects; label: string; type: "number" | "checkbox" }[] = [
        { key: "meleeAtkBonus", label: "Melee ATK Dice", type: "number" },
        { key: "meleeHitBonus", label: "Melee HIT Bonus", type: "number" },
        { key: "rangedAtkBonus", label: "Ranged ATK Dice", type: "number" },
        { key: "rangedHitBonus", label: "Ranged HIT Bonus", type: "number" },
        { key: "dmgBonus", label: "DMG Bonus (all weapons)", type: "number" },
        { key: "savBonus", label: "SAV Bonus", type: "number" },
        { key: "critThreshold", label: "Crit-Hit On D10 ≤", type: "number" },
      ];
      const effGrid = document.createElement("div");
      effGrid.className = "field-row";
      for (const f of effectFields) {
        const wrap = document.createElement("div");
        const label = document.createElement("label");
        label.textContent = f.label;
        wrap.appendChild(label);
        const input = document.createElement("input");
        input.type = "number";
        input.value = String(ability.effects[f.key] ?? (f.key === "critThreshold" ? 1 : 0));
        input.addEventListener("input", () => {
          (ability.effects as any)[f.key] = Number(input.value) || (f.key === "critThreshold" ? 1 : 0);
          debounceSave(sheet, onSave);
        });
        wrap.appendChild(input);
        effGrid.appendChild(wrap);
      }
      effectsBox.appendChild(effGrid);

      const rerollWrap = document.createElement("label");
      rerollWrap.style.display = "flex";
      rerollWrap.style.alignItems = "center";
      rerollWrap.style.gap = "0.3rem";
      rerollWrap.style.textTransform = "none";
      const rerollCheckbox = document.createElement("input");
      rerollCheckbox.type = "checkbox";
      rerollCheckbox.style.width = "auto";
      rerollCheckbox.checked = !!ability.effects.rerollRangedCritFail;
      rerollCheckbox.addEventListener("change", () => {
        ability.effects.rerollRangedCritFail = rerollCheckbox.checked;
        debounceSave(sheet, onSave);
      });
      rerollWrap.appendChild(rerollCheckbox);
      rerollWrap.appendChild(document.createTextNode("Reroll a ranged HIT roll of 0, once"));
      effectsBox.appendChild(rerollWrap);
    }

    return block;
  }

  renderAbilities();

  if (!locked) {
    const addRow = document.createElement("div");
    addRow.style.display = "flex";
    addRow.style.gap = "0.4rem";
    addRow.style.marginTop = "0.4rem";

    const addAbilityBtn = document.createElement("button");
    addAbilityBtn.className = "btn secondary small";
    addAbilityBtn.textContent = "+ Add Blank Ability";
    addAbilityBtn.addEventListener("click", () => {
      sheet.abilities.push({ id: makeId("ab"), name: "", description: "", effects: emptyAbilityEffects() });
      onSave(sheet);
      renderAbilities();
    });
    addRow.appendChild(addAbilityBtn);

    const catalogToggle = document.createElement("button");
    catalogToggle.className = "btn small";
    catalogToggle.textContent = "+ Add From Catalog";
    addRow.appendChild(catalogToggle);
    abilityPanel.appendChild(addRow);

    const catalogBox = document.createElement("div");
    catalogBox.className = "catalog-box";
    catalogBox.style.display = "none";
    abilityPanel.appendChild(catalogBox);

    catalogToggle.addEventListener("click", () => {
      catalogBox.style.display = catalogBox.style.display === "none" ? "block" : "none";
    });

    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.placeholder = "Search abilities (name, role, or effect)...";
    catalogBox.appendChild(searchInput);

    const resultsList = document.createElement("div");
    resultsList.className = "catalog-results";
    catalogBox.appendChild(resultsList);

    function renderCatalogResults() {
      resultsList.innerHTML = "";
      const matches = searchAbilityCatalog(searchInput.value);
      if (matches.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = "No matches.";
        resultsList.appendChild(empty);
        return;
      }
      for (const entry of matches.slice(0, 40)) {
        const row = document.createElement("div");
        row.className = "catalog-result-row";
        const info = document.createElement("span");
        info.textContent = `${entry.name} (${entry.role})`;
        row.appendChild(info);
        const addBtn = document.createElement("button");
        addBtn.className = "btn small";
        addBtn.textContent = "Add";
        addBtn.addEventListener("click", () => {
          sheet.abilities.push(abilityFromCatalog(entry));
          onSave(sheet);
          renderAbilities();
        });
        row.appendChild(addBtn);
        resultsList.appendChild(row);
      }
    }
    searchInput.addEventListener("input", renderCatalogResults);
    renderCatalogResults();
  }

  container.appendChild(abilityPanel);

  // Wargear (name + quantity + description list)
  const wargearPanel = document.createElement("div");
  wargearPanel.className = "panel";
  wargearPanel.appendChild(sectionTitle("Wargear"));
  const wargearList = document.createElement("div");
  wargearPanel.appendChild(wargearList);

  function renderWargear() {
    wargearList.innerHTML = "";
    if (sheet.wargear.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No wargear yet.";
      wargearList.appendChild(empty);
    }
    for (const item of sheet.wargear) {
      wargearList.appendChild(renderWargearItem(item));
    }
  }

  function renderWargearItem(item: WargearEntry): HTMLElement {
    const block = document.createElement("div");
    block.className = "list-item";

    const topRow = document.createElement("div");
    topRow.className = "list-item-top";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.placeholder = "Wargear name";
    nameInput.value = item.name;
    nameInput.disabled = locked;
    nameInput.className = "list-item-name";
    nameInput.addEventListener("input", () => {
      item.name = nameInput.value;
      debounceSave(sheet, onSave);
    });
    topRow.appendChild(nameInput);

    const qtyInput = document.createElement("input");
    qtyInput.type = "number";
    qtyInput.min = "0";
    qtyInput.value = String(item.quantity);
    qtyInput.disabled = locked;
    qtyInput.className = "list-item-qty";
    qtyInput.title = "Quantity";
    qtyInput.addEventListener("input", () => {
      item.quantity = Number(qtyInput.value) || 0;
      debounceSave(sheet, onSave);
    });
    topRow.appendChild(qtyInput);

    const descInput = document.createElement("input");
    descInput.type = "text";
    descInput.placeholder = "Description";
    descInput.value = item.description;
    descInput.disabled = locked;
    descInput.className = "list-item-desc";
    descInput.addEventListener("input", () => {
      item.description = descInput.value;
      debounceSave(sheet, onSave);
    });
    topRow.appendChild(descInput);

    if (!locked) {
      const delBtn = document.createElement("button");
      delBtn.className = "btn small danger";
      delBtn.textContent = "✕";
      delBtn.addEventListener("click", () => {
        sheet.wargear = sheet.wargear.filter((w) => w.id !== item.id);
        onSave(sheet);
        renderWargear();
      });
      topRow.appendChild(delBtn);
    }
    block.appendChild(topRow);

    // Equip toggle - equipping/unequipping adds or removes this item's
    // effects (if any) from the sheet's math immediately.
    const equipRow = document.createElement("label");
    equipRow.className = "wargear-equip-row";
    const equipCheckbox = document.createElement("input");
    equipCheckbox.type = "checkbox";
    equipCheckbox.checked = item.equipped;
    // Equipping/unequipping is allowed in both locked (play) and unlocked
    // (edit) modes, unlike name/qty/description which need Edit mode.
    equipCheckbox.addEventListener("change", () => {
      item.equipped = equipCheckbox.checked;
      onSave(sheet);
      refreshBonusNotes();
    });
    equipRow.appendChild(equipCheckbox);
    equipRow.appendChild(document.createTextNode("Equipped"));
    block.appendChild(equipRow);

    // Effects editor - only editable while unlocked, same pattern as
    // Ability effects. Most catalog wargear is flavor-only; this is hidden
    // unless the item actually needs to move the sheet's math.
    if (!locked) {
      const hasEffects = wargearHasEffects(item.effects);
      const toggleBtn = document.createElement("button");
      toggleBtn.className = "btn secondary small";
      toggleBtn.style.marginTop = "0.3rem";
      toggleBtn.textContent = hasEffects ? "Effects (set)" : "+ Effects";
      const effectsBox = document.createElement("div");
      effectsBox.className = "effects-box";
      effectsBox.style.display = hasEffects ? "block" : "none";
      toggleBtn.addEventListener("click", () => {
        effectsBox.style.display = effectsBox.style.display === "none" ? "block" : "none";
      });
      block.appendChild(toggleBtn);
      block.appendChild(effectsBox);

      const numberFields: { key: keyof WargearEffects; label: string; title?: string }[] = [
        { key: "meleeHitBonus", label: "Melee HIT Bonus (all melee weapons)", title: "e.g. Holy Water: +1 to HIT for melee weapon" },
        { key: "rangedHitBonus", label: "Ranged HIT Bonus (linked weapon)", title: "e.g. Laser Sight: +1 HIT for a ranged weapon - pick which weapon below" },
        { key: "rangedAtkBonus", label: "Ranged ATK Dice (linked weapon)", title: "e.g. Hellfire Rounds: +1D10 ATK to a ranged weapon - pick which weapon below" },
        { key: "savBonus", label: "SAV Bonus" },
        { key: "tghBonus", label: "TGH Bonus" },
      ];
      const effGrid = document.createElement("div");
      effGrid.className = "field-row";
      for (const f of numberFields) {
        const wrap = document.createElement("div");
        const label = document.createElement("label");
        label.textContent = f.label;
        if (f.title) label.title = f.title;
        wrap.appendChild(label);
        const numInput = document.createElement("input");
        numInput.type = "number";
        numInput.value = String(item.effects[f.key] ?? 0);
        numInput.addEventListener("input", () => {
          (item.effects as any)[f.key] = Number(numInput.value) || 0;
          debounceSave(sheet, onSave);
          refreshBonusNotes();
        });
        wrap.appendChild(numInput);
        effGrid.appendChild(wrap);
      }
      effectsBox.appendChild(effGrid);

      // SAV stacking category - only matters when savBonus is set.
      const categoryWrap = document.createElement("div");
      const categoryLabel = document.createElement("label");
      categoryLabel.textContent = "SAV Type";
      categoryLabel.title = "Armor/Fields: only the single best equipped source applies. Shield: always stacks on top.";
      categoryWrap.appendChild(categoryLabel);
      const categorySelect = document.createElement("select");
      const catOptions: { value: WargearEffects["savCategory"]; label: string }[] = [
        { value: "armorOrField", label: "Armor / Field (doesn't stack with other armor/fields)" },
        { value: "shield", label: "Shield (stacks with armor/fields)" },
      ];
      for (const opt of catOptions) {
        const o = document.createElement("option");
        o.value = opt.value;
        o.textContent = opt.label;
        if (item.effects.savCategory === opt.value) o.selected = true;
        categorySelect.appendChild(o);
      }
      categorySelect.addEventListener("change", () => {
        item.effects.savCategory = categorySelect.value as WargearEffects["savCategory"];
        debounceSave(sheet, onSave);
        refreshBonusNotes();
      });
      categoryWrap.appendChild(categorySelect);
      effectsBox.appendChild(categoryWrap);

      // Linked weapon - only relevant for rangedHitBonus/rangedAtkBonus,
      // since those are worded "for A weapon" rather than sheet-wide.
      const linkWrap = document.createElement("div");
      linkWrap.style.marginTop = "0.3rem";
      const linkLabel = document.createElement("label");
      linkLabel.textContent = "Linked Ranged Weapon";
      linkLabel.title = "Which specific ranged weapon the Ranged HIT/ATK bonus above applies to.";
      linkWrap.appendChild(linkLabel);
      const linkSelect = document.createElement("select");
      // Rebuilt from the current weapon list each time it's opened, so a
      // weapon added, renamed or removed above shows up without a full
      // redraw (B12).
      const populateLinkOptions = () => {
        linkSelect.innerHTML = "";
        const noneOpt = document.createElement("option");
        noneOpt.value = "";
        noneOpt.textContent = "— None —";
        linkSelect.appendChild(noneOpt);
        for (const w of sheet.weapons.filter((w) => w.kind === "ranged")) {
          const o = document.createElement("option");
          o.value = w.id;
          o.textContent = w.name || "(unnamed ranged weapon)";
          if (item.effects.linkedWeaponId === w.id) o.selected = true;
          linkSelect.appendChild(o);
        }
      };
      populateLinkOptions();
      linkSelect.addEventListener("focus", populateLinkOptions);
      linkSelect.addEventListener("mousedown", populateLinkOptions);
      linkSelect.addEventListener("change", () => {
        item.effects.linkedWeaponId = linkSelect.value;
        debounceSave(sheet, onSave);
        refreshBonusNotes();
      });
      linkWrap.appendChild(linkSelect);
      effectsBox.appendChild(linkWrap);
    }

    return block;
  }

  renderWargear();

  if (!locked) {
    const addRow = document.createElement("div");
    addRow.style.display = "flex";
    addRow.style.gap = "0.4rem";
    addRow.style.marginTop = "0.4rem";

    const addWargearBtn = document.createElement("button");
    addWargearBtn.className = "btn secondary small";
    addWargearBtn.textContent = "+ Add Blank Wargear";
    addWargearBtn.addEventListener("click", () => {
      sheet.wargear.push(emptyWargearEntry());
      onSave(sheet);
      renderWargear();
    });
    addRow.appendChild(addWargearBtn);

    const catalogToggle = document.createElement("button");
    catalogToggle.className = "btn small";
    catalogToggle.textContent = "+ Add From Catalog";
    addRow.appendChild(catalogToggle);
    wargearPanel.appendChild(addRow);

    const catalogBox = document.createElement("div");
    catalogBox.className = "catalog-box";
    catalogBox.style.display = "none";
    wargearPanel.appendChild(catalogBox);

    catalogToggle.addEventListener("click", () => {
      catalogBox.style.display = catalogBox.style.display === "none" ? "block" : "none";
    });

    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.placeholder = "Search wargear (name, category, or effect)...";
    catalogBox.appendChild(searchInput);

    const resultsList = document.createElement("div");
    resultsList.className = "catalog-results";
    catalogBox.appendChild(resultsList);

    function renderCatalogResults() {
      resultsList.innerHTML = "";
      const matches = searchWargearCatalog(searchInput.value);
      if (matches.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = "No matches.";
        resultsList.appendChild(empty);
        return;
      }
      for (const entry of matches.slice(0, 40)) {
        const row = document.createElement("div");
        row.className = "catalog-result-row";
        fillCatalogRow(row, entry, () => {
          sheet.wargear.push(wargearFromCatalog(entry));
          renderWargear();
        });
        resultsList.appendChild(row);
      }
    }
    searchInput.addEventListener("input", renderCatalogResults);
    renderCatalogResults();
  }

  container.appendChild(wargearPanel);

  // Inventory (same three-box shape as Wargear - name + quantity +
  // description - but plain carried items, no equip toggle or effects).
  const inventoryPanel = document.createElement("div");
  inventoryPanel.className = "panel";
  inventoryPanel.appendChild(sectionTitle("Inventory"));
  const inventoryList = document.createElement("div");
  inventoryPanel.appendChild(inventoryList);

  function renderInventory() {
    inventoryList.innerHTML = "";
    if (sheet.inventory.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No inventory yet.";
      inventoryList.appendChild(empty);
    }
    for (const item of sheet.inventory) {
      inventoryList.appendChild(renderInventoryItem(item));
    }
  }

  function renderInventoryItem(item: InventoryEntry): HTMLElement {
    const block = document.createElement("div");
    block.className = "list-item";

    const topRow = document.createElement("div");
    topRow.className = "list-item-top";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.placeholder = "Item name";
    nameInput.value = item.name;
    nameInput.disabled = locked;
    nameInput.className = "list-item-name";
    nameInput.addEventListener("input", () => {
      item.name = nameInput.value;
      debounceSave(sheet, onSave);
    });
    topRow.appendChild(nameInput);

    const qtyInput = document.createElement("input");
    qtyInput.type = "number";
    qtyInput.min = "0";
    qtyInput.value = String(item.quantity);
    qtyInput.disabled = locked;
    qtyInput.className = "list-item-qty";
    qtyInput.title = "Quantity";
    qtyInput.addEventListener("input", () => {
      item.quantity = Number(qtyInput.value) || 0;
      debounceSave(sheet, onSave);
    });
    topRow.appendChild(qtyInput);

    const descInput = document.createElement("input");
    descInput.type = "text";
    descInput.placeholder = "Description";
    descInput.value = item.description;
    descInput.disabled = locked;
    descInput.className = "list-item-desc";
    descInput.addEventListener("input", () => {
      item.description = descInput.value;
      debounceSave(sheet, onSave);
    });
    topRow.appendChild(descInput);

    if (!locked) {
      const delBtn = document.createElement("button");
      delBtn.className = "btn small danger";
      delBtn.textContent = "✕";
      delBtn.addEventListener("click", () => {
        sheet.inventory = sheet.inventory.filter((i) => i.id !== item.id);
        onSave(sheet);
        renderInventory();
      });
      topRow.appendChild(delBtn);
    }
    block.appendChild(topRow);

    return block;
  }

  renderInventory();

  if (!locked) {
    const addInventoryBtn = document.createElement("button");
    addInventoryBtn.className = "btn secondary small";
    addInventoryBtn.style.marginTop = "0.4rem";
    addInventoryBtn.textContent = "+ Add Inventory Item";
    addInventoryBtn.addEventListener("click", () => {
      sheet.inventory.push(emptyInventoryEntry());
      onSave(sheet);
      renderInventory();
    });
    inventoryPanel.appendChild(addInventoryBtn);
  }

  container.appendChild(inventoryPanel);

  // Injuries / Corruption
  const injuryPanel = document.createElement("div");
  injuryPanel.className = "panel";
  injuryPanel.appendChild(sectionTitle("Injuries, Corruption, etc."));
  const injuryArea = document.createElement("textarea");
  injuryArea.value = sheet.injuries;
  injuryArea.disabled = locked;
  injuryArea.addEventListener("input", () => {
    sheet.injuries = injuryArea.value;
    debounceSave(sheet, onSave);
  });
  injuryPanel.appendChild(injuryArea);
  container.appendChild(injuryPanel);

  // Bonds
  const bondPanel = document.createElement("div");
  bondPanel.className = "panel";
  bondPanel.appendChild(sectionTitle("Bonds"));
  const bondArea = document.createElement("textarea");
  bondArea.value = sheet.bonds;
  bondArea.disabled = locked;
  bondArea.addEventListener("input", () => {
    sheet.bonds = bondArea.value;
    debounceSave(sheet, onSave);
  });
  bondPanel.appendChild(bondArea);
  container.appendChild(bondPanel);

  // Gold
  const goldPanel = document.createElement("div");
  goldPanel.className = "panel";
  const goldLabel = document.createElement("label");
  goldLabel.textContent = "Gold";
  goldPanel.appendChild(goldLabel);
  const goldInput = document.createElement("input");
  goldInput.type = "number";
  goldInput.value = String(sheet.gold);
  goldInput.disabled = locked;
  goldInputRef = goldInput;
  goldInput.addEventListener("input", () => {
    sheet.gold = Number(goldInput.value) || 0;
    debounceSave(sheet, onSave);
  });
  goldPanel.appendChild(goldInput);
  container.appendChild(goldPanel);
}

function sectionTitle(text: string): HTMLElement {
  const h = document.createElement("h2");
  h.textContent = text;
  return h;
}

function abilityHasEffects(effects: AbilityEffects): boolean {
  return (
    effects.meleeAtkBonus !== 0 ||
    effects.meleeHitBonus !== 0 ||
    effects.rangedAtkBonus !== 0 ||
    effects.rangedHitBonus !== 0 ||
    effects.dmgBonus !== 0 ||
    effects.savBonus !== 0 ||
    effects.critThreshold > 1 ||
    effects.rerollRangedCritFail
  );
}
