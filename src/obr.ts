import OBR from "@owlbear-rodeo/sdk";
import type { Player } from "@owlbear-rodeo/sdk";
import type { CharacterSheet, DiseaseFlip, RollLogEntry, SessionState, TokenPool, TokenType } from "./types";
import { emptySheet, emptyAbilityEffects, emptyWargearEffects, defaultTokenPool, defaultSessionState, MAX_TOKENS, makeId } from "./types";
import { packSheet, hydrateStoredSheet } from "./sheetCodec";
import { fetchGmSheet, putGmSheet } from "./gmStore";

const ID = "com.madisonmetro.voidborn";
const SHEET_PREFIX = `${ID}/sheet/`; // sheets live in ROOM metadata, one key per player id
const LEGACY_SHEET_KEY = `${ID}/sheet`; // old player-metadata location, pre-migration
const LOG_KEY = `${ID}/log`; // pre-v1.4 log location; moved to the server on first load
const TOKEN_POOL_KEY = `${ID}/tokens`;
const GM_ACTIVE_SLOT_PREFIX = `${ID}/gmActiveSlot/`; // which of the 4 slots an Arbitrator last had open
export const ROLL_CHANNEL = `${ID}/roll-toast`;
const SESSION_KEY = `${ID}/session`; // the Arbitrator's session record (outbreak, weather, season)
const DISEASE_PREFIX = `${ID}/disease/`; // one key per character (sheet storage id): its coin flip for the current outbreak
const PLAYER_ACTIVE_SLOT_PREFIX = `${ID}/activeSlot/`; // which of their 2 slots a player has open; only set once they've used slot 2
export const SHEET_SAVED_CHANNEL = `${ID}/sheet-saved`;
export const GM_SLOT_COUNT = 4;
export const PLAYER_SLOT_COUNT = 2;

// Owlbear room metadata has a documented 16kB TOTAL cap, shared by the
// Token Pool, the session record and every party member's sheet combined.
// Warn well before that hard limit so a heavily-loaded party doesn't find out via a failed
// or truncated save.
const ROOM_METADATA_WARN_BYTES = 14 * 1024;
const ROOM_METADATA_CAP_BYTES = 16 * 1024;
let sizeWarningShownThisSession = false;

function byteSize(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

function totalRoomBytes(metadata: Record<string, unknown>): number {
  return Object.values(metadata).reduce((sum: number, v) => sum + byteSize(v), 0);
}

/** Approximate bytes currently used in this room's shared metadata. */
export async function roomMetadataBytes(): Promise<number> {
  return totalRoomBytes(await OBR.room.getMetadata());
}

// Failures tend to arrive in bursts (every keystroke-save, every roll), so
// the same message is shown at most once every few seconds.
const lastNotified = new Map<string, number>();
function notifyThrottled(message: string, variant: "WARNING" | "ERROR", windowMs = 8000) {
  const now = Date.now();
  if (now - (lastNotified.get(message) ?? 0) < windowMs) return;
  lastNotified.set(message, now);
  showNativeNotification(message, variant);
}

/**
 * Called whenever a write to room metadata (log entry, token pool, a
 * player's sheet) is rejected. These used to fail silently or with a
 * generic message; when the room is at its storage cap, say so, since that
 * was the real cause behind the "rolls not landing in the log" and "sheet
 * didn't save" reports (issues #13, #14).
 */
export async function reportRoomWriteFailure(what: string, err: unknown): Promise<void> {
  console.error(`[VoidBorn] Failed to save ${what} to room metadata:`, err);
  let bytes: number | null = null;
  try {
    bytes = await roomMetadataBytes();
  } catch {
    // can't measure - fall through to the generic message
  }
  if (bytes !== null && bytes >= ROOM_METADATA_WARN_BYTES) {
    const kb = (bytes / 1024).toFixed(1);
    notifyThrottled(
      `Couldn't save ${what}: this room's shared storage is full (~${kb} of ${ROOM_METADATA_CAP_BYTES / 1024} kB). Clearing the Log or trimming long sheet descriptions will free space.`,
      "ERROR"
    );
  } else {
    notifyThrottled(`Couldn't save ${what} to the room. Check your connection and try again.`, "ERROR");
  }
}

/** Thrown by saveSheet for an Arbitrator slot when the server already holds a newer copy (saved from another tab/device). */
export class StaleSheetError extends Error {
  readonly newer: CharacterSheet;
  constructor(newer: CharacterSheet) {
    super("A newer copy of this sheet was already saved elsewhere");
    this.name = "StaleSheetError";
    this.newer = newer;
  }
}

function sheetKey(playerId: string): string {
  return `${SHEET_PREFIX}${playerId}`;
}

/**
 * The Arbitrator's 4 sheet slots (for quickly toggling between NPC/enemy
 * statblocks) reuse the exact same per-key sheet storage every player's
 * sheet already uses - just under a synthetic "virtual player id" derived
 * from the Arbitrator's real id plus a slot number, so loadSheet/saveSheet/
 * onSheetChange/localBackup all work completely unchanged. These virtual
 * ids never appear in OBR.party.getPlayers(), so getPartySheets() (used by
 * the GM Roster) can never pick them up - they're invisible to everyone
 * else by construction, not by a separate filter that could be forgotten.
 */
export function gmSlotStorageId(gmPlayerId: string, slot: number): string {
  return `${gmPlayerId}::gmSlot${slot}`;
}

export function isGmSlotId(storageId: string): boolean {
  return /::gmSlot\d+$/.test(storageId);
}

/**
 * A player's sheet slots (v1.5). Slot 1 is their real player id, unchanged,
 * so it stays in room metadata where the Roster and live sync already read
 * it. Slot 2 is stored by the Worker like the Arbitrator's slots, so a second
 * character adds almost nothing to the room's ~16kB.
 */
export function playerSlotStorageId(playerId: string, slot: number): string {
  return slot === 1 ? playerId : `${playerId}::slot${slot}`;
}

/** The player id and slot number behind a player sheet storage id, or null for anything else (e.g. an Arbitrator slot). */
export function parsePlayerSlotId(storageId: string): { playerId: string; slot: number } | null {
  if (isGmSlotId(storageId)) return null;
  const m = /^(.*)::slot(\d+)$/.exec(storageId);
  return m ? { playerId: m[1], slot: Number(m[2]) } : { playerId: storageId, slot: 1 };
}

/** Sheets stored by the Worker (see gmStore.ts) instead of room metadata: the Arbitrator's slots and players' slot 2. */
export function isServerSheetId(storageId: string): boolean {
  return /::(gmSlot|slot)\d+$/.test(storageId);
}

function gmActiveSlotKey(gmPlayerId: string): string {
  return `${GM_ACTIVE_SLOT_PREFIX}${gmPlayerId}`;
}

export async function loadGmActiveSlot(gmPlayerId: string): Promise<number> {
  const metadata = await OBR.room.getMetadata();
  const raw = Number(metadata[gmActiveSlotKey(gmPlayerId)]);
  return raw >= 1 && raw <= GM_SLOT_COUNT ? raw : 1;
}

export async function saveGmActiveSlot(gmPlayerId: string, slot: number): Promise<void> {
  await OBR.room.setMetadata({ [gmActiveSlotKey(gmPlayerId)]: slot });
}

function readPlayerActiveSlot(metadata: Record<string, unknown>, playerId: string): number {
  const raw = Number(metadata[`${PLAYER_ACTIVE_SLOT_PREFIX}${playerId}`]);
  return raw >= 1 && raw <= PLAYER_SLOT_COUNT ? raw : 1;
}

export async function loadPlayerActiveSlot(playerId: string): Promise<number> {
  return readPlayerActiveSlot(await OBR.room.getMetadata(), playerId);
}

/** Written on every slot switch. Its presence also tells the Arbitrator this player has a slot 2 to fetch. */
export async function savePlayerActiveSlot(playerId: string, slot: number): Promise<void> {
  await OBR.room.setMetadata({ [`${PLAYER_ACTIVE_SLOT_PREFIX}${playerId}`]: slot });
}

/** Ids of players who have switched slots at least once (so may have a slot 2 sheet). */
export function playersUsingSlots(metadata: Record<string, unknown>): string[] {
  return Object.keys(metadata)
    .filter((k) => k.startsWith(PLAYER_ACTIVE_SLOT_PREFIX) && metadata[k] !== undefined)
    .map((k) => k.slice(PLAYER_ACTIVE_SLOT_PREFIX.length));
}

export async function loadPlayersUsingSlots(): Promise<string[]> {
  return playersUsingSlots(await OBR.room.getMetadata());
}

/**
 * Slot 2 sheets aren't in room metadata, so nothing tells the Arbitrator's
 * Roster when one changes. After each save the player says so on this
 * channel (just the id; the Arbitrator then fetches the sheet itself).
 */
export async function broadcastSheetSaved(storageId: string): Promise<void> {
  await OBR.broadcast.sendMessage(SHEET_SAVED_CHANNEL, { storageId }, { destination: "REMOTE" });
}

export function onSheetSaved(callback: (storageId: string) => void) {
  return OBR.broadcast.onMessage(SHEET_SAVED_CHANNEL, (event) => {
    const id = (event.data as { storageId?: unknown } | undefined)?.storageId;
    if (typeof id === "string") callback(id);
  });
}

// Verbose, always-on diagnostic logging for the sheet save/load pipeline.
// Left in deliberately (not stripped for production) so a real repro of the
// data-loss bug can be captured straight from the browser console.
function logSheet(...args: unknown[]) {
  console.log("[VoidBorn/sheet]", new Date().toISOString(), ...args);
}

function summarize(sheet: CharacterSheet): Record<string, unknown> {
  return {
    name: sheet.name,
    updatedAt: sheet.updatedAt,
    weapons: sheet.weapons.length,
    abilities: sheet.abilities.length,
    wargear: sheet.wargear.length,
    inventory: sheet.inventory.length,
  };
}

/**
 * Merges stored data over sheet defaults and migrates older shapes:
 * - `abilities` used to be a single free-text string; now it's a list.
 * - `wargear` and `handle` are newly added fields.
 */
export function migrateSheet(stored: unknown): CharacterSheet {
  // Sheets in room metadata are stored packed (defaults and catalog
  // descriptions stripped - see sheetCodec.ts); restore them first. No-op
  // for full-size sheets from older versions, JSON imports, etc.
  stored = hydrateStoredSheet(stored);
  const base = emptySheet();
  if (!stored || typeof stored !== "object") return base;

  const merged = { ...base, ...(stored as Partial<CharacterSheet>) } as CharacterSheet;
  merged.updatedAt = typeof (stored as any).updatedAt === "number" ? (stored as any).updatedAt : 0;
  const rawAbilities = (stored as any).abilities;

  if (typeof rawAbilities === "string") {
    merged.abilities = rawAbilities.trim()
      ? [{ id: makeId("ab"), name: "Abilities", description: rawAbilities, effects: emptyAbilityEffects() }]
      : [];
  } else if (!Array.isArray(merged.abilities)) {
    merged.abilities = [];
  } else {
    // Backfill effects on abilities saved before the effects engine existed.
    merged.abilities = merged.abilities.map((a) => ({ ...a, effects: a.effects ?? emptyAbilityEffects() }));
  }

  if (!Array.isArray(merged.wargear)) {
    merged.wargear = [];
  } else {
    // Backfill equip/effects fields on wargear saved before those existed.
    merged.wargear = merged.wargear.map((w) => ({
      ...w,
      equipped: (w as any).equipped ?? false,
      effects: { ...emptyWargearEffects(), ...((w as any).effects ?? {}) },
    }));
  }

  if (!Array.isArray(merged.inventory)) merged.inventory = [];

  // SAV used to be a manually-typed base stat like the other attributes.
  // It's now purely computed from equipped armor/field/shield (plus the
  // rare ability), so any pre-existing value is discarded unless the sheet
  // already has an explicit override flag set to true (i.e. was saved by
  // this version of the app with the Arbitrator intentionally overriding it).
  if ((stored as any).savOverride !== true) {
    merged.savOverride = false;
    merged.sav = 0;
  }

  if (!Array.isArray(merged.weapons)) {
    merged.weapons = [];
  } else {
    // Backfill per-weapon Effects fields added after weapons could already be saved.
    merged.weapons = merged.weapons.map((w) => ({
      ...w,
      atkBonus: w.atkBonus ?? 0,
      hitBonus: w.hitBonus ?? 0,
      dmgBonus: w.dmgBonus ?? 0,
      extraDmgDicePerHit: w.extraDmgDicePerHit ?? 0,
    }));
  }

  return merged;
}

/**
 * Warns (console always, native notification once per session) when the
 * combined room metadata is approaching Owlbear's ~16kB total cap. Purely
 * advisory - it doesn't block or alter the save - so the party can trim
 * sheet content (long ability/wargear descriptions are the biggest lever)
 * before a write actually starts failing or getting truncated.
 */
function checkRoomMetadataSize(metadata: Record<string, unknown>): void {
  const totalBytes = totalRoomBytes(metadata);
  if (totalBytes <= ROOM_METADATA_WARN_BYTES) return;
  logSheet(
    `saveSheet: WARNING - combined room metadata is ~${totalBytes} bytes, approaching Owlbear's ~16kB room metadata cap.`
  );
  if (!sizeWarningShownThisSession) {
    sizeWarningShownThisSession = true;
    showNativeNotification(
      "This room's saved data (sheets, log, tokens) is getting close to Owlbear's storage limit. Trimming long ability/wargear descriptions can help.",
      "WARNING"
    );
  }
}

export async function getRole(): Promise<"GM" | "PLAYER"> {
  return OBR.player.getRole();
}

export async function getPlayerName(): Promise<string> {
  return OBR.player.getName();
}

export async function getPlayerId(): Promise<string> {
  return OBR.player.getId();
}

/**
 * Sheets now live in ROOM metadata (one key per player id), NOT player
 * metadata. A real-world repro proved player metadata writes can report
 * success and even verify via an immediate read-back, yet still be gone
 * after a plain page reload - almost certainly because that verification
 * was only ever checking a local/optimistic echo, not a confirmed round
 * trip to Owlbear's backend. Room metadata is what the Log and Token Pool
 * already use, and neither of those has ever been reported to lose data,
 * so this mirrors that proven-reliable path. Trade-off: room metadata has a
 * documented 16kB TOTAL cap shared by the log, the token pool, and every
 * party member's sheet combined - worth keeping an eye on for a large party
 * with heavily-loaded characters.
 */
export async function loadSheet(playerId: string, checkLegacy = true): Promise<CharacterSheet> {
  if (isServerSheetId(playerId)) return loadGmSlotSheet(playerId);
  logSheet("loadSheet: calling OBR.room.getMetadata()...");
  const metadata = await OBR.room.getMetadata();
  const raw = metadata[sheetKey(playerId)];
  logSheet("loadSheet: raw metadata for key", sheetKey(playerId), "=", raw);
  if (raw !== undefined) {
    const result = migrateSheet(raw);
    logSheet("loadSheet: resolved to", summarize(result));
    return result;
  }

  if (!checkLegacy) {
    // Used for the Arbitrator's slot-2/3/4 virtual ids: they never had
    // legacy player-metadata data of their own, and the legacy key isn't
    // per-slot, so falling through to it here would incorrectly carry the
    // Arbitrator's old personal sheet into every empty slot.
    logSheet("loadSheet: nothing in room metadata, skipping legacy check for this id - starting fresh");
    return emptySheet();
  }

  // Nothing in the new room-metadata location yet - check the OLD
  // player-metadata location in case this player has legacy data there from
  // before the storage migration, so it isn't orphaned by the transition.
  logSheet("loadSheet: nothing in room metadata, checking legacy player metadata...");
  try {
    const playerMetadata = await OBR.player.getMetadata();
    const legacyRaw = playerMetadata[LEGACY_SHEET_KEY];
    if (legacyRaw !== undefined) {
      const migrated = migrateSheet(legacyRaw);
      logSheet("loadSheet: found legacy player-metadata sheet, carrying it forward", summarize(migrated));
      // Best-effort forward-migration write; if it fails, the same legacy
      // data is still there to find again on the next load.
      saveSheet(playerId, migrated).catch((err) =>
        logSheet("loadSheet: forward-migration save failed (will retry on next load)", err)
      );
      return migrated;
    }
  } catch (err) {
    logSheet("loadSheet: checking legacy player metadata threw (non-fatal)", err);
  }
  logSheet("loadSheet: no legacy data either - starting fresh");
  return emptySheet();
}

/**
 * Saves the sheet, then reads it back to confirm the write landed before
 * resolving. IMPORTANT CAVEAT (found while diagnosing the sheet-wipe bug):
 * both `setMetadata` and this verification read-back only round-trip to the
 * local Owlbear host tab's in-memory state (confirmed from the SDK's own
 * message-bus source - see `RoomApi`/`MessageBus`), not to Owlbear's backend
 * or other clients. So this can report a verified success 3/3 times and the
 * write can still fail to durably sync (dropped connection, backgrounded
 * tab, etc.), surfacing later as a stale-but-not-blank sheet on reload. That
 * failure mode is why `loadSheet`'s caller (main.ts) no longer trusts room
 * metadata unconditionally - it reconciles against the local backup's
 * `updatedAt` and takes whichever is actually newer. This retry/verify loop
 * is still useful for catching genuine same-tab rejections, just not relied
 * on as the sole safety net anymore.
 */
export async function saveSheet(playerId: string, sheet: CharacterSheet): Promise<CharacterSheet> {
  if (isServerSheetId(playerId)) return saveGmSlotSheet(playerId, sheet);
  const stamped: CharacterSheet = { ...sheet, updatedAt: Date.now() };
  // What actually goes into room metadata - see sheetCodec.ts.
  const packed = packSheet(stamped);
  const key = sheetKey(playerId);
  logSheet("saveSheet: attempting to save", summarize(stamped), `(${byteSize(packed)} bytes packed)`);
  const MAX_ATTEMPTS = 3;
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await OBR.room.setMetadata({ [key]: packed });
      logSheet(`saveSheet: attempt ${attempt} - setMetadata resolved, verifying...`);
      const confirmed = await OBR.room.getMetadata();
      const confirmedSheet = confirmed[key];
      if (JSON.stringify(confirmedSheet) === JSON.stringify(packed)) {
        logSheet(`saveSheet: attempt ${attempt} - verified OK`, summarize(stamped));
        checkRoomMetadataSize(confirmed);
        return stamped;
      }
      logSheet(
        `saveSheet: attempt ${attempt} - VERIFY MISMATCH. Sent:`,
        summarize(stamped),
        "Read back:",
        confirmedSheet
      );
      lastError = new Error("Save did not verify: metadata read back after saving does not match what was sent.");
    } catch (err) {
      logSheet(`saveSheet: attempt ${attempt} - threw`, err);
      lastError = err;
    }
    if (attempt < MAX_ATTEMPTS) {
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
  console.error("obr.saveSheet: failed after retries", lastError);
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * NOTE: OBR.room.onMetadataChange fires on ANY change to room metadata -
 * the Log, the Token Pool, or any player's sheet, not just this player's
 * own. The caller is responsible for ignoring stale snapshots (compare
 * `sheet.updatedAt`) so an unrelated event can't silently revert a more
 * recent local edit that just hasn't finished round-tripping yet.
 */
export function onSheetChange(playerId: string, callback: (sheet: CharacterSheet) => void) {
  // Server-stored slots aren't in room metadata, so there's nothing to watch.
  if (isServerSheetId(playerId)) return () => {};
  const key = sheetKey(playerId);
  return OBR.room.onMetadataChange((metadata) => {
    const raw = metadata[key];
    if (raw === undefined) return;
    const updated = migrateSheet(raw);
    logSheet("onSheetChange fired, metadata =", summarize(updated));
    callback(updated);
  });
}

/** Fires on ANY room metadata change - used to refresh the GM Roster live as players edit their sheets, since sheets now live in room metadata rather than embedded directly in the player object. */
export function onRoomMetadataChange(callback: () => void) {
  return OBR.room.onMetadataChange(() => callback());
}

// ---- Shared roll log ------------------------------------------------------
//
// Stored by the Worker (/api/log, one row per roll), not in room metadata:
// appends from two players rolling at once can't overwrite each other, and
// the log no longer uses room space that player sheets need. Every roll is
// also broadcast on ROLL_CHANNEL (with the whole entry), which is how open
// popovers add it to their log and how the background page shows the
// notification - so the server is only read when a popover opens.

const LOG_ENDPOINT = "/api/log";
export const LOG_SHOWN = 100;

async function logRequest(method: string, body?: unknown, query = ""): Promise<any> {
  const res = await fetch(`${LOG_ENDPOINT}${query}`, {
    method,
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? `Log server error (HTTP ${res.status})`);
  return data;
}

/**
 * Loads the room's log. The first time a room loads under v1.4 its old
 * room-metadata log is copied to the server (ids make this safe to repeat)
 * and removed from room metadata.
 */
export async function loadLog(): Promise<RollLogEntry[]> {
  const roomId = OBR.room.id;
  const metadata = await OBR.room.getMetadata();
  const legacy = metadata[LOG_KEY] as RollLogEntry[] | undefined;
  if (Array.isArray(legacy)) {
    try {
      if (legacy.length > 0) await logRequest("POST", { room: roomId, entries: legacy.slice(-50) });
      await OBR.room.setMetadata({ [LOG_KEY]: undefined });
    } catch (err) {
      console.error("[VoidBorn/obr] Moving the old room log to the server failed (will retry next load):", err);
    }
  }
  const data = await logRequest("GET", undefined, `?room=${encodeURIComponent(roomId)}`);
  return (data.entries ?? []) as RollLogEntry[];
}

/** Saves a roll to the server log. Throws on failure (the caller reports it). */
export async function saveLogEntry(entry: RollLogEntry): Promise<void> {
  await logRequest("POST", { room: OBR.room.id, entry });
}

export async function clearLog(): Promise<void> {
  await logRequest("DELETE", undefined, `?room=${encodeURIComponent(OBR.room.id)}`);
  await OBR.broadcast.sendMessage(ROLL_CHANNEL, { kind: "log-cleared" } satisfies RollChannelMessage, {
    destination: "ALL",
  });
}

/** Adds an entry to a log array: no duplicates (by id), oldest first, at most LOG_SHOWN. */
export function mergeLogEntry(log: RollLogEntry[], entry: RollLogEntry): RollLogEntry[] {
  if (log.some((e) => e.id === entry.id)) return log;
  return [...log, entry].sort((a, b) => a.timestamp - b.timestamp).slice(-LOG_SHOWN);
}

// ---- Luck & Chaos token pool (shared, room-wide, persists indefinitely) --

export async function loadTokenPool(): Promise<TokenPool> {
  const metadata = await OBR.room.getMetadata();
  const stored = metadata[TOKEN_POOL_KEY] as TokenPool | undefined;
  return stored ?? defaultTokenPool();
}

/**
 * Index of a token of `type` in the pool as it is right now, preferring
 * `preferred` (the one that was tapped). Tokens of one type are
 * interchangeable, but the pool can change between the tap and the write
 * (someone else spends or burns one), so the index alone can't be trusted
 * to still point at the right type (B8). -1 if none of that type is left.
 */
function tokenIndexOfType(tokens: TokenType[], type: TokenType, preferred = -1): number {
  if (tokens[preferred] === type) return preferred;
  return tokens.indexOf(type);
}

/**
 * Flips one token: Luck -> Chaos when a player spends it, Chaos -> Luck when
 * the Arbitrator spends it. Returns false if there was no token of the
 * `from` type left to flip.
 */
export async function flipToken(preferredIndex: number, from: TokenType, to: TokenType): Promise<boolean> {
  const current = await loadTokenPool();
  const index = tokenIndexOfType(current.tokens, from, preferredIndex);
  if (index < 0) return false;
  const next: TokenPool = {
    tokens: current.tokens.map((t, i) => (i === index ? to : t)),
  };
  await OBR.room.setMetadata({ [TOKEN_POOL_KEY]: next });
  return true;
}

/**
 * Permanently removes one token of the tapped type from the pool (a
 * character's death). Returns the type burned so it can be logged, or null
 * if none of that type is left (e.g. someone else spent or burned it first).
 */
export async function burnToken(preferredIndex: number, type: TokenType): Promise<TokenType | null> {
  const current = await loadTokenPool();
  const index = tokenIndexOfType(current.tokens, type, preferredIndex);
  if (index < 0) return null;
  const burned = current.tokens[index];
  const next: TokenPool = {
    tokens: current.tokens.filter((_, i) => i !== index),
  };
  await OBR.room.setMetadata({ [TOKEN_POOL_KEY]: next });
  return burned;
}

/** Arbitrator-only: adds a Luck token back into the pool, capped at MAX_TOKENS. */
export async function grantLuckToken(): Promise<boolean> {
  const current = await loadTokenPool();
  if (current.tokens.length >= MAX_TOKENS) return false;
  const next: TokenPool = { tokens: [...current.tokens, "luck"] };
  await OBR.room.setMetadata({ [TOKEN_POOL_KEY]: next });
  return true;
}

export function onTokenPoolChange(callback: (pool: TokenPool) => void) {
  return OBR.room.onMetadataChange((metadata) => {
    const stored = metadata[TOKEN_POOL_KEY] as TokenPool | undefined;
    callback(stored ?? defaultTokenPool());
  });
}

export interface PartyMember {
  id: string;
  connectionId: string;
  name: string;
  color: string;
  role: "GM" | "PLAYER";
  sheet: CharacterSheet | null; // slot 1; null if this player has no Void Born sheet data yet
  /** Slot 2, filled in by main.ts from the Worker (null if unused). */
  slot2: CharacterSheet | null;
  /** The slot the player has open (1 or 2). */
  activeSlot: number;
}

function toPartyMember(p: Player, roomMetadata: Record<string, unknown>): PartyMember {
  const raw = roomMetadata[sheetKey(p.id)];
  return {
    id: p.id,
    connectionId: p.connectionId,
    name: p.name,
    color: p.color,
    role: p.role,
    sheet: raw !== undefined ? migrateSheet(raw) : null,
    slot2: null,
    activeSlot: readPlayerActiveSlot(roomMetadata, p.id),
  };
}

/** Reads every connected player's sheet out of shared room metadata. */
export async function getPartySheets(): Promise<PartyMember[]> {
  const [players, roomMetadata] = await Promise.all([OBR.party.getPlayers(), OBR.room.getMetadata()]);
  return players.map((p) => toPartyMember(p, roomMetadata));
}

/** Fires when party membership changes (someone joins/leaves) - not on sheet edits; pair with onRoomMetadataChange for that. */
export function onPartyChange(callback: (members: PartyMember[]) => void) {
  return OBR.party.onChange(async (players) => {
    const roomMetadata = await OBR.room.getMetadata();
    callback(players.map((p) => toPartyMember(p, roomMetadata)));
  });
}

/**
 * Messages on the roll channel. Every roll goes to everyone in the room
 * (including the roller): the background page shows it as a notification,
 * and open popovers add it to their log.
 */
export type RollChannelMessage = { kind: "roll"; entry: RollLogEntry } | { kind: "log-cleared" };

export async function broadcastRoll(entry: RollLogEntry): Promise<void> {
  await OBR.broadcast.sendMessage(ROLL_CHANNEL, { kind: "roll", entry } satisfies RollChannelMessage, {
    destination: "ALL",
  });
}

export function onRollChannel(callback: (message: RollChannelMessage) => void) {
  return OBR.broadcast.onMessage(ROLL_CHANNEL, (event) => {
    const data = event.data as RollChannelMessage | undefined;
    if (data && (data.kind === "roll" || data.kind === "log-cleared")) callback(data);
  });
}

/**
 * Shows a native Owlbear Rodeo notification, rendered by Owlbear's own UI
 * (not our iframe), so it appears over the main room view rather than inside
 * our popover. Roll notifications come from the background page
 * (background.ts), which runs for everyone whether or not the popover is open.
 */
export function showNativeNotification(
  message: string,
  variant: "DEFAULT" | "SUCCESS" | "WARNING" | "ERROR" = "DEFAULT"
): void {
  OBR.notification.show(message, variant);
}

// ---- Arbitrator slot sheets (stored by the Worker, not room metadata) ----

/**
 * Loads an Arbitrator slot sheet from the Worker. Also carries forward any
 * copy of that slot still sitting in room metadata from v1.1 (keeping
 * whichever is newer) and then deletes it from the room, which is what
 * frees the space those sheets were taking up. The room copy is only
 * removed after the Worker has accepted it.
 *
 * If the Worker can't be reached this returns a blank sheet; main.ts then
 * falls back to this browser's local backup of the slot (it treats a blank
 * load exactly like any other blank load).
 */
async function loadGmSlotSheet(storageId: string): Promise<CharacterSheet> {
  const roomId = OBR.room.id;
  let remote: CharacterSheet | null;
  try {
    const raw = await fetchGmSheet(roomId, storageId);
    remote = raw === null ? null : migrateSheet(raw);
    logSheet("loadGmSlotSheet: fetched", storageId, remote ? summarize(remote) : "(none saved yet)");
  } catch (err) {
    console.error("[VoidBorn/gm] Couldn't load Arbitrator slot from the sheet server:", err);
    notifyThrottled("Couldn't reach the Void Born sheet server - showing this browser's saved copy of your slot if it has one.", "WARNING");
    return emptySheet();
  }

  try {
    const metadata = await OBR.room.getMetadata();
    const roomRaw = metadata[sheetKey(storageId)];
    if (roomRaw !== undefined) {
      const roomCopy = migrateSheet(roomRaw);
      if (!remote || roomCopy.updatedAt > remote.updatedAt) {
        logSheet("loadGmSlotSheet: moving room-metadata copy to the sheet server", summarize(roomCopy));
        const result = await putGmSheet(roomId, storageId, roomCopy);
        remote = result.stale ? migrateSheet(result.sheet) : roomCopy;
      }
      await OBR.room.setMetadata({ [sheetKey(storageId)]: undefined });
      logSheet("loadGmSlotSheet: removed room-metadata copy of", storageId);
    }
  } catch (err) {
    // Non-fatal: the room copy stays put and this is retried on next load.
    console.error("[VoidBorn/gm] Moving Arbitrator slot out of room metadata failed (will retry next load):", err);
  }

  return remote ?? emptySheet();
}

async function saveGmSlotSheet(storageId: string, sheet: CharacterSheet): Promise<CharacterSheet> {
  const stamped: CharacterSheet = { ...sheet, updatedAt: Date.now() };
  const roomId = OBR.room.id;
  const MAX_ATTEMPTS = 3;
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const result = await putGmSheet(roomId, storageId, stamped);
      if (result.stale) throw new StaleSheetError(migrateSheet(result.sheet));
      logSheet(`saveGmSlotSheet: attempt ${attempt} - saved`, storageId, summarize(stamped));
      return stamped;
    } catch (err) {
      if (err instanceof StaleSheetError) throw err;
      logSheet(`saveGmSlotSheet: attempt ${attempt} - failed`, err);
      lastError = err;
    }
    if (attempt < MAX_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

// ---- Sessions (outbreak + weather) ------------------------------------------
//
// The Arbitrator writes the session record; each player writes their own
// coin-flip key (the Arbitrator may also write one for an absent player, or
// to mark a cure). Sheets are never modified: the -1 is applied on the fly
// from these records (see setConditionModifiers in combat.ts).

function readSession(metadata: Record<string, unknown>): SessionState {
  return { ...defaultSessionState(), ...((metadata[SESSION_KEY] as Partial<SessionState> | undefined) ?? {}) };
}

function readDiseaseFlips(metadata: Record<string, unknown>): Record<string, DiseaseFlip> {
  const flips: Record<string, DiseaseFlip> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (key.startsWith(DISEASE_PREFIX) && value) flips[key.slice(DISEASE_PREFIX.length)] = value as DiseaseFlip;
  }
  return flips;
}

export interface SessionSnapshot {
  session: SessionState;
  /** Coin flips by character (sheet storage id: the player id for slot 1, "<id>::slot2" for slot 2). Flips from an earlier session are dropped. */
  flips: Record<string, DiseaseFlip>;
}

function readSessionSnapshot(metadata: Record<string, unknown>): SessionSnapshot {
  const session = readSession(metadata);
  const flips = readDiseaseFlips(metadata);
  for (const [id, flip] of Object.entries(flips)) {
    if (flip.sessionId !== session.active?.id) delete flips[id];
  }
  return { session, flips };
}

export async function loadSessionSnapshot(): Promise<SessionSnapshot> {
  return readSessionSnapshot(await OBR.room.getMetadata());
}

/** Fires on every room metadata change; callers compare snapshots to skip unrelated changes. */
export function onSessionChange(callback: (snapshot: SessionSnapshot) => void) {
  return OBR.room.onMetadataChange((metadata) => callback(readSessionSnapshot(metadata)));
}

export async function saveSession(session: SessionState): Promise<void> {
  await OBR.room.setMetadata({ [SESSION_KEY]: session });
}

/** Writes one character's coin flip, or removes it (undefined). */
export async function saveDiseaseFlip(characterId: string, flip: DiseaseFlip | undefined): Promise<void> {
  await OBR.room.setMetadata({ [DISEASE_PREFIX + characterId]: flip });
}

/** Saves the session record and removes every coin flip, in one write (Begin/End Session). */
export async function saveSessionAndClearFlips(session: SessionState): Promise<void> {
  const metadata = await OBR.room.getMetadata();
  const update: Record<string, unknown> = { [SESSION_KEY]: session };
  for (const key of Object.keys(metadata)) if (key.startsWith(DISEASE_PREFIX)) update[key] = undefined;
  await OBR.room.setMetadata(update);
}

export interface SessionPlayer {
  /** The character's sheet storage id; also its disease flip key. */
  characterId: string;
  playerId: string;
  /** 1 or 2: which of the player's slots this character is in. */
  slot: number;
  /** Owlbear name if connected, otherwise blank. */
  playerName: string;
  characterName: string;
  connected: boolean;
}

/**
 * Every character that can catch the outbreak: each player's slot 1 sheet in
 * this room, connected or not (so the Arbitrator can flip for someone who's
 * absent), each player's slot 2 sheet that isn't blank (`slot2Sheets`, from
 * the Worker, by player id), and connected players who haven't made a sheet
 * yet. A character that already flipped this session is always listed. The
 * Arbitrator (and their NPC slots) are left out.
 */
export async function getSessionPlayers(
  slot2Sheets: Map<string, CharacterSheet | null> = new Map(),
  flips: Record<string, DiseaseFlip> = {}
): Promise<SessionPlayer[]> {
  const [players, metadata, selfId] = await Promise.all([OBR.party.getPlayers(), OBR.room.getMetadata(), OBR.player.getId()]);
  const connected = new Map(players.map((p) => [p.id, p]));
  const result = new Map<string, SessionPlayer>();
  const add = (playerId: string, slot: number, characterName: string) => {
    if (playerId === selfId || connected.get(playerId)?.role === "GM") return;
    const characterId = playerSlotStorageId(playerId, slot);
    result.set(characterId, {
      characterId,
      playerId,
      slot,
      playerName: connected.get(playerId)?.name ?? "",
      characterName,
      connected: connected.has(playerId),
    });
  };
  for (const [key, raw] of Object.entries(metadata)) {
    if (!key.startsWith(SHEET_PREFIX) || raw === undefined) continue;
    const id = key.slice(SHEET_PREFIX.length);
    if (isServerSheetId(id)) continue;
    add(id, 1, migrateSheet(raw).name);
  }
  for (const [playerId, slot2] of slot2Sheets) {
    const flipped = !!flips[playerSlotStorageId(playerId, 2)];
    if (slot2 || flipped) add(playerId, 2, slot2?.name ?? "");
  }
  for (const p of players) {
    if (p.role === "GM" || result.has(p.id)) continue;
    add(p.id, 1, "");
  }
  return [...result.values()].sort(
    (a, b) =>
      (a.playerName || a.characterName).localeCompare(b.playerName || b.characterName) ||
      a.playerId.localeCompare(b.playerId) ||
      a.slot - b.slot
  );
}
