// The /create page hands a rolled colonist to the Editor (same site, new tab)
// through localStorage: it writes the sheet JSON under this key, and the
// Editor reads it once on load and deletes it.
export const EDITOR_HANDOFF_KEY = "voidborn/editor-handoff";

/** The handed-off sheet JSON, removed from storage so a reload doesn't reload it. */
export function takeEditorHandoff(): string | null {
  try {
    const json = localStorage.getItem(EDITOR_HANDOFF_KEY);
    if (json !== null) localStorage.removeItem(EDITOR_HANDOFF_KEY);
    return json;
  } catch {
    return null;
  }
}
