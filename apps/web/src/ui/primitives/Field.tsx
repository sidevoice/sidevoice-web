import { cloneElement, createContext, isValidElement, useContext, useId, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { Alert, FailureDetails } from "./Alert";
import { WarningIcon } from "../icons/Icons";

/* A labelled control: its label, the control, then the error when there is one, then the hint. The control is given
 * its id and what describes it, so a screen reader reads them together. Optional fields say so in `aside`; nothing is
 * starred. A field's own error is said under its control, never in the form's alert (operator, 2026-11-30); what was raw
 * about it, if anything, is closed behind "Details" with it (`errorDetails`). When to give it `error` is the caller's, and
 * the rule is one (R1 §2.1, R2 §10): once the field is left or the form sent, never while someone is still typing it the
 * first time; once shown, it goes as soon as what is typed is right.
 *
 * How the error looks is an open A/B (V8, operator 2026-12-01: the Details under the text read "a bit odd"): A ("text",
 * today, the default) the sentence under the control with Details after it; B ("alert") a compact danger inline Alert
 * right under the control, its box at the control's start edge, the sentence as its title-less body and Details inside
 * it, and its × as every Alert has (put away, it stays away until the error changes). Either way the control is
 * aria-invalid and described by the error. The page picks one with
 * `data-sv-field-error` on its root (`applyFieldErrorLook`; the app follows its variants store, the catalogue its
 * toolbar's "Field errors" switch); a `FieldErrorLookScope` overrides that for what it holds, and a Field's own
 * `errorLook` overrides both (side-by-side comparisons). Deleted with whichever look loses. */

/* C ("hybrid", V8b, operator 2026-12-01: B's way of showing Details is the win): an error with nothing raw about it is A's
 * sentence under the control; one with Details is B's compact danger inline Alert, its Details quiet at the end of the
 * sentence's first line and their small sunken panel under the sentence (styles/components.css). The control is described
 * by the sentence alone, as in B. */

/** A: the sentence as text under the control, Details after it (today). B: a compact danger inline Alert there. C: A
 *  without Details, B with them, their toggle at the end of the line. */
export const FIELD_ERROR_LOOKS = ["text", "alert", "hybrid"] as const;
export type FieldErrorLook = (typeof FIELD_ERROR_LOOKS)[number];
export const FIELD_ERROR_LOOK_ATTRIBUTE = "data-sv-field-error";

/** Puts `look` on `element` (the page's root); the default, "text", takes the attribute away. */
export function applyFieldErrorLook(element: HTMLElement, look: FieldErrorLook) {
  if (look === "text") element.removeAttribute(FIELD_ERROR_LOOK_ATTRIBUTE);
  else element.setAttribute(FIELD_ERROR_LOOK_ATTRIBUTE, look);
}

/** The look the page's root asks for; anything unknown, or none, is "text". */
function rootLook(): FieldErrorLook {
  const value = typeof document === "undefined" ? null : document.documentElement.getAttribute(FIELD_ERROR_LOOK_ATTRIBUTE);
  return FIELD_ERROR_LOOKS.includes(value as FieldErrorLook) ? (value as FieldErrorLook) : "text";
}

/** Follows the root's attribute while any field's error is on the page: one observer for all of them. */
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;
function subscribe(changed: () => void) {
  listeners.add(changed);
  if (!observer && typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    observer = new MutationObserver(() => { for (const listener of [...listeners]) listener(); });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: [FIELD_ERROR_LOOK_ATTRIBUTE] });
  }
  return () => {
    listeners.delete(changed);
    if (!listeners.size) { observer?.disconnect(); observer = null; }
  };
}

const Scope = createContext<FieldErrorLook | null>(null);

/** Says the errors of the fields it holds in `look`, whatever the page's root asks: side-by-side comparisons. */
export function FieldErrorLookScope({ look, children }: { look: FieldErrorLook; children: ReactNode }) {
  return <Scope.Provider value={look}>{children}</Scope.Provider>;
}

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** What was raw about the error (a code, a provider's reply), closed behind "Details" under it; never the error itself. */
  errorDetails?: string;
  /** How its error looks, over the scope's and the page's (V8, open): only for comparing the looks side by side. */
  errorLook?: FieldErrorLook;
  /** Something at the label's end: "(optional)", a link, a counter. */
  aside?: ReactNode;
  className?: string;
  children: ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
}

export function Field({ label, hint, error, errorDetails, errorLook, aside, className, children }: FieldProps) {
  const auto = useId();
  const id = children.props.id ?? auto;
  const described = [error && id + "-error", hint && id + "-hint"].filter(Boolean).join(" ") || undefined;
  const control = isValidElement(children)
    ? cloneElement(children, { id, "aria-describedby": described, "aria-invalid": error ? true : undefined })
    : children;
  return (
    <div className={cn("ui-field", className)} data-invalid={error ? true : undefined}>
      <div className="ui-field-head">
        <label className="ui-field-label" htmlFor={id}>{label}</label>
        {aside && <span className="ui-field-aside">{aside}</span>}
      </div>
      <div className="ui-field-control">
        {control}
        {error && <FieldError id={id + "-error"} details={errorDetails} look={errorLook}>{error}</FieldError>}
        {hint && <p className="ui-field-hint" id={id + "-hint"}>{hint}</p>}
      </div>
    </div>
  );
}

/** The error under the control, in the look asked for. `id` is what the control is described by: in A the whole error
 *  (as it always was), in B and C's Alert the sentence alone, so the Alert's Details are not read as part of it. */
function FieldError({ id, details, look, children }: { id: string; details?: string; look?: FieldErrorLook; children: ReactNode }) {
  const scoped = useContext(Scope);
  const root = useSyncExternalStore(subscribe, rootLook, () => "text" as const);
  const chosen = look ?? scoped ?? root;
  if (chosen === "alert" || (chosen === "hybrid" && details)) {
    return <Alert tone="danger" className="ui-field-alert" data-look={chosen === "hybrid" ? "hybrid" : undefined} details={details}>
      <span id={id}>{children}</span>
    </Alert>;
  }
  return <div className="ui-field-error" id={id}><WarningIcon /><div className="ui-field-error-text">{children}<FailureDetails details={details} /></div></div>;
}
