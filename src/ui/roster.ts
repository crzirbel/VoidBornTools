import type { PartyMember } from "../obr";
import { playerSlotStorageId } from "../obr";
import type { CharacterSheet, DiseaseFlip, SessionState } from "../types";
import { STAT_LABELS } from "../types";
import { exportSheetJsonViaNewTab } from "../jsonio";
import { computeBonuses, effectiveSav } from "../combat";

export function renderRoster(
  container: HTMLElement,
  members: PartyMember[],
  session: SessionState,
  flips: Record<string, DiseaseFlip>
) {
  container.innerHTML = "";

  const panel = document.createElement("div");
  panel.className = "panel";

  const h = document.createElement("h2");
  h.textContent = "Party Roster";
  panel.appendChild(h);

  const hint = document.createElement("div");
  hint.className = "empty-state";
  hint.style.textAlign = "left";
  hint.style.padding = "0 0 0.5rem";
  hint.textContent = "Live view of connected players' sheets. Read-only for now. A player with two characters has a row for each; \"Playing\" marks the one they have open.";
  panel.appendChild(hint);

  if (members.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No other players connected.";
    panel.appendChild(empty);
  }

  for (const member of members) {
    // Slot 2 gets a row once it holds a character, or while it's open (even blank).
    const usesSlot2 = !!member.slot2 || member.activeSlot === 2;
    if (!usesSlot2) {
      panel.appendChild(renderSheetRow(member, member.sheet, 0, conditionNote(1, member, session, flips)));
      continue;
    }
    const group = document.createElement("div");
    group.className = "roster-player-group";
    group.appendChild(renderSheetRow(member, member.sheet, 1, conditionNote(1, member, session, flips)));
    group.appendChild(renderSheetRow(member, member.slot2, 2, conditionNote(2, member, session, flips)));
    panel.appendChild(group);
  }

  container.appendChild(panel);
}

/** "Skull Rash -1 INT" for a character who caught this session's disease and isn't cured. */
function conditionNote(slot: number, member: PartyMember, session: SessionState, flips: Record<string, DiseaseFlip>): string {
  const active = session.active;
  const flip = flips[playerSlotStorageId(member.id, slot)];
  if (!active || !flip?.diseased || flip.cured) return "";
  return `${active.outbreak.name} -1 ${STAT_LABELS[active.outbreak.stat]}`;
}

/** One expandable row for one of a player's sheets. `slot` 0 = the player only uses slot 1 (no slot tags shown). */
function renderSheetRow(member: PartyMember, sheet: CharacterSheet | null, slot: number, condition: string): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "roster-member";

  const header = document.createElement("button");
  header.className = "roster-member-header";

  const swatch = document.createElement("span");
  swatch.className = "roster-color-swatch";
  swatch.style.background = member.color || "#888888";
  header.appendChild(swatch);

  if (slot > 0) {
    const slotTag = document.createElement("span");
    slotTag.className = "roster-slot-tag";
    slotTag.textContent = String(slot);
    slotTag.title = `Slot ${slot}`;
    header.appendChild(slotTag);
  }

  const label = document.createElement("span");
  label.className = "roster-member-label";
  label.textContent = sheet?.name ? `${member.name} — ${sheet.name}` : member.name;
  header.appendChild(label);

  if (slot > 0 && member.activeSlot === slot) {
    const playing = document.createElement("span");
    playing.className = "roster-playing";
    playing.textContent = "Playing";
    playing.title = "The player has this slot open";
    header.appendChild(playing);
  }

  if (condition) {
    const note = document.createElement("span");
    note.className = "roster-condition";
    note.textContent = condition;
    note.title = "Diseased this session (base stats shown below)";
    header.appendChild(note);
  }

  if (member.role === "GM") {
    const badge = document.createElement("span");
    badge.className = "role-badge";
    badge.textContent = "Arbitrator";
    header.appendChild(badge);
  }

  const chevron = document.createElement("span");
  chevron.className = "roster-chevron";
  chevron.textContent = "▸";
  header.appendChild(chevron);

  const detail = document.createElement("div");
  detail.className = "roster-detail";
  detail.style.display = "none";

  header.addEventListener("click", () => {
    const isOpen = detail.style.display !== "none";
    detail.style.display = isOpen ? "none" : "block";
    chevron.textContent = isOpen ? "▸" : "▾";
    if (!isOpen) {
      detail.innerHTML = "";
      detail.appendChild(renderSheetSummary(sheet));
      if (sheet) {
        const exportBtn = document.createElement("button");
        exportBtn.className = "btn secondary small";
        exportBtn.style.marginTop = "0.5rem";
        exportBtn.textContent = "Export JSON";
        exportBtn.title = "Opens the sheet's JSON in a new tab - use the browser's Save As to keep the file";
        exportBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          try {
            exportSheetJsonViaNewTab(sheet);
          } catch (err) {
            alert(String(err));
          }
        });
        detail.appendChild(exportBtn);
      }
    }
  });

  wrap.appendChild(header);
  wrap.appendChild(detail);
  return wrap;
}

function labeledValue(label: string, value: string): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "roster-field";
  const l = document.createElement("span");
  l.className = "roster-field-label";
  l.textContent = label;
  wrap.appendChild(l);
  wrap.appendChild(document.createTextNode(value || "—"));
  return wrap;
}

function renderSheetSummary(sheet: CharacterSheet | null): HTMLElement {
  const box = document.createElement("div");

  if (!sheet) {
    box.className = "empty-state";
    box.textContent = "No character sheet yet.";
    return box;
  }

  if (sheet.handle.trim()) {
    box.appendChild(labeledValue("Handle", sheet.handle));
  }

  // Attributes
  const attrRow = document.createElement("div");
  attrRow.className = "roster-attr-row";
  const attrs: { key: keyof CharacterSheet; label: string }[] = [
    { key: "mov", label: "MOV" },
    { key: "str", label: "STR" },
    { key: "agl", label: "AGL" },
    { key: "tgh", label: "TGH" },
    { key: "int", label: "INT" },
    { key: "wil", label: "WIL" },
    { key: "prs", label: "PRS" },
    { key: "sav", label: "SAV" },
    { key: "fgt", label: "FGT" },
  ];
  for (const a of attrs) {
    const cell = document.createElement("div");
    cell.className = "roster-attr-cell";
    const l = document.createElement("div");
    l.className = "roster-attr-cell-label";
    l.textContent = a.label;
    cell.appendChild(l);
    // SAV has no base value - always show the computed total, not the raw
    // (usually 0/unused) sheet.sav field.
    const value = a.key === "sav" ? effectiveSav(sheet, computeBonuses(sheet)) : sheet[a.key];
    cell.appendChild(document.createTextNode(String(value)));
    attrRow.appendChild(cell);
  }
  box.appendChild(attrRow);

  // Background
  const bgParts = [sheet.species, sheet.trait, sheet.past, sheet.trinket].filter((s) => s.trim());
  if (bgParts.length > 0) {
    box.appendChild(labeledValue("Background", bgParts.join(" · ")));
  }

  // Weapons
  if (sheet.weapons.length > 0) {
    const sectionLabel = document.createElement("div");
    sectionLabel.className = "roster-section-label";
    sectionLabel.textContent = "Weapons";
    box.appendChild(sectionLabel);
    for (const w of sheet.weapons) {
      const atkLabel = w.kind === "melee" ? (w.baseDice > 0 ? `FGT+${w.baseDice}` : "FGT") : `${w.baseDice}D10`;
      const line = document.createElement("div");
      line.className = "roster-line";
      line.textContent = `${w.name || "Unnamed"} — ${w.kind === "melee" ? "Melee" : "Ranged"}, ATK ${atkLabel}, HIT ${w.hit || "—"}, DMG ${w.dmg || "—"}${w.traits ? ` (${w.traits})` : ""}`;
      box.appendChild(line);
    }
  }

  // Abilities
  if (sheet.abilities.length > 0) {
    const sectionLabel = document.createElement("div");
    sectionLabel.className = "roster-section-label";
    sectionLabel.textContent = "Abilities";
    box.appendChild(sectionLabel);
    for (const a of sheet.abilities) {
      const line = document.createElement("div");
      line.className = "roster-line";
      line.innerHTML = `<strong>${escapeHtml(a.name || "Unnamed")}:</strong> ${escapeHtml(a.description)}`;
      box.appendChild(line);
    }
  }

  // Wargear
  if (sheet.wargear.length > 0) {
    const sectionLabel = document.createElement("div");
    sectionLabel.className = "roster-section-label";
    sectionLabel.textContent = "Wargear";
    box.appendChild(sectionLabel);
    for (const w of sheet.wargear) {
      const qtyLabel = w.quantity !== 1 ? ` (x${w.quantity})` : "";
      const equippedLabel = w.equipped ? " [Equipped]" : "";
      const line = document.createElement("div");
      line.className = "roster-line";
      line.innerHTML = `<strong>${escapeHtml(w.name || "Unnamed")}${qtyLabel}${equippedLabel}:</strong> ${escapeHtml(w.description)}`;
      box.appendChild(line);
    }
  }

  // Inventory
  if (sheet.inventory.length > 0) {
    const sectionLabel = document.createElement("div");
    sectionLabel.className = "roster-section-label";
    sectionLabel.textContent = "Inventory";
    box.appendChild(sectionLabel);
    for (const i of sheet.inventory) {
      const qtyLabel = i.quantity !== 1 ? ` (x${i.quantity})` : "";
      const line = document.createElement("div");
      line.className = "roster-line";
      line.innerHTML = `<strong>${escapeHtml(i.name || "Unnamed")}${qtyLabel}:</strong> ${escapeHtml(i.description)}`;
      box.appendChild(line);
    }
  }

  if (sheet.injuries.trim()) box.appendChild(labeledValue("Injuries", sheet.injuries));
  if (sheet.bonds.trim()) box.appendChild(labeledValue("Bonds", sheet.bonds));
  box.appendChild(labeledValue("Gold", String(sheet.gold)));

  return box;
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
