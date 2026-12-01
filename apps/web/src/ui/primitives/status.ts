/* What a live state means, and the one colour each meaning has (operator, 2026-11-30): grey, not connected; green,
 * connected or ready; amber, the person has something to do; red, an error, and nothing else. Whatever says a live state
 * (a Badge's `status`, a StatusDot's kind, a row's words through `statusTone`) names its meaning here, never a colour, so
 * no call site can paint "Needs attention" red or "Connected" grey. The dots' colours are the `--sv-status-*` tokens
 * (styles/tokens.css, the module's); a badge's fill and ink, and a row's words, are the tone below. A fact that is not a state (a
 * model's hardware, "Recommended", "New") is not one of these: it keeps a Badge's `tone`. */

/** - `connected`: connected, or ready to be used (Online, Connected, Up to date, Ready, In use, Allowed).
 *  - `disconnected`: not connected, or not there yet (Offline, Not connected, Not downloaded, Not allowed yet).
 *  - `attention`: it works or could, and the person has something to do (Needs attention, Not paired, a key the provider
 *    refused, out of date, Blocked).
 *  - `error`: something failed (Couldn't connect, Not working, a key that can't be read).
 *  - `pending`: on its way to one of them (Checking…, Connecting…, Updating…): grey and without a dot, nothing is known
 *    yet. */
export type Status = "connected" | "disconnected" | "attention" | "error" | "pending";

/** The tone a status is said in: a badge's fill and ink, a row's words. */
export type StatusTone = "positive" | "neutral" | "warning" | "danger";

/** The one table: every status's tone. */
export const STATUS_TONE: Readonly<Record<Status, StatusTone>> = {
  connected: "positive", disconnected: "neutral", attention: "warning", error: "danger", pending: "neutral",
};

/** The tone `status` is said in. */
export const statusTone = (status: Status): StatusTone => STATUS_TONE[status];

/** A status that wears a dot (a StatusDot kind of the same name): every one but pending, which knows nothing yet. */
export type DottedStatus = Exclude<Status, "pending">;
export const hasDot = (status: Status): status is DottedStatus => status !== "pending";
