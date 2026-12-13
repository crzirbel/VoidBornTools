import OBR from "@owlbear-rodeo/sdk";
import "./style.css";
import type { CharacterSheet, DiseaseFlip, RollLogEntry, Season, SessionState, TokenPool, TokenType } from "./types";
import { emptySheet, defaultTokenPool, defaultSessionState } from "./types";
import { renderSheet, cancelPendingSave, flushPendingSave, hasPendingSave, updateSpendableTokens } from "./ui/sheet";
import { renderTables } from "./ui/tables";
import { renderLog } from "./ui/log";
import { renderRoster } from "./ui/roster";
import { renderAbout } from "./ui/about";
import * as obr from "./obr";
import type { PartyMember, SessionPlayer, SessionSnapshot } from "./obr";
import { setConditionModifiers } from "./combat";
import {
  beginSession,
  conditionModsFor,
  cureLogEntry,
  flipForDisease,
  flipLogEntry,
  rerollWeather,
  sessionEndLogEntry,
  sessionStartLogEntry,
  weatherLogEntry,
} from "./session";
import { buildSessionCard, buildSessionPanel } from "./ui/session";
import { buildTokenSpendLogEntry, buildTokenBurnLogEntry, buildTokenGrantLogEntry } from "./dice";
import { backupSheetLocally, readLocalBackup, isSheetBlank } from "./localBackup";

type Tab = "sheet" | "tables" | "log" | "roster" | "about";

const MSG_SOURCE = "voidborn";
const isPopout = new URLSearchParams(location.search).get("popout") === "1";

let currentTab: Tab = "sheet";
let sheet: CharacterSheet = emptySheet();
let log: RollLogEntry[] = [];
let tokenPool: TokenPool = defaultTokenPool();
let partyMembers: PartyMember[] = [];
// Session (outbreak + weather): the Arbitrator's shared record, every
// player's coin flip for it, and (Arbitrator only) who can catch it.
let session: SessionState = defaultSessionState();
let sessionFlips: Record<string, DiseaseFlip> = {};
let sessionPlayers: SessionPlayer[] = [];
// Saves of this window's sheet that haven't finished yet (see onSheetChange).
let savesInFlight = 0;
let playerName = "Colonist";
let playerId = "";
let role: "GM" | "PLAYER" = "PLAYER";
let sheetLocked = true; // sheet starts locked (read/roll mode); Edit unlocks it
let popoutWindow: Window | null = null;
// Sheet slots: the Arbitrator has 4 (NPCs/enemies), each player has 2 (a
// second character). slotNames is a small local cache of each slot's sheet
// name for the slot-bar buttons - populated lazily so the initial render
// isn't blocked on extra loads.
let activeSlot = 1;
let slotNames: string[] = Array(obr.GM_SLOT_COUNT).fill("");
// Arbitrator only: each player's slot 2 sheet (stored by the Worker, so not
// in room metadata), by player id. null = no slot 2 character (unused or blank).
const slot2Sheets = new Map<string, CharacterSheet | null>();
let unsubscribeSheetChange: (() => void) | null = null;
// Set at load if the sheet from Owlbear looks blank AND a non-blank local
// backup exists - offers the player a one-click recovery instead of quietly
// accepting what might be data loss. Cleared once restored or dismissed.
// Tagged with the storage id it was found for, so it can never be restored
// into a different Arbitrator slot after a switch.
let recoveryBackup: { storageId: string; sheet: CharacterSheet; savedAt: number } | null = null;

// The Arbitrator role comes from Owlbear's SDK as "GM" - this only maps it
// to the game's own terminology for display; the underlying role value and
// every role === "GM" check elsewhere stays as-is.
function roleLabel(r: "GM" | "PLAYER"): string {
  return r === "GM" ? "Arbitrator" : "Player";
}

const app = document.getElementById("app")!;

// ---- Actions -----------------------------------------------------------
// When embedded in Owlbear, these call the real SDK. When popped out into a
// plain browser window (which has no Owlbear iframe connection), they relay
// the action back to the embedded window via postMessage instead.

// Each slot has its own storage id: the Arbitrator's are virtual ids (see
// obr.gmSlotStorageId); a player's slot 1 is their real player id, unchanged,
// and slot 2 a virtual one (see obr.playerSlotStorageId).
function sheetStorageId(): string {
  return role === "GM" ? obr.gmSlotStorageId(playerId, activeSlot) : obr.playerSlotStorageId(playerId, activeSlot);
}

function slotCount(): number {
  return role === "GM" ? obr.GM_SLOT_COUNT : obr.PLAYER_SLOT_COUNT;
}

// The pop-out is always opened from this same site, so messages in both
// directions are addressed to (and only accepted from) our own origin rather
// than "*" - any other page that gets hold of either window can neither read
// the sheet state nor drive saves, rolls or token actions.
function postToOpener(message: Record<string, unknown>) {
  window.opener?.postMessage({ source: MSG_SOURCE, ...message }, location.origin);
}

function postToPopout(message: Record<string, unknown>) {
  if (popoutWindow && !popoutWindow.closed) {
    popoutWindow.postMessage({ source: MSG_SOURCE, ...message }, location.origin);
  }
}

function syncPopout() {
  postToPopout({
    kind: "state",
    role,
    playerName,
    playerId,
    sheet,
    log,
    tokenPool,
    partyMembers,
    activeSlot,
    slotNames,
    session,
    sessionFlips,
    sessionPlayers,
  });
}

async function saveSheet(updated: CharacterSheet) {
  sheet = updated;
  if (isPopout) {
    postToOpener({ kind: "save-sheet", sheet: updated });
    return;
  }
  // Captured before any await: an Arbitrator slot save can still be in
  // flight after a slot switch, and its result must land on the slot it was
  // made in - never on whichever slot is showing by the time it finishes.
  const storageId = sheetStorageId();
  const slot = activeSlot;
  const stillShowing = () => sheetStorageId() === storageId;
  savesInFlight += 1;
  try {
    const saved = await obr.saveSheet(storageId, updated);
    // Keep the same object (the sheet tab's inputs hold a reference to it)
    // and just take the save's timestamp, rather than swapping in a copy.
    updated.updatedAt = saved.updatedAt;
    backupSheetLocally(storageId, updated);
    slotNames[slot - 1] = updated.name;
    refreshSlotCaptions();
    syncPopout();
    // A player's slot 2 isn't in room metadata, so tell the Arbitrator's
    // Roster it changed (it fetches the sheet itself).
    if (role === "PLAYER" && obr.isServerSheetId(storageId)) {
      obr.broadcastSheetSaved(storageId).catch((err) =>
        console.error("[VoidBorn/main] Slot 2 change broadcast failed (non-fatal):", err)
      );
    }
  } catch (err) {
    if (err instanceof obr.StaleSheetError) {
      // Arbitrator slot edited from another tab/device more recently than
      // this one - take that copy rather than overwrite it.
      backupSheetLocally(storageId, err.newer);
      slotNames[slot - 1] = err.newer.name;
      if (!stillShowing()) return;
      cancelPendingSave();
      sheet = err.newer;
      obr.showNativeNotification("This slot was changed from another window or device - loaded the newer copy.", "WARNING");
      render();
      syncPopout();
      return;
    }
    // The local backup still gets this edit, so it isn't lost even when
    // the real save failed; loadAndReconcileSheet picks it up next load.
    backupSheetLocally(storageId, updated);
    if (obr.isServerSheetId(storageId)) {
      console.error("Failed to save slot sheet to the sheet server:", err);
      obr.showNativeNotification(
        "Your slot sheet failed to save to the sheet server. This browser kept a copy - check your connection, or export a JSON backup now.",
        "ERROR"
      );
    } else {
      await obr.reportRoomWriteFailure("your sheet", err);
    }
  } finally {
    savesInFlight -= 1;
  }
}

// Importing replaces every field on the sheet, so (unlike normal typing
// saves) this needs an immediate full re-render to show the new values.
// cancelPendingSave() is critical here: without it, a debounce timer left
// over from an edit made just before the import can fire up to 300ms later
// and silently overwrite the freshly-imported sheet with the stale one.
async function importSheet(updated: CharacterSheet) {
  cancelPendingSave();
  await saveSheet(updated);
  render();
}

async function handleRoll(entry: RollLogEntry) {
  if (isPopout) {
    postToOpener({ kind: "roll", entry });
    return;
  }
  // Show it in this window's log right away, then tell the room (every
  // open popover adds it to its log; every player's background page shows
  // the notification) and save it to the server log. The broadcast and the
  // save are independent, so a failed save never hides the roll.
  log = obr.mergeLogEntry(log, entry);
  if (currentTab === "log") render();
  syncPopout();
  try {
    await obr.broadcastRoll(entry);
  } catch (err) {
    console.error("[VoidBorn/main] Roll broadcast failed:", err);
  }
  try {
    await obr.saveLogEntry(entry);
  } catch (err) {
    console.error("[VoidBorn/main] Saving the roll to the log failed:", err);
    obr.showNativeNotification("That roll couldn't be saved to the Log (it was still shown to everyone).", "WARNING");
  }
}

async function clearLog() {
  if (isPopout) {
    postToOpener({ kind: "clear-log" });
    return;
  }
  try {
    await obr.clearLog();
  } catch (err) {
    console.error("[VoidBorn/main] Clearing the log failed:", err);
    obr.showNativeNotification("The Log couldn't be cleared. Check your connection and try again.", "ERROR");
  }
}

/**
 * Spends one token: a player spends Luck (it becomes Chaos), the Arbitrator
 * spends Chaos (it becomes Luck). Returns whether a token was spent.
 */
// Pop-out token spends wait for the embedded window's answer, so a roll in
// the pop-out only gets its extra die if a token really was flipped.
const pendingFlips = new Map<string, (ok: boolean) => void>();
let flipRequestCount = 0;

async function spendToken(type: TokenType, index = -1, logIt = true): Promise<boolean> {
  if (isPopout) {
    const reqId = `flip-${++flipRequestCount}`;
    return new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => {
        pendingFlips.delete(reqId);
        resolve(false);
      }, 5000);
      pendingFlips.set(reqId, (ok) => {
        window.clearTimeout(timer);
        resolve(ok);
      });
      postToOpener({ kind: "flip-token", index, from: type, logIt, reqId });
    });
  }
  let spent: boolean;
  try {
    spent = await obr.flipToken(index, type, type === "luck" ? "chaos" : "luck");
  } catch (err) {
    await obr.reportRoomWriteFailure("the token flip", err);
    return false;
  }
  if (!spent) {
    obr.showNativeNotification(`No ${type === "luck" ? "Luck" : "Chaos"} tokens left to spend.`, "WARNING");
    return false;
  }
  if (logIt) await handleRoll(buildTokenSpendLogEntry(playerName, type));
  return true;
}

const handleSpendLuck = (index: number) => spendToken("luck", index);
const handleSpendChaos = (index: number) => spendToken("chaos", index);

async function handleBurnToken(index: number, type: TokenType) {
  if (isPopout) {
    postToOpener({ kind: "burn-token", index, type });
    return;
  }
  let burned: Awaited<ReturnType<typeof obr.burnToken>>;
  try {
    burned = await obr.burnToken(index, type);
  } catch (err) {
    await obr.reportRoomWriteFailure("the burned token", err);
    return;
  }
  if (burned) await handleRoll(buildTokenBurnLogEntry(playerName, burned));
}

async function handleGrantToken() {
  if (isPopout) {
    postToOpener({ kind: "grant-token" });
    return;
  }
  let granted: boolean;
  try {
    granted = await obr.grantLuckToken();
  } catch (err) {
    await obr.reportRoomWriteFailure("the granted token", err);
    return;
  }
  if (granted) await handleRoll(buildTokenGrantLogEntry(playerName));
}

function openPopout() {
  if (popoutWindow && !popoutWindow.closed) {
    popoutWindow.focus();
    return;
  }
  popoutWindow = window.open(
    `${location.pathname}?popout=1`,
    "voidborn-popout",
    "width=600,height=880"
  );
  // Give the new window a moment to load before pushing state to it.
  setTimeout(syncPopout, 500);
}

// ---- Render --------------------------------------------------------------

function buildRecoveryBanner(backup: { storageId: string; sheet: CharacterSheet; savedAt: number }): HTMLElement {
  const banner = document.createElement("div");
  banner.className = "panel";
  banner.style.border = "2px solid var(--red-bright)";
  banner.style.marginBottom = "0.75rem";

  const title = document.createElement("div");
  title.style.fontFamily = "var(--font-heading)";
  title.style.fontSize = "0.85rem";
  title.style.textTransform = "uppercase";
  title.style.marginBottom = "0.3rem";
  title.textContent = "Possible sheet data loss detected";
  banner.appendChild(title);

  const body = document.createElement("div");
  body.style.fontSize = "0.8rem";
  body.style.marginBottom = "0.5rem";
  const when = new Date(backup.savedAt).toLocaleString();
  body.textContent = `The sheet loaded from Owlbear looks blank, but this browser has a local backup from ${when}. Restore it?`;
  banner.appendChild(body);

  const row = document.createElement("div");
  row.style.display = "flex";
  row.style.gap = "0.4rem";

  const restoreBtn = document.createElement("button");
  restoreBtn.className = "btn";
  restoreBtn.textContent = "Restore Local Backup";
  restoreBtn.addEventListener("click", async () => {
    recoveryBackup = null;
    if (backup.storageId !== sheetStorageId()) {
      render();
      return;
    }
    cancelPendingSave();
    const restored = backup.sheet;
    await saveSheet(restored);
    render();
  });
  row.appendChild(restoreBtn);

  const dismissBtn = document.createElement("button");
  dismissBtn.className = "btn secondary";
  dismissBtn.textContent = "Dismiss";
  dismissBtn.addEventListener("click", () => {
    recoveryBackup = null;
    render();
  });
  row.appendChild(dismissBtn);

  banner.appendChild(row);
  return banner;
}

function buildSlotBar(): HTMLElement {
  const bar = document.createElement("div");
  bar.className = "gm-slot-bar";
  for (let s = 1; s <= slotCount(); s++) {
    const btn = document.createElement("button");
    btn.className = `gm-slot-btn ${s === activeSlot ? "active" : ""}`;
    btn.dataset.slot = String(s);
    const num = document.createElement("div");
    num.className = "gm-slot-btn-num";
    num.textContent = String(s);
    btn.appendChild(num);
    setSlotCaption(btn, slotNames[s - 1]);
    btn.addEventListener("click", () => switchSlot(s));
    bar.appendChild(btn);
  }
  return bar;
}

function setSlotCaption(btn: HTMLElement, name: string) {
  let nameEl = btn.querySelector<HTMLElement>(".gm-slot-btn-name");
  if (name && !nameEl) {
    nameEl = document.createElement("div");
    nameEl.className = "gm-slot-btn-name";
    btn.appendChild(nameEl);
  }
  if (nameEl) nameEl.textContent = name;
  btn.title = name ? `Slot ${btn.dataset.slot}: ${name}` : `Slot ${btn.dataset.slot} (empty)`;
}

/** Updates the slot buttons' names in place (a rename while typing doesn't redraw the Sheet tab). */
function refreshSlotCaptions() {
  app.querySelectorAll<HTMLElement>(".gm-slot-btn").forEach((btn) => {
    setSlotCaption(btn, slotNames[Number(btn.dataset.slot) - 1] ?? "");
  });
}

function render() {
  app.innerHTML = "";

  const header = document.createElement("div");
  header.style.display = "flex";
  header.style.justifyContent = "space-between";
  header.style.alignItems = "baseline";
  const h1 = document.createElement("h1");
  h1.style.borderBottom = "none";
  h1.style.marginBottom = "0";
  h1.textContent = "Void Born";
  const badge = document.createElement("span");
  badge.className = "role-badge";
  badge.textContent = roleLabel(role);
  h1.appendChild(badge);
  header.appendChild(h1);

  // Header buttons: the rules reference page (opens on void-born.com in a new
  // tab) and, in the embedded popover, Pop Out.
  const headerBtns = document.createElement("div");
  headerBtns.style.display = "flex";
  headerBtns.style.gap = "0.35rem";
  const rulesBtn = document.createElement("button");
  rulesBtn.className = "btn secondary small";
  rulesBtn.textContent = "Rules";
  rulesBtn.title = "Open the rules reference in a new tab";
  rulesBtn.addEventListener("click", () => window.open(`${location.origin}/rules`, "_blank"));
  headerBtns.appendChild(rulesBtn);
  header.appendChild(headerBtns);

  if (!isPopout) {
    const popoutBtn = document.createElement("button");
    popoutBtn.className = "btn secondary small";
    popoutBtn.textContent = "Pop Out";
    popoutBtn.title = "Open the sheet in its own browser window";
    popoutBtn.addEventListener("click", openPopout);
    headerBtns.appendChild(popoutBtn);
  }

  const headerWrap = document.createElement("div");
  headerWrap.appendChild(header);
  headerWrap.style.borderBottom = "3px solid #000000";
  headerWrap.style.paddingBottom = "0.4rem";
  headerWrap.style.marginBottom = "0.75rem";
  app.appendChild(headerWrap);

  if (recoveryBackup && recoveryBackup.storageId === sheetStorageId()) {
    app.appendChild(buildRecoveryBanner(recoveryBackup));
  }

  const tabs = document.createElement("div");
  tabs.className = "tabs";
  const tabDefs: { id: Tab; label: string }[] = [
    { id: "sheet", label: "Sheet" },
    { id: "tables", label: "Tables" },
    { id: "log", label: "Log" },
  ];
  if (role === "GM") {
    tabDefs.push({ id: "roster", label: "Roster" });
  }
  tabDefs.push({ id: "about", label: "About" });
  for (const t of tabDefs) {
    const btn = document.createElement("button");
    btn.className = `tab-btn ${currentTab === t.id ? "active" : ""}`;
    btn.textContent = t.label;
    btn.addEventListener("click", () => {
      currentTab = t.id;
      render();
    });
    tabs.appendChild(btn);
  }
  app.appendChild(tabs);

  const content = document.createElement("div");
  app.appendChild(content);

  if (currentTab === "sheet") {
    renderSheet(
      content,
      sheet,
      playerName,
      sheetLocked,
      saveSheet,
      handleRoll,
      () => {
        sheetLocked = !sheetLocked;
        render();
      },
      importSheet,
      {
        // Players spend Luck; the Arbitrator's NPC sheets spend Chaos.
        spendType: role === "PLAYER" ? "luck" : "chaos",
        available: tokenPool.tokens.filter((t) => t === (role === "PLAYER" ? "luck" : "chaos")).length,
        spend: () => spendToken(role === "PLAYER" ? "luck" : "chaos"),
      }
    );
    // The slot bar (4 slots for the Arbitrator, 2 for a player) and a
    // player's session card. Must be inserted AFTER renderSheet runs:
    // renderSheet does container.innerHTML = "" as its first line (it owns
    // and fully redraws its container), which would silently wipe out
    // anything appended beforehand.
    if (role === "PLAYER") {
      const card = buildSessionCard({ session, flip: sessionFlips[sheetStorageId()], onFlip: handleFlipDisease });
      if (card) content.insertBefore(card, content.firstChild);
    }
    content.insertBefore(buildSlotBar(), content.firstChild);
  } else if (currentTab === "tables") {
    renderTables(content, sheet, playerName, handleRoll, {
      pool: tokenPool,
      role,
      onSpendLuck: handleSpendLuck,
      onSpendChaos: handleSpendChaos,
      onBurn: handleBurnToken,
      onGrant: handleGrantToken,
    });
    // Arbitrator's Session panel (begin/end, weather, everyone's flips).
    // Inserted after renderTables, which clears its container first.
    if (role === "GM") {
      content.insertBefore(
        buildSessionPanel({
          session,
          players: sessionPlayers,
          flips: sessionFlips,
          onSetSeason: handleSetSeason,
          onBegin: handleBeginSession,
          onEnd: handleEndSession,
          onRerollWeather: handleRerollWeather,
          onFlipFor: handleFlipFor,
          onSetCured: handleSetCured,
        }),
        content.firstChild
      );
    }
  } else if (currentTab === "log") {
    renderLog(content, log, role, clearLog);
  } else if (currentTab === "roster") {
    renderRoster(content, partyMembers, session, sessionFlips);
  } else if (currentTab === "about") {
    renderAbout(content);
  }
}

// ---- Session (outbreak + weather) ------------------------------------
//
// The Arbitrator rolls the session; each character flips for the disease
// (a player with two characters flips once per slot). Flips are keyed by the
// sheet's storage id, so slot 1 keeps the player-id key it always had. The
// -1 is never written into a sheet: applyConditionMods() turns the shared
// session record into a temporary modifier for the sheet on screen, so
// ending the session (or a cure, or switching slots) puts it back.

function applyConditionMods() {
  // Players only: the Arbitrator's sheets are NPC slots, which don't catch it.
  setConditionModifiers(role === "PLAYER" ? conditionModsFor(session, sessionFlips[sheetStorageId()]) : {});
}

function adoptSessionSnapshot(snapshot: SessionSnapshot): boolean {
  const changed =
    JSON.stringify(snapshot.session) !== JSON.stringify(session) ||
    JSON.stringify(snapshot.flips) !== JSON.stringify(sessionFlips);
  session = snapshot.session;
  sessionFlips = snapshot.flips;
  applyConditionMods();
  return changed;
}

/** Runs an Arbitrator session action (relayed to the embedded window from a pop-out). */
async function runSessionAction(what: string, action: () => Promise<void>) {
  try {
    await action();
  } catch (err) {
    await obr.reportRoomWriteFailure(what, err);
  }
}

async function handleFlipDisease() {
  if (isPopout) {
    postToOpener({ kind: "session-flip" });
    return;
  }
  await runSessionAction("your disease flip", async () => {
    // Captured before any await, so a slot switch mid-flip can't move it.
    const characterId = sheetStorageId();
    const characterName = sheet.name;
    // Re-read first: never flip twice for the same session (two windows, double click).
    const { session: current, flips } = await obr.loadSessionSnapshot();
    const active = current.active;
    if (!active || flips[characterId]) return;
    const flip = flipForDisease(active.id);
    await obr.saveDiseaseFlip(characterId, flip);
    await handleRoll(flipLogEntry(playerName, characterName, active, flip));
  });
}

async function handleBeginSession() {
  if (isPopout) return postToOpener({ kind: "session-begin" });
  await runSessionAction("the new session", async () => {
    const next = beginSession(await obr.loadSessionSnapshot().then((s) => s.session));
    await obr.saveSessionAndClearFlips(next);
    await handleRoll(sessionStartLogEntry(playerName, next.active!));
  });
}

async function handleEndSession() {
  if (isPopout) return postToOpener({ kind: "session-end" });
  await runSessionAction("ending the session", async () => {
    const { session: current } = await obr.loadSessionSnapshot();
    if (!current.active) return;
    await obr.saveSessionAndClearFlips({ ...current, active: null });
    await handleRoll(sessionEndLogEntry(playerName, current.active.number));
  });
}

async function handleRerollWeather() {
  if (isPopout) return postToOpener({ kind: "session-weather" });
  await runSessionAction("the weather reroll", async () => {
    const next = rerollWeather((await obr.loadSessionSnapshot()).session);
    if (!next.active) return;
    await obr.saveSession(next);
    await handleRoll(weatherLogEntry(playerName, next.active));
  });
}

async function handleSetSeason(season: Season) {
  if (isPopout) return postToOpener({ kind: "session-season", season });
  await runSessionAction("the season", async () => {
    const { session: current } = await obr.loadSessionSnapshot();
    await obr.saveSession({ ...current, season });
  });
}

async function handleFlipFor(player: SessionPlayer) {
  if (isPopout) return postToOpener({ kind: "session-flip-for", player });
  await runSessionAction("that disease flip", async () => {
    const { session: current, flips } = await obr.loadSessionSnapshot();
    const active = current.active;
    if (!active || flips[player.characterId]) return;
    const flip = flipForDisease(active.id);
    await obr.saveDiseaseFlip(player.characterId, flip);
    await handleRoll(flipLogEntry(playerName, player.characterName || player.playerName, active, flip));
  });
}

async function handleSetCured(player: SessionPlayer, cured: boolean) {
  if (isPopout) return postToOpener({ kind: "session-cure", player, cured });
  await runSessionAction("the cure", async () => {
    const { session: current, flips } = await obr.loadSessionSnapshot();
    const flip = flips[player.characterId];
    if (!current.active || !flip?.diseased || flip.cured === cured) return;
    await obr.saveDiseaseFlip(player.characterId, { ...flip, cured });
    await handleRoll(cureLogEntry(playerName, player.characterName || player.playerName, current.active, cured));
  });
}

// ---- Bootstrapping ---------------------------------------------------

/**
 * Loads a sheet from room metadata for the given storage id and reconciles
 * it against that same id's local backup (see obr.loadSheet's docblock for
 * why this reconciliation is necessary at all). Shared between the initial
 * onReady load and every GM slot switch, since both need the identical
 * stale-vs-blank handling - just against a different storage id each time.
 */
async function loadAndReconcileSheet(storageId: string, checkLegacy: boolean): Promise<CharacterSheet> {
  let resolved = await obr.loadSheet(storageId, checkLegacy);

  // Room metadata's write acknowledgment only confirms the local Owlbear
  // host tab accepted the write, not that it durably reached the backend -
  // so a reload shortly after an edit can come back with a stale-but-NOT-
  // blank snapshot that a blank-only check would never catch, silently
  // reverting recent work. Timestamps are the only reliable signal here,
  // so check this before anything else: if the local backup is newer than
  // what Owlbear just returned, trust local and self-heal room metadata
  // back up to match it.
  const backup = readLocalBackup(storageId);
  if (backup && !isSheetBlank(backup.sheet) && backup.sheet.updatedAt > resolved.updatedAt) {
    console.log(
      "[VoidBorn/main] Local backup is newer than what Owlbear returned - recovering from local and re-syncing.",
      { storageId, localUpdatedAt: backup.sheet.updatedAt, roomUpdatedAt: resolved.updatedAt }
    );
    resolved = backup.sheet;
    obr.saveSheet(storageId, resolved).catch((err) =>
      console.error("[VoidBorn/main] Re-sync of recovered local backup failed (will retry on next edit):", err)
    );
    obr.showNativeNotification(
      "Recovered a newer local save that hadn't finished syncing to this room.",
      "WARNING"
    );
  } else if (isSheetBlank(resolved)) {
    // Guard against a possible race where the room metadata read returns a
    // not-yet-synced snapshot immediately after onReady fires. Re-fetch
    // once, directly, before trusting that this is really a blank sheet.
    // Slot sheets on the sheet server (the Arbitrator's, and players' slot
    // 2) aren't in room metadata, so they have no such race and skip the
    // wait (B11: empty slots used to take an extra 0.8 s to open).
    let recheck = resolved;
    if (!obr.isServerSheetId(storageId)) {
      console.log("[VoidBorn/main] Initial load looks blank - re-checking after a short delay in case of a late sync...");
      await new Promise((resolve) => setTimeout(resolve, 800));
      recheck = await obr.loadSheet(storageId, checkLegacy);
    }
    if (!isSheetBlank(recheck)) {
      console.log("[VoidBorn/main] Re-check found real data - initial load was stale/racy.", recheck);
      resolved = recheck;
    } else if (backup && !isSheetBlank(backup.sheet)) {
      // Still blank after the recheck, and the earlier newer-than check
      // didn't fire (backup isn't newer, just present) - e.g. the very
      // first load after this id's room metadata was wiped for some other
      // reason. Surface a manual recovery prompt rather than auto-
      // restoring, since we can't prove local is actually correct here the
      // way the timestamp check above can.
      console.log("[VoidBorn/main] Found a non-blank local backup - showing recovery banner.", backup);
      recoveryBackup = { storageId, ...backup };
    } else {
      console.log("[VoidBorn/main] No usable local backup found.");
    }
  } else {
    // Good data loaded - mirror it locally so this backup is available in
    // case something goes wrong on a later save.
    backupSheetLocally(storageId, resolved);
  }
  return resolved;
}

/** (Re)subscribes the shared onSheetChange listener to a given storage id - tears down the previous subscription first, since only one should ever be active (the currently-viewed sheet/slot). */
function subscribeSheetChange(storageId: string) {
  if (unsubscribeSheetChange) unsubscribeSheetChange();
  unsubscribeSheetChange = obr.onSheetChange(storageId, (updated) => {
    // OBR.room.onMetadataChange fires on ANY room metadata change - the
    // Log, the Token Pool, or any player's sheet - not just our own writes.
    // A stale snapshot from one of those unrelated events must never
    // overwrite more recent local edits, so only accept it if it's at
    // least as new as what we already have.
    if (updated.updatedAt < sheet.updatedAt) {
      console.log(
        "[VoidBorn/main] onSheetChange: REJECTED stale snapshot",
        { incomingUpdatedAt: updated.updatedAt, currentUpdatedAt: sheet.updatedAt }
      );
      return;
    }
    console.log(
      "[VoidBorn/main] onSheetChange: ACCEPTED",
      { incomingUpdatedAt: updated.updatedAt, previousUpdatedAt: sheet.updatedAt }
    );
    const contentChanged = sheetContent(updated) !== sheetContent(sheet);
    // While an edit here is queued or still saving, this window's copy is
    // the newest one (it's about to be written), so an incoming copy is at
    // best an echo of an earlier save. Keep ours; its own echo follows.
    if (contentChanged && (hasPendingSave() || savesInFlight > 0)) return;
    if (!contentChanged) {
      // Just our own save echoing back: keep the object the Sheet tab's
      // inputs are bound to and take the newer timestamp.
      sheet.updatedAt = updated.updatedAt;
      return;
    }
    sheet = updated;
    backupSheetLocally(storageId, sheet);
    slotNames[activeSlot - 1] = sheet.name;
    // A real change from elsewhere (another device, or the pop-out). Redraw
    // so the Sheet tab shows it and its inputs edit the new object - unless
    // someone is typing in it right now (B6).
    if (currentTab !== "sheet" || !isEditingSheetField()) render();
    syncPopout();
  });
}

function slotStorageId(s: number): string {
  return role === "GM" ? obr.gmSlotStorageId(playerId, s) : obr.playerSlotStorageId(playerId, s);
}

/** Background-loads the other slots' sheet names so the slot bar can show a caption under each button, without blocking the initial render on extra loads. */
async function prefetchSlotNames() {
  for (let s = 1; s <= slotCount(); s++) {
    if (s === activeSlot) continue; // already loaded as the active slot
    // A player who has never opened slot 2 has nothing there to fetch.
    if (role === "PLAYER" && s > 1 && !(await obr.loadPlayersUsingSlots()).includes(playerId)) continue;
    try {
      const slotSheet = await obr.loadSheet(slotStorageId(s), false);
      slotNames[s - 1] = isSheetBlank(slotSheet) ? "" : slotSheet.name;
    } catch (err) {
      console.error(`[VoidBorn/main] Failed to prefetch slot ${s} name (non-fatal):`, err);
    }
  }
  if (currentTab === "sheet") render();
  syncPopout();
}

/** Switches which sheet slot is open (the Arbitrator's 4, or a player's 2). */
async function switchSlot(newSlot: number) {
  if (newSlot === activeSlot || newSlot < 1 || newSlot > slotCount()) return;
  if (isPopout) {
    postToOpener({ kind: "switch-slot", slot: newSlot });
    return;
  }
  // An edit typed just before the switch is still waiting on the debounce
  // timer. Save it now, while the OLD slot is still active (saveSheet reads
  // the storage id synchronously), so it lands in the slot it was made in.
  // Letting the timer fire later would write it under the NEW slot's key
  // instead; cancelling it would lose the edit.
  flushPendingSave();
  activeSlot = newSlot;
  recoveryBackup = null;
  const saveActive = role === "GM" ? obr.saveGmActiveSlot : obr.savePlayerActiveSlot;
  saveActive(playerId, activeSlot).catch((err) =>
    console.error("[VoidBorn/main] Failed to save the active slot (will retry on next switch):", err)
  );
  const storageId = sheetStorageId();
  const loaded = await loadAndReconcileSheet(storageId, false);
  // Clicking slots quickly can leave an older load finishing after a newer
  // one - only the load for the slot that's showing now gets applied.
  if (activeSlot !== newSlot) return;
  sheet = loaded;
  slotNames[activeSlot - 1] = sheet.name;
  subscribeSheetChange(storageId);
  // The disease -1 belongs to the character, so it follows the slot.
  applyConditionMods();
  render();
  syncPopout();
}

// ---- Arbitrator: players' slot 2 sheets -------------------------------------
//
// Slot 1 sheets come with room metadata. Slot 2 sheets are on the Worker, so
// the Arbitrator fetches them: at load, when a player first uses a slot, and
// when a player's popover says it saved one (obr.onSheetSaved).

const slot2Timers = new Map<string, number>();

function withSlot2(members: PartyMember[]): PartyMember[] {
  return members.map((m) => ({ ...m, slot2: slot2Sheets.get(m.id) ?? null }));
}

/** Rebuilds the Roster's members and the Session panel's characters. Returns whether the characters changed. */
async function refreshPartyAndSession(): Promise<boolean> {
  partyMembers = withSlot2(await obr.getPartySheets());
  const players = await obr.getSessionPlayers(slot2Sheets, sessionFlips);
  const changed = JSON.stringify(players) !== JSON.stringify(sessionPlayers);
  sessionPlayers = players;
  return changed;
}

async function fetchSlot2(id: string): Promise<void> {
  const loaded = await obr.loadSheet(obr.playerSlotStorageId(id, 2), false);
  slot2Sheets.set(id, isSheetBlank(loaded) ? null : loaded);
}

/** Re-fetches one player's slot 2 (debounced: a player saves on every pause in typing). */
function scheduleSlot2Refresh(id: string) {
  window.clearTimeout(slot2Timers.get(id));
  slot2Timers.set(
    id,
    window.setTimeout(async () => {
      slot2Timers.delete(id);
      try {
        await fetchSlot2(id);
        await refreshPartyAndSession();
        if (currentTab === "roster" || currentTab === "tables") render();
        syncPopout();
      } catch (err) {
        console.error("[VoidBorn/main] Refreshing a player's slot 2 failed (non-fatal):", err);
      }
    }, 400)
  );
}

async function initEmbedded() {
  if (!OBR.isAvailable) {
    app.innerHTML = `<div class="empty-state" style="padding-top:2rem">This extension only runs inside Owlbear Rodeo.</div>`;
    return;
  }

  OBR.onReady(async () => {
    role = await obr.getRole();
    playerName = await obr.getPlayerName();
    playerId = await obr.getPlayerId();
    activeSlot = role === "GM" ? await obr.loadGmActiveSlot(playerId) : await obr.loadPlayerActiveSlot(playerId);
    console.log("[VoidBorn/main] onReady fired. role =", role, "playerName =", playerName, "playerId =", playerId, "activeSlot =", activeSlot);

    const storageId = sheetStorageId();
    // Only a player's slot 1 can have a pre-room-metadata legacy sheet.
    sheet = await loadAndReconcileSheet(storageId, role !== "GM" && activeSlot === 1);
    slotNames[activeSlot - 1] = sheet.name;

    try {
      log = await obr.loadLog();
    } catch (err) {
      console.error("[VoidBorn/main] Loading the log failed:", err);
      obr.showNativeNotification("The roll Log couldn't be loaded. New rolls will still show up.", "WARNING");
    }
    tokenPool = await obr.loadTokenPool();
    adoptSessionSnapshot(await obr.loadSessionSnapshot());
    if (role === "GM") {
      const slotUsers = await obr.loadPlayersUsingSlots();
      await Promise.all(
        slotUsers.map((id) =>
          fetchSlot2(id).catch((err) => console.error("[VoidBorn/main] Loading a player's slot 2 failed (non-fatal):", err))
        )
      );
      await refreshPartyAndSession();
    }

    render();

    subscribeSheetChange(storageId);

    prefetchSlotNames();

    // New rolls (from anyone, including this window) and Clear Log arrive
    // on the roll channel; the notification itself is the background page's job.
    obr.onRollChannel((message) => {
      log = message.kind === "roll" ? obr.mergeLogEntry(log, message.entry) : [];
      if (currentTab === "log") render();
      syncPopout();
    });

    obr.onTokenPoolChange((updated) => {
      tokenPool = updated;
      if (currentTab === "tables") render();
      updateSpendableTokens(tokenPool.tokens.filter((t) => t === (role === "PLAYER" ? "luck" : "chaos")).length);
      syncPopout();
    });

    obr.onSessionChange((snapshot) => {
      if (!adoptSessionSnapshot(snapshot)) return;
      // The session card, the stat boxes' "eff." values, the Arbitrator's
      // panel and the Roster all depend on it. Skipped mid-typing on the
      // Sheet tab (the next render picks it up; rolls already use it).
      if (currentTab !== "log" && currentTab !== "about" && !isEditingSheetField()) render();
      syncPopout();
    });

    if (role === "GM") {
      obr.onPartyChange(async () => {
        await refreshPartyAndSession();
        if (currentTab === "roster" || currentTab === "tables") render();
        syncPopout();
      });
      // Sheets now live in room metadata rather than embedded in the player
      // object, so party.onChange alone won't fire when someone edits their
      // sheet - refresh the roster on any room metadata change too. That
      // includes a player switching slots, and a player using slot 2 for
      // the first time (fetch that sheet).
      obr.onRoomMetadataChange(async () => {
        for (const id of await obr.loadPlayersUsingSlots()) {
          if (!slot2Sheets.has(id)) {
            slot2Sheets.set(id, null);
            scheduleSlot2Refresh(id);
          }
        }
        const playersChanged = await refreshPartyAndSession();
        if (currentTab === "roster" || (currentTab === "tables" && playersChanged)) render();
        syncPopout();
      });
      // A player saved their slot 2 sheet.
      obr.onSheetSaved((storageId) => {
        const parsed = obr.parsePlayerSlotId(storageId);
        if (parsed && parsed.slot === 2) scheduleSlot2Refresh(parsed.playerId);
      });
    }

    // Bridge for a popped-out window (see initPopout below).
    window.addEventListener("message", (event) => {
      if (event.origin !== location.origin) return;
      // Accept our pop-out, including one opened before this popover was
      // reloaded (its opener is still this window, so re-adopt it on "hello").
      const sender = event.source as Window | null;
      if (!sender || (sender !== popoutWindow && sender.opener !== window)) return;
      const msg = event.data;
      if (!msg || msg.source !== MSG_SOURCE) return;
      if (msg.kind === "hello") {
        popoutWindow = sender;
        syncPopout();
      } else if (msg.kind === "save-sheet") {
        cancelPendingSave();
        saveSheet(msg.sheet);
        // The pop-out's edit replaced this window's sheet object; redraw so
        // the Sheet tab here shows it and can't save its old copy back over
        // it later (B6).
        if (currentTab === "sheet" && !isEditingSheetField()) render();
      } else if (msg.kind === "roll") {
        handleRoll(msg.entry);
      } else if (msg.kind === "clear-log" && role === "GM") {
        clearLog();
      } else if (msg.kind === "flip-token") {
        // Same handler as the embedded buttons (isPopout is false in this
        // window), so pop-out actions get identical checks and error handling.
        // Players may only spend Luck, the Arbitrator only Chaos.
        const from: TokenType = msg.from === "chaos" ? "chaos" : "luck";
        const allowed = (from === "luck") === (role === "PLAYER");
        const answer = (ok: boolean) => {
          if (typeof msg.reqId === "string") postToPopout({ kind: "flip-result", reqId: msg.reqId, ok });
        };
        if (allowed) spendToken(from, msg.index ?? -1, msg.logIt !== false).then(answer);
        else answer(false);
      } else if (msg.kind === "burn-token") {
        handleBurnToken(msg.index, msg.type === "chaos" ? "chaos" : "luck");
      } else if (msg.kind === "grant-token" && role === "GM") {
        handleGrantToken();
      } else if (msg.kind === "switch-slot") {
        switchSlot(msg.slot);
      } else if (msg.kind === "session-flip") {
        handleFlipDisease();
      } else if (role === "GM" && msg.kind === "session-begin") {
        handleBeginSession();
      } else if (role === "GM" && msg.kind === "session-end") {
        handleEndSession();
      } else if (role === "GM" && msg.kind === "session-weather") {
        handleRerollWeather();
      } else if (role === "GM" && msg.kind === "session-season") {
        handleSetSeason(msg.season);
      } else if (role === "GM" && msg.kind === "session-flip-for") {
        handleFlipFor(msg.player);
      } else if (role === "GM" && msg.kind === "session-cure") {
        handleSetCured(msg.player, !!msg.cured);
      }
    });
  });
}

/** A sheet's content for change detection, ignoring the per-save timestamp. */
function sheetContent(s: CharacterSheet | undefined): string {
  if (!s) return "";
  const { updatedAt: _updatedAt, ...rest } = s;
  return JSON.stringify(rest);
}

/** True while the user has focus in an input, select or textarea on the Sheet tab. */
function isEditingSheetField(): boolean {
  if (currentTab !== "sheet") return false;
  const el = document.activeElement;
  return !!el && app.contains(el) && el.matches("input, textarea, select");
}

function initPopout() {
  if (!window.opener) {
    app.innerHTML = `<div class="empty-state" style="padding-top:2rem">This is a pop-out view — open it using the Pop Out button on the Void Born sheet inside Owlbear Rodeo.</div>`;
    return;
  }

  // The very first "state" sync must always render, even if the sheet/slot
  // it carries happens to match this window's placeholder defaults (e.g. a
  // fresh, lightly-used sheet on slot 1) - otherwise role/playerName/tabs/
  // the GM slot bar never get corrected from their initial "PLAYER"/blank
  // placeholders, which is more than cosmetic: it silently hides the
  // Roster tab, the slot bar, and Arbitrator-only buttons in the popout.
  let hasReceivedInitialState = false;

  window.addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.source !== window.opener) return;
    const msg = event.data;
    if (msg?.source === MSG_SOURCE && msg.kind === "flip-result") {
      pendingFlips.get(msg.reqId)?.(msg.ok === true);
      pendingFlips.delete(msg.reqId);
      return;
    }
    if (!msg || msg.source !== MSG_SOURCE || msg.kind !== "state") return;
    role = msg.role;
    playerName = msg.playerName;
    playerId = msg.playerId;
    // The opener bundles sheet+log+tokenPool+partyMembers into every "state"
    // sync, including ones triggered by something unrelated (e.g. any roll
    // pushed to the shared log). A blind render() on every one of those was
    // the root cause of the DMG box resetting to 0 after a HIT: it wiped the
    // in-progress "Hits: N" / pre-filled DMG dice count between the ATK roll
    // and the follow-up DMG roll. Only force a re-render of the Sheet tab
    // when the sheet itself actually changed - other tabs still refresh
    // normally since they don't hold that kind of transient state.
    //
    // updatedAt is left out of the comparison: the opener stamps a fresh one
    // on every save, so every echo of the pop-out's own edit used to look
    // like a change and rebuild the Sheet tab mid-typing, losing focus.
    const sheetChanged = sheetContent(sheet) !== sheetContent(msg.sheet);
    const slotChanged = activeSlot !== (msg.activeSlot ?? 1);
    const isFirstState = !hasReceivedInitialState;
    hasReceivedInitialState = true;
    // While a field on the Sheet tab has focus, what's on screen is newer
    // than the incoming copy (the edit is still on its way to the opener and
    // will come back in a later sync), so keep it rather than redraw.
    const keepLocalSheet = !isFirstState && !slotChanged && (!sheetChanged || isEditingSheetField());
    if (keepLocalSheet) {
      // Same object the Sheet tab's inputs are bound to; just take the
      // newer save timestamp.
      sheet.updatedAt = Math.max(sheet.updatedAt, msg.sheet?.updatedAt ?? 0);
    } else {
      sheet = msg.sheet;
    }
    log = msg.log;
    tokenPool = msg.tokenPool ?? defaultTokenPool();
    updateSpendableTokens(tokenPool.tokens.filter((t) => t === (msg.role === "PLAYER" ? "luck" : "chaos")).length);
    partyMembers = msg.partyMembers ?? [];
    activeSlot = msg.activeSlot ?? 1;
    slotNames = msg.slotNames ?? slotNames;
    refreshSlotCaptions();
    sessionPlayers = msg.sessionPlayers ?? [];
    const sessionChanged = adoptSessionSnapshot({
      session: msg.session ?? defaultSessionState(),
      flips: msg.sessionFlips ?? {},
    });
    if (
      isFirstState ||
      currentTab !== "sheet" ||
      slotChanged ||
      (sheetChanged && !keepLocalSheet) ||
      (sessionChanged && !isEditingSheetField())
    ) {
      render();
    }
  });

  render(); // show something immediately while we wait for state
  postToOpener({ kind: "hello" });
}

if (isPopout) {
  initPopout();
} else {
  initEmbedded();
}