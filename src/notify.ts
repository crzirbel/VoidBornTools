// Roll notifications: how a roll looks as an Owlbear notification. Shared by
// the background page (which shows them) and anything that needs the same
// wording.

import type { RollLogEntry } from "./types";

export function rollNotificationText(entry: RollLogEntry): string {
  const parts = [`${entry.playerName} — ${entry.label}`];
  if (entry.dice.length > 0) parts.push(`[${entry.dice.join(", ")}]`);
  const detail = entry.detail ?? (entry.target !== undefined ? `Target: ${entry.target}` : undefined);
  if (detail) parts.push(detail);
  return parts.join("  ·  ");
}

export function rollNotificationVariant(entry: RollLogEntry): "DEFAULT" | "SUCCESS" | "WARNING" | "ERROR" {
  switch (entry.outcome) {
    case "success":
    case "crit-success":
      return "SUCCESS";
    case "fail":
    case "crit-fail":
      return "ERROR";
    default:
      return "DEFAULT";
  }
}
