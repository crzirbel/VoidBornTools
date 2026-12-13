// Session UI: the player's card at the top of their Sheet tab, and the
// Arbitrator's Session panel at the top of the Tables tab.

import type { DiseaseFlip, Season, SessionState } from "../types";
import { STAT_LABELS } from "../types";
import type { SessionPlayer } from "../obr";
import { SEASONS } from "../data/town";
import { outbreakLabel } from "../session";

function div(className: string, text?: string): HTMLDivElement {
  const el = document.createElement("div");
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.className = className;
  btn.textContent = label;
  btn.addEventListener("click", onClick);
  return btn;
}

/** A button that needs a second click within 4 seconds (no browser dialogs inside Owlbear's iframe). */
function confirmButton(label: string, confirmLabel: string, className: string, onConfirm: () => void): HTMLButtonElement {
  let armed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const btn = button(label, className, () => {
    if (armed) {
      clearTimeout(timer);
      onConfirm();
      return;
    }
    armed = true;
    btn.textContent = confirmLabel;
    timer = setTimeout(() => {
      armed = false;
      btn.textContent = label;
    }, 4000);
  });
  return btn;
}

/** "Session 7 · Wintertide · Thundersnow" */
function sessionHeadline(session: SessionState): string {
  const a = session.active!;
  return `Session ${a.number} · ${a.weather.season} · ${a.weather.result}`;
}

// ---- Player card ------------------------------------------------------------

export interface SessionCardProps {
  session: SessionState;
  /** The flip for the character on screen (this slot) this session, if made. */
  flip: DiseaseFlip | undefined;
  onFlip: () => void;
}

/** The player's session card, or null when no session is running. */
export function buildSessionCard({ session, flip, onFlip }: SessionCardProps): HTMLElement | null {
  const active = session.active;
  if (!active) return null;
  const card = div("session-card");
  card.appendChild(div("session-headline", sessionHeadline(session)));
  const stat = STAT_LABELS[active.outbreak.stat];

  if (!flip) {
    card.appendChild(div("session-line", `${active.outbreak.name} is going around (-1 ${stat}).`));
    const btn = button("Flip to see if you catch it", "btn small", () => {
      btn.disabled = true;
      onFlip();
    });
    card.appendChild(btn);
  } else if (flip.diseased && !flip.cured) {
    card.classList.add("diseased");
    card.appendChild(div("session-line", `You caught ${active.outbreak.name}: -1 ${stat} this session.`));
  } else if (flip.diseased && flip.cured) {
    card.appendChild(div("session-line", `You've recovered from ${active.outbreak.name}.`));
  } else {
    card.appendChild(div("session-line", `You avoided ${active.outbreak.name} this session.`));
  }
  return card;
}

// ---- Arbitrator panel -------------------------------------------------------

export interface SessionPanelProps {
  session: SessionState;
  players: SessionPlayer[];
  flips: Record<string, DiseaseFlip>;
  onSetSeason: (season: Season) => void;
  onBegin: () => void;
  onEnd: () => void;
  onRerollWeather: () => void;
  onFlipFor: (player: SessionPlayer) => void;
  onSetCured: (player: SessionPlayer, cured: boolean) => void;
}

export function buildSessionPanel(props: SessionPanelProps): HTMLElement {
  const { session, players, flips } = props;
  const active = session.active;
  const panel = div("panel session-panel");
  const title = document.createElement("h2");
  title.textContent = active ? `Session ${active.number}` : "Session";
  panel.appendChild(title);

  // Season (remembered between sessions; used for the next weather roll).
  const seasonRow = div("session-row");
  const seasonLabel = document.createElement("label");
  seasonLabel.textContent = "Season ";
  const select = document.createElement("select");
  for (const s of SEASONS) {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = s;
    opt.selected = s === session.season;
    select.appendChild(opt);
  }
  select.addEventListener("change", () => props.onSetSeason(select.value as Season));
  seasonLabel.appendChild(select);
  seasonRow.appendChild(seasonLabel);
  panel.appendChild(seasonRow);

  if (!active) {
    panel.appendChild(
      div(
        "empty-state session-hint",
        session.number > 0
          ? `Session ${session.number} has ended. Begin the next one to roll a new outbreak and weather.`
          : "Begin a session to roll Recent Outbreak (D100) and Weather (D10). Players then flip to see if they catch the disease."
      )
    );
    panel.appendChild(button(`Begin session ${session.number + 1}`, "btn", props.onBegin));
    return panel;
  }

  const results = div("session-results");
  const outbreakRoll = String(active.outbreak.roll).padStart(2, "0");
  results.appendChild(div("session-line", `Outbreak: ${outbreakRoll} ${outbreakLabel(active)}`));
  const weatherLine = div("session-line", `Weather: ${active.weather.roll} ${active.weather.result}`);
  if (active.weather.season !== session.season) {
    weatherLine.appendChild(document.createTextNode(` (${active.weather.season})`));
  }
  const reroll = button("Reroll", "btn secondary small", props.onRerollWeather);
  reroll.title = `Reroll the weather for ${session.season} (Weather Station, Predict)`;
  weatherLine.appendChild(reroll);
  results.appendChild(weatherLine);
  panel.appendChild(results);

  // Characters and their flips: one row per character, so a player with a
  // slot 2 character has two rows. Characters not playing this session can
  // simply be left unflipped.
  const list = div("session-players");
  if (players.length === 0) list.appendChild(div("empty-state", "No players have joined yet."));
  for (const p of players) {
    const row = div("session-player");
    const name = div("session-player-name", p.characterName || p.playerName || "Unnamed");
    name.title = [p.playerName, `slot ${p.slot}`].filter(Boolean).join(", ");
    const tags = [p.slot > 1 ? `slot ${p.slot}` : "", p.connected ? "" : "away"].filter(Boolean);
    if (tags.length) name.appendChild(document.createElement("span")).textContent = ` (${tags.join(", ")})`;
    row.appendChild(name);

    const flip = flips[p.characterId];
    const status = div("session-player-status");
    const actions = div("session-player-actions");
    if (!flip) {
      status.textContent = "Waiting to flip";
      status.classList.add("waiting");
      const flipBtn = button("Flip", "btn secondary small", () => {
        flipBtn.disabled = true;
        props.onFlipFor(p);
      });
      flipBtn.title = "Flip for this character (e.g. if the player is away)";
      actions.appendChild(flipBtn);
    } else if (flip.diseased && !flip.cured) {
      status.textContent = `Diseased (-1 ${STAT_LABELS[active.outbreak.stat]})`;
      status.classList.add("diseased");
      actions.appendChild(button("Cure", "btn secondary small", () => props.onSetCured(p, true)));
    } else if (flip.diseased && flip.cured) {
      status.textContent = "Cured";
      const undo = button("Undo", "btn secondary small", () => props.onSetCured(p, false));
      undo.title = "Undo the cure";
      actions.appendChild(undo);
    } else {
      status.textContent = "Healthy";
    }
    row.appendChild(status);
    row.appendChild(actions);
    list.appendChild(row);
  }
  panel.appendChild(list);

  const footer = div("session-row");
  footer.appendChild(
    confirmButton(`Begin session ${session.number + 1}`, "Click again to replace", "btn small", props.onBegin)
  );
  footer.appendChild(confirmButton("End session", "Click again to end", "btn danger small", props.onEnd));
  panel.appendChild(footer);
  return panel;
}
