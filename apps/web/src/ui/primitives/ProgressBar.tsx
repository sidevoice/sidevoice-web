import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { cn } from "../lib/cn";
import { formatBytes } from "../lib/bytes";
import { uiFormatLocale, uiText } from "../text";
import { CheckIcon, PauseIcon, WarningIcon } from "../icons/Icons";
import { VisuallyHidden } from "./VisuallyHidden";

/** Where the work stands, in the status colours (ui/primitives/status.ts): `active` it moves (the accent; its words grey,
 *  on its way), `paused` it holds — paused, or nothing arrives — (amber: something may need doing), `done` (green, the
 *  fill complete), `failed` (red, the fill where it stopped). Each but active says so with an icon and a word as well. */
export type ProgressState = "active" | "paused" | "done" | "failed";

/** How the value is said: bytes of the total ("120 MB of 480 MB"; `value` and `max` in bytes), or a percentage ("25%"). The
 *  rule (decided 2026-12-03): an amount whenever there is one to measure — bytes for what downloads, `valueText` for another
 *  amount ("12 s left") — and the percentage only where nothing measurable is known (a fraction alone). */
export type ProgressUnits = "percent" | "bytes";

export type ProgressBarProps = {
  /** What is in progress ("Downloading whisper-small"): at the head's start, and the bar's accessible name. */
  label: string;
  /** How far, from 0 to `max`; none while that is not known: the bar is indeterminate, a segment that moves. */
  value: number | null;
  /** The whole of it: 1 by default (`value` a fraction); the total bytes with `units="bytes"`. */
  max?: number;
  units?: ProgressUnits;
  /** Says the value in other words than `units` ("12 s left", "Step 2 of 3"); also what assistive technology hears. */
  valueText?: string;
  state?: ProgressState;
  /** The state's word other than its own ("No data is arriving" for a download that holds). */
  stateText?: string;
  /** md: a 6px track under sm text; sm: 4px under xs text. */
  size?: "sm" | "md";
  /** The label for assistive technology only, where words beside the bar already say it; the value stays in sight. */
  hideLabel?: boolean;
  /** The track alone: label and value for assistive technology only. */
  compact?: boolean;
  /** What a screen reader hears of it, politely — as it reaches 25, 50 and 75%, as its state changes, and as its label
   *  does (the next step) — never every figure, and never on its first showing (what started is said by whatever started
   *  it). True: in a live region of its own. "enclosing": the bar sits inside a live region of its own caller's, which
   *  says the label as it changes; the bar writes its quarters and states there as plain text, so one region speaks.
   *  False: nothing, where something beside it says how it goes already, or where speech would talk over it. */
  announce?: boolean | "enclosing";
  /** The label's id, for something else the bar describes (`aria-describedby`). */
  labelId?: string;
  id?: string;
  className?: string;
};

const ICON = { paused: PauseIcon, done: CheckIcon, failed: WarningIcon } as const;
const WORD = { paused: "ui.progress.paused", done: "ui.progress.done", failed: "ui.progress.failed" } as const;

/** How long what was said stays in the region. */
export const ANNOUNCED_MS = 5000;

/** The least of the track a figure above 0 fills: a dot of it, never nothing. */
const LEAST = 0.015;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** A percentage in the interface's language ("42%", "42 %"): one formatter per language, not one per figure. */
const percentFormats = new Map<string, Intl.NumberFormat>();
function percentText(percent: number) {
  const locale = uiFormatLocale() ?? "";
  let format = percentFormats.get(locale);
  if (!format) percentFormats.set(locale, format = new Intl.NumberFormat(locale || undefined, { style: "percent" }));
  return format.format(percent / 100);
}

/* How far something has got, the same everywhere (ds R1 §6.3): a head — the label at its start, the value text at its end
 * (with the state's icon and word once it is not simply moving) — over a track in the sunken surface. The value text is
 * hidden from assistive technology, which hears it as the bar's aria-valuetext; the label names the bar. A figure
 * that goes down jumps rather than running the fill back. Motion and colours: styles/components.css. */
export function ProgressBar({ label, value, max = 1, units = "percent", valueText, state = "active", stateText, size = "md",
  hideLabel = false, compact = false, announce = true, labelId, id, className }: ProgressBarProps) {
  const t = uiText;
  const ownId = useId();
  const nameId = labelId ?? ownId + "-label";
  const done = state === "done";
  // Done is the whole of it, figure or not; a figure that is not one (NaN, an infinity) is none.
  const fraction = done ? 1 : value != null && Number.isFinite(value) && max > 0 && Number.isFinite(max) ? clamp(value / max) : null;
  const percent = fraction == null ? null : Math.floor(fraction * 100 + 1e-6);
  const shownValue = valueText ?? (fraction == null ? ""
    : units === "bytes" ? t("ui.progress.amount", { done: formatBytes(fraction * max, uiFormatLocale()), total: formatBytes(max, uiFormatLocale()) })
    : percentText(percent!));
  const word = stateText ?? (state === "active" ? "" : t(WORD[state]));
  // Done says only that; paused and failed say it before where they stopped.
  const text = done ? word : [word, shownValue].filter(Boolean).join(" · ");
  const Icon = state === "active" ? null : ICON[state];

  // A figure lower than the last runs no fill back: it jumps (data-back drops the transition for that one render).
  const last = useRef<number | null>(null);
  const back = fraction != null && last.current != null && fraction < last.current;
  useEffect(() => { last.current = fraction; }, [fraction]);

  // What a screen reader hears: a quarter reached, a state changed, the next step; never on the first render.
  const own = announce === true, enclosed = announce === "enclosing";
  const [said, setSaid] = useState("");
  const quarter = percent == null ? null : Math.min(3, Math.floor(percent / 25));
  // In its own region, the label with it; in its caller's, which says the label, the rest alone.
  const spoken = own ? (text ? t("ui.progress.announce", { label, value: text }) : label) : text;
  const seen = useRef<{ quarter: number | null; state: ProgressState; label: string } | null>(null);
  const latest = useRef(spoken);
  useEffect(() => { latest.current = spoken; });
  useEffect(() => {
    const before = seen.current;
    seen.current = { quarter, state, label };
    if (!(own || enclosed) || !before) return;
    // The next step: its own region says it; the caller's says it already, and what this one said of the last is stale.
    if (label !== before.label) { setSaid(own ? latest.current : ""); return; }
    const reached = state === "active" && quarter != null && before.quarter != null && quarter > before.quarter;
    if (reached || state !== before.state) setSaid(latest.current);
  }, [own, enclosed, quarter, state, label]);
  // Said, it goes after a while: a screen reader browsing the page later never comes upon a figure gone stale.
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), ANNOUNCED_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const iconSize = size === "sm" ? 12 : 14;
  const shown = fraction == null ? null : fraction > 0 ? Math.max(LEAST, fraction) : 0;
  return (
    <div className={cn("ui-progress", className)} id={id} data-size={size} data-state={state}
      data-indeterminate={fraction == null || undefined} data-compact={compact || undefined}>
      {/* The head keeps its line while nothing is in it yet (a hidden label, no figure): nothing below moves when one comes. */}
      {compact ? <VisuallyHidden id={nameId}>{label}</VisuallyHidden>
        : <div className="ui-progress-head">
          <span className={cn("ui-progress-label", hideLabel && "sr-only")} id={nameId}>{label}</span>
          {text && <span className="ui-progress-value" aria-hidden>
            {Icon && <Icon key={state} size={iconSize} className="ui-progress-icon" />}
            {word && <span className="ui-progress-state">{word}</span>}
            {word && !done && shownValue && <span className="ui-progress-amount">{" · " + shownValue}</span>}
            {!word && <span className="ui-progress-amount">{shownValue}</span>}
          </span>}
        </div>}
      <div className="ui-progress-track" role="progressbar" aria-labelledby={nameId} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={percent ?? undefined} aria-valuetext={text || undefined}>
        {/* The waiting segment and the fill are two elements: the segment resized to the first figure would run back
            from its own width before moving on. */}
        {shown == null ? <span key="segment" className="ui-progress-segment" />
          : <span key="fill" className="ui-progress-fill" data-back={back || undefined} data-empty={shown === 0 || undefined}
            style={{ "--p": shown } as CSSProperties} />}
      </div>
      {own && <VisuallyHidden aria-live="polite" aria-atomic="true">{said}</VisuallyHidden>}
      {enclosed && <VisuallyHidden>{said}</VisuallyHidden>}
    </div>
  );
}
