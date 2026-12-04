/** The inputs whose text a person types (those `readonly` applies to). */
const TEXT_INPUTS = new Set(["text", "search", "email", "url", "tel", "password", "number", "date", "month", "week", "time", "datetime-local"]);

/** Whether `target` is somewhere a person types: a text field, a textarea, or editable content. Where focus rings and the
 *  browser's own context menu stay as the browser has them (input-modality.ts, native-menu.ts). */
export function typesText(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const editable = target.closest("[contenteditable]");
  if (editable && editable.getAttribute("contenteditable") !== "false") return true;
  const field = target.closest("input, textarea");
  if (!field) return false;
  return field instanceof HTMLTextAreaElement || TEXT_INPUTS.has((field as HTMLInputElement).type);
}
