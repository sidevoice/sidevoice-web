import { typesText } from "@sidevoice/ui";

/* The browser's own context menu never opens in the app (operator, 2026-11-30): no Back/Reload/Inspect, no Services,
 * Speech, Share or "Search with…" on a secondary click or a long press. Two places keep it:
 *  - where a person types (a text field, a textarea, editable content): spelling, paste, autofill and the system's
 *    writing tools are the native menu's, and editing needs them;
 *  - where the app offers its own (ContextMenu: a conversation row's options): it opens it and prevents the native one
 *    itself, before this hears the event (this listens last, on the document as it bubbles), so it is left alone. A
 *    listener that ran first would cancel the event before the app's own menu could see it, and that menu would not open.
 * Read-only text people may copy (the transcript, logs, a snippet) has no menu for now; ours with Copy may come later.
 * `inspect` (development builds only) lets Alt with the secondary click through, for the browser's Inspect. */

export interface NativeMenuOptions {
  /** Alt + secondary click opens the browser's menu: a development build's way to Inspect. */
  inspect?: boolean;
}

/** Stops the browser's context menu on `doc` but where it is kept (above); the returned function lets it back. */
export function startNativeMenuGuard(doc: Document = document, { inspect = false }: NativeMenuOptions = {}): () => void {
  const guard = (event: MouseEvent) => {
    if (event.defaultPrevented || typesText(event.target) || (inspect && event.altKey)) return;
    event.preventDefault();
  };
  doc.addEventListener("contextmenu", guard);
  return () => doc.removeEventListener("contextmenu", guard);
}
