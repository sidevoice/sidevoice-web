/* What Text and VisuallyHidden share, and only that: how a live region is asked for. Not a component. */

/** A live region's manner: polite waits for a pause (a status line), assertive interrupts (an alert). */
export type Announce = "polite" | "assertive";

/** The role a live region's `announce` gives it: status (polite, read whole) or alert (assertive). */
export const announceRole = (announce: Announce | undefined) => (announce === "assertive" ? "alert" : announce === "polite" ? "status" : undefined);
