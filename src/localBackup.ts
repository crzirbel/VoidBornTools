import type { CharacterSheet } from "./types";
import { emptySheet } from "./types";

const KEY_PREFIX = "voidborn-tools:sheet-backup:";
// Pre-v1.0.5 key, written before backups were scoped per player. Only ever
// read once, as a one-time forward-migration source - two identities on the
// same browser would otherwise have silently shared/clobbered one backup.
const LEGACY_KEY = "voidborn-tools:sheet-backup";

function keyFor(playerId: string): string {
  return `${KEY_PREFIX}${playerId}`;
}

/**
 * A sheet indistinguishable from a brand-new, never-touched character: every
 * field still at its emptySheet() default (a blank name counts as the
 * default). Used to decide whether a loaded sheet looks like real data or
 * looks like something went wrong. Any edit at all - a stat, gold, an
 * inventory item, injuries, bonds - makes it real data (B11; this used to
 * look at the name, background and three lists only).
 */
export function isSheetBlank(sheet: CharacterSheet): boolean {
  const defaults = emptySheet() as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(sheet)) {
    if (key === "updatedAt") continue;
    const fallback = defaults[key];
    if (Array.isArray(value)) {
      if (value.length > 0) return false;
    } else if (typeof value === "string") {
      const v = value.trim();
      if (v && v !== String(fallback ?? "").trim()) return false;
    } else if (value !== undefined && value !== fallback) {
      return false;
    }
  }
  return true;
}

/**
 * Mirrors every successful save to localStorage as well, purely as a local
 * safety net independent of whatever Owlbear's own persistence is doing.
 * Never overwrites a real backup with a blank sheet, and never throws -
 * localStorage can fail (private browsing, storage full), but that should
 * never block the actual save.
 */
export function backupSheetLocally(playerId: string, sheet: CharacterSheet): void {
  if (isSheetBlank(sheet)) {
    console.log("[VoidBorn/backup] Skipping local backup - sheet looks blank.");
    return;
  }
  try {
    localStorage.setItem(keyFor(playerId), JSON.stringify({ sheet, savedAt: Date.now() }));
    console.log("[VoidBorn/backup] Local backup written.", { name: sheet.name, updatedAt: sheet.updatedAt });
  } catch (err) {
    console.error("[VoidBorn/backup] Local backup FAILED (localStorage threw):", err);
  }
}

/**
 * Reads this player's local backup. Falls back to the old unscoped legacy
 * key once (pre-v1.0.5) so nobody's existing backup is orphaned by the
 * per-player scoping change; that legacy key is removed once migrated.
 */
export function readLocalBackup(playerId: string): { sheet: CharacterSheet; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(keyFor(playerId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.sheet) {
        console.log("[VoidBorn/backup] Local backup found.", { name: parsed.sheet.name, savedAt: parsed.savedAt });
        return parsed;
      }
      console.log("[VoidBorn/backup] Local backup key present but malformed.", parsed);
      return null;
    }

    const legacyRaw = localStorage.getItem(LEGACY_KEY);
    if (!legacyRaw) {
      console.log("[VoidBorn/backup] No local backup present in localStorage.");
      return null;
    }
    const legacyParsed = JSON.parse(legacyRaw);
    if (!legacyParsed || typeof legacyParsed !== "object" || !legacyParsed.sheet) {
      console.log("[VoidBorn/backup] Legacy local backup key present but malformed.", legacyParsed);
      return null;
    }
    console.log("[VoidBorn/backup] Migrating legacy unscoped local backup to per-player key.", {
      name: legacyParsed.sheet.name,
      savedAt: legacyParsed.savedAt,
    });
    localStorage.setItem(keyFor(playerId), legacyRaw);
    localStorage.removeItem(LEGACY_KEY);
    return legacyParsed;
  } catch (err) {
    console.error("[VoidBorn/backup] Reading local backup FAILED (localStorage threw):", err);
    return null;
  }
}
