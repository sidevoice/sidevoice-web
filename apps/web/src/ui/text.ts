/* The module's words. Every word a component draws by itself (a Close button's name, Cancel, a select's search) is a key
 * here, and the page that uses the module says them: it registers one source, once, at start (`configureUi`), and the
 * module reads through it as it draws, so a language switch that redraws the page redraws these words too. The words
 * themselves are the page's (its catalogues): one writer. A key read before anything registered is drawn as itself, and,
 * in a development build, said once on the console: an entry forgot to register. */

/** The keys the module reads. A key in `UI_COUNTED` has forms by count: the page picks the form from the param it names. */
export type UiMessageKey =
  | "ui.close" | "ui.closeNamed" | "ui.closeNotice" | "ui.notifications" | "ui.cancel" | "ui.details"
  | "ui.copy" | "ui.copied" | "ui.copyFailed" | "ui.copyRefused" | "ui.qrCode"
  | "ui.progress.amount" | "ui.progress.paused" | "ui.progress.done" | "ui.progress.failed" | "ui.progress.announce"
  | "ui.select.search" | "ui.select.clear" | "ui.select.options" | "ui.select.noMatch" | "ui.select.results"
  | "ui.languagePicker.search" | "ui.languagePicker.noMatch";

/** The keys with forms by count, and the param that holds the count. */
export const UI_COUNTED = { "ui.select.results": "n" } as const satisfies Partial<Record<UiMessageKey, string>>;
export type UiCountedKey = keyof typeof UI_COUNTED;

export type UiParams = Record<string, string | number>;

/** What the page gives the module: its words for a key, in the language it speaks now, with `{name}` filled from `params`;
 *  and the locale numbers and sizes are formatted in. */
export interface UiText {
  text(key: UiMessageKey, params?: UiParams): string;
  locale(): string | undefined;
}

let source: UiText | null = null;
const unsaid = new Set<string>();

/** Register the page's words: once, before anything draws (a second call replaces the first). */
export function configureUi(text: UiText) {
  source = text;
}

/** The words for `key`, as the page says them now. */
export function uiText(key: UiMessageKey, params?: UiParams): string {
  if (source) return source.text(key, params);
  if (import.meta.env?.DEV && !unsaid.has(key)) {
    unsaid.add(key);
    console.error(`[sidevoice/ui] "${key}" was read before configureUi registered the page's words: drawn as its key.`);
  }
  return key;
}

/** The locale the page formats numbers and sizes in: the registered one, else the page's own language. */
export function uiFormatLocale(): string | undefined {
  return source?.locale() ?? (globalThis.document?.documentElement.lang || undefined);
}
