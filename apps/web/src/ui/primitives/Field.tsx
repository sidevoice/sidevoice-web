import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { AlertFrame } from "./alert-frame";
import { WarningIcon } from "../icons/Icons";

/* A labelled control: its label, the control, then the error when there is one, then the hint. The control is given
 * its id and what describes it, so a screen reader reads them together. Optional fields say so in `aside`; nothing is
 * starred. A field's own error is said under its control, never in the form's alert (operator, 2026-11-30). When to give
 * it `error` is the caller's, and the rule is one (R1 §2.1, R2 §10): once the field is left or the form sent, never while
 * someone is still typing it the first time.
 *
 * How the error looks (V8 closed on C, operator 2026-12-02): with nothing raw about it, the sentence as plain danger text
 * under the control, its warning icon before it; with something raw (`errorDetails`), a compact danger inline Alert there,
 * the sentence its title-less body, a quiet "Details" at the end of its first line opening a small sunken panel under it
 * (styles/components.css), and no × (operator, 2026-12-03): the error goes once the field is corrected, it is not a notice to
 * put away. The one exception to "every Alert has its ×" (T45), and the Field's own: it draws the Alert's look (AlertFrame,
 * inside the components module) rather than an Alert, so no prop can turn an Alert's × off. Either way the control is
 * aria-invalid and described by the sentence alone, never by the Details; without an error, what the control says of itself
 * (`invalid`) stays. */

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** What was raw about the error (a code, a provider's reply), closed behind "Details"; never the error itself. */
  errorDetails?: string;
  /** Something at the label's end: "(optional)", a link, a counter. */
  aside?: ReactNode;
  className?: string;
  children: ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
}

export function Field({ label, hint, error, errorDetails, aside, className, children }: FieldProps) {
  const auto = useId();
  const id = children.props.id ?? auto;
  const described = [error && id + "-error", hint && id + "-hint"].filter(Boolean).join(" ") || undefined;
  const control = isValidElement(children)
    ? cloneElement(children, { id, "aria-describedby": described, ...(error ? { "aria-invalid": true } : {}) })
    : children;
  return (
    <div className={cn("ui-field", className)} data-invalid={error ? true : undefined}>
      <div className="ui-field-head">
        <label className="ui-field-label" htmlFor={id}>{label}</label>
        {aside && <span className="ui-field-aside">{aside}</span>}
      </div>
      <div className="ui-field-control">
        {control}
        {error && <FieldError id={id + "-error"} details={errorDetails}>{error}</FieldError>}
        {hint && <p className="ui-field-hint" id={id + "-hint"}>{hint}</p>}
      </div>
    </div>
  );
}

/** The error under the control. `id` is what the control is described by: the sentence alone, so its Details are not read
 *  as part of it. With Details, the Alert's look without its ×: there while the error is, gone once it is corrected. */
function FieldError({ id, details, children }: { id: string; details?: string; children: ReactNode }) {
  if (details) {
    return <AlertFrame tone="danger" className="ui-field-alert" details={details} body={<span id={id}>{children}</span>} />;
  }
  return <div className="ui-field-error" id={id}><WarningIcon /><div className="ui-field-error-text">{children}</div></div>;
}
