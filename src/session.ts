// Session logic (no Owlbear calls): rolling a new session's outbreak and
// weather, the coin flip, and what a player's flip means for their stats.
// main.ts does the storage and wires these to the UI.

import type { ActiveSession, DiseaseFlip, RollLogEntry, SessionState, StatKey } from "./types";
import { STAT_LABELS, makeId } from "./types";
import { outbreakFor, weatherFor } from "./data/town";
import { makeLogId, rollD10, rollD100 } from "./dice";

/** Rolls a new session: D100 on Recent Outbreak and D10 on Weather for the current season. */
export function beginSession(prev: SessionState): SessionState {
  const number = prev.number + 1;
  const weatherRoll = rollD10();
  const active: ActiveSession = {
    id: makeId("session"),
    number,
    startedAt: Date.now(),
    outbreak: outbreakFor(rollD100()),
    weather: { roll: weatherRoll, season: prev.season, result: weatherFor(prev.season, weatherRoll) },
  };
  return { ...prev, number, active };
}

/** Rerolls the weather (Weather Station, Predict) for the session's season. */
export function rerollWeather(state: SessionState): SessionState {
  if (!state.active) return state;
  const roll = rollD10();
  const season = state.season;
  return { ...state, active: { ...state.active, weather: { roll, season, result: weatherFor(season, roll) } } };
}

/** The coin flip: heads (1) catches the disease. */
export function flipForDisease(sessionId: string): DiseaseFlip {
  const flip: 1 | 2 = Math.random() < 0.5 ? 1 : 2;
  return { sessionId, flip, diseased: flip === 1, cured: false };
}

/** Temporary stat changes for a player: -1 to the outbreak's stat while diseased and not cured. */
export function conditionModsFor(
  session: SessionState,
  flip: DiseaseFlip | undefined
): Partial<Record<StatKey, number>> {
  const active = session.active;
  if (!active || !flip || flip.sessionId !== active.id || !flip.diseased || flip.cured) return {};
  return { [active.outbreak.stat]: -1 };
}

export function outbreakLabel(active: ActiveSession): string {
  return `${active.outbreak.name} (-1 ${STAT_LABELS[active.outbreak.stat]})`;
}

function infoEntry(playerName: string, label: string, detail: string, dice: number[] = []): RollLogEntry {
  return { id: makeLogId(), playerName, label, dice, outcome: "info", detail, timestamp: Date.now() };
}

export function sessionStartLogEntry(playerName: string, active: ActiveSession): RollLogEntry {
  const roll = String(active.outbreak.roll).padStart(2, "0");
  return infoEntry(
    playerName,
    `Session ${active.number} begins`,
    `Outbreak: ${roll} ${outbreakLabel(active)} · Weather (${active.weather.season}): ${active.weather.roll} ${active.weather.result}`,
    [active.outbreak.roll, active.weather.roll]
  );
}

export function weatherLogEntry(playerName: string, active: ActiveSession): RollLogEntry {
  return infoEntry(
    playerName,
    "Weather reroll",
    `${active.weather.season}: ${active.weather.roll} ${active.weather.result}`,
    [active.weather.roll]
  );
}

export function sessionEndLogEntry(playerName: string, number: number): RollLogEntry {
  return infoEntry(playerName, `Session ${number} ended`, "Diseases cleared.");
}

/** `who` is the character the flip was for (the Arbitrator can flip for someone absent). */
export function flipLogEntry(playerName: string, who: string, active: ActiveSession, flip: DiseaseFlip): RollLogEntry {
  return {
    id: makeLogId(),
    playerName,
    label: who ? `Disease flip: ${who}` : "Disease flip",
    dice: [flip.flip],
    outcome: flip.diseased ? "fail" : "success",
    detail: flip.diseased ? `Heads - caught ${outbreakLabel(active)}` : `Tails - avoided ${active.outbreak.name}`,
    timestamp: Date.now(),
  };
}

export function cureLogEntry(playerName: string, who: string, active: ActiveSession, cured: boolean): RollLogEntry {
  return cured
    ? infoEntry(playerName, `${who || "Player"} cured`, `Recovered from ${active.outbreak.name}.`)
    : infoEntry(playerName, `${who || "Player"} diseased again`, `Cure undone: ${outbreakLabel(active)}.`);
}

