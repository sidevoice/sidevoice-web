import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { cn } from "../../lib/cn";
import { formatBytes } from "../../lib/bytes";
import { uiLocale } from "../../i18n/locale";
import { translator } from "../../i18n/translator";
import { CheckIcon, PauseIcon, WarningIcon } from "./Icons";

/** Where the work stands, in the status colours (components/ui/status.ts): `active` it moves (the accent; its words grey,
 *  on its way), `paused` it holds — paused, or nothing arrives — (amber: something may need doing), `done` (green, the
 *  fill complete), `failed` (red, the fill where it stopped). Each but active says so with an icon and a word as well. */
export type ProgressState = "active" | "paused" | "done" | "failed";

/** How the value is said: a percentage ("25%"), or bytes of the total ("120 MB of 480 MB"; `value` and `max` in bytes). */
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
  /** The label for assistive technology only, where the words beside the bar already say it (a Try button); the value
   *  stays in sight. */
  hideLabel?: boolean;
  /** The track alone: label and value for assistive technology only. */
  compact?: boolean;
  /** Says to a screen reader, politely, as it reaches 25, 50 and 75% and as its state changes — never every figure. Off
   *  where something beside it says how it goes already, or where speech would talk over it (a sound being tried). Its
   *  start is the caller's to say, as the caller knows what started. */
  announce?: boolean;
  /** The label's id, for something the bar describes (`aria-describedby` on its Cancel). */
  labelId?: string;
  id?: string;
  className?: string;
};

const ICON = { paused: PauseIcon, done: CheckIcon, failed: WarningIcon } as const;
const WORD = { paused: "ui.progress.paused", done: "ui.progress.done", failed: "ui.progress.failed" } as const;

/** How long what was said stays in the polite region. */
export const ANNOUNCED_MS = 5000;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/* How far something has got, the same everywhere (ds R1 §6.3): a head — the label at its start, the value text at its end
 * (with the state's icon and word once it is not simply moving) — over a track in the sunken surface. The value text is
 * hidden from assistive technology, which hears it as the bar's aria-valuetext; the label names the bar. A figure
 * that goes down jumps rather than running the fill back. Motion and colours: ui.css. */
export function ProgressBar({ label, value, max = 1, units = "percent", valueText, state = "active", stateText, size = "md",
  hideLabel = false, compact = false, announce = true, labelId, id, className }: ProgressBarProps) {
  const t = translator();
  const ownId = useId();
  const nameId = labelId ?? ownId + "-label";
  const done = state === "done";
  // Done is the whole of it, figure or not.
  const fraction = done ? 1 : value != null && max > 0 ? clamp(value / max) : null;
  const percent = fraction == null ? null : Math.floor(fraction * 100 + 1e-6);
  const amount = fraction == null ? ""
    : units === "bytes" ? t("ui.progress.amount", { done: formatBytes(fraction * max), total: formatBytes(max) })
    : new Intl.NumberFormat(uiLocale(), { style: "percent" }).format(percent! / 100);
  const shownValue = valueText ?? amount;
  const word = stateText ?? (state === "active" ? "" : t(WORD[state]));
  // Done says only that; paused and failed say it before where they stopped.
  const text = done ? word : [word, shownValue].filter(Boolean).join(" · ");
  const Icon = state === "active" ? null : ICON[state];

  // A figure lower than the last runs no fill back: it jumps (data-back drops the transition for that one render).
  const last = useRef<number | null>(null);
  const back = fraction != null && last.current != null && fraction < last.current;
  useEffect(() => { last.current = fraction; }, [fraction]);

  // What a screen reader hears, at a quarter reached or a state changed; never on the first render.
  const [said, setSaid] = useState("");
  const quarter = percent == null ? null : Math.min(3, Math.floor(percent / 25));
  const spoken = text ? t("ui.progress.announce", { label, value: text }) : label;
  const seen = useRef<{ quarter: number | null; state: ProgressState } | null>(null);
  const latest = useRef(spoken);
  useEffect(() => { latest.current = spoken; });
  useEffect(() => {
    const before = seen.current;
    seen.current = { quarter, state };
    if (!announce || !before) return;
    const reached = state === "active" && quarter != null && before.quarter != null && quarter > before.quarter;
    if (reached || state !== before.state) setSaid(latest.current);
  }, [announce, quarter, state]);
  // Said, it goes after a while: a screen reader browsing the page later never comes upon a figure gone stale.
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), ANNOUNCED_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const iconSize = size === "sm" ? 12 : 14;
  return (
    <div className={cn("ui-progress", className)} id={id} data-size={size} data-state={state}
      data-indeterminate={fraction == null || undefined} data-compact={compact || undefined}>
      {compact || (hideLabel && !text) ? <span className="sr-only" id={nameId}>{label}</span>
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
        {fraction == null ? <span key="segment" className="ui-progress-segment" />
          : <span key="fill" className="ui-progress-fill" data-back={back || undefined} data-empty={fraction === 0 || undefined}
            style={{ "--p": fraction } as CSSProperties} />}
      </div>
      {announce && <span className="sr-only" aria-live="polite" aria-atomic="true">{said}</span>}
    </div>
  );
}
