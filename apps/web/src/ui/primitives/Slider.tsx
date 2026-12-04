import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "../lib/cn";
import { RestoreIcon } from "../icons/Icons";
import { IconButton } from "./IconButton";

/** The most steps whose texts the value's room measures by itself; past it, the two ends' (a long range's widest text is
 *  nearly always at one of them). */
const MEASURED_STEPS = 100;

export type SliderProps = {
  /** The range input's: what a Row's label (`htmlFor`) names. */
  id?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onValueChange(value: number): void;
  /** What a value reads as ("−6 dB", "every 7–10 s"): at the track's end, and what assistive technology hears. Without it,
   *  the number. */
  format?(value: number): string;
  /** The value's words for assistive technology only. */
  hideValue?: boolean;
  /** Every text the value's room must hold without growing. By default its own: `format` of every step (up to
   *  MEASURED_STEPS, then the two ends). Sliders in one group pass one list, so their tracks are one length. */
  sizeTo?: readonly string[];
  /** The setting's own value, the one its hint calls normal: the fill runs from it to the thumb, either way, and a notch
   *  marks it, so at normal the track is at rest, with no fill. Without it the fill runs from the start. */
  normal?: number;
  /** With `normal`: ↺ at the end, named this (its tooltip too), brings the value back to it. Absent at normal, its room kept. */
  restoreLabel?: string;
  restoreId?: string;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  className?: string;
};

/* A value on a range, dragged or stepped with the keys (M1 §4 Slider). A native range input does the work — the keys, touch,
 * what assistive technology hears — laid unseen over the drawn slider: a track in the sunken surface with its hairline (the
 * ProgressBar's), the accent fill, and a white thumb with its own depth (the Switch's). The value's words at its end, muted,
 * holding the room of the widest they can be, so the track never resizes as it moves. With `normal`, the fill runs from
 * there and a notch marks it; with `restoreLabel` too, ↺ (an IconButton) comes in beside the value once it leaves normal,
 * and puts the focus back on the slider when pressed. A key or ↺ glides the thumb on the standard spring; a drag follows
 * the pointer at once. Look and motion: styles/components.css. */
export function Slider({ id, value, min, max, step = 1, onValueChange, format, hideValue = false, sizeTo, normal, restoreLabel, restoreId,
  disabled = false, className, ...aria }: SliderProps) {
  const input = useRef<HTMLInputElement>(null);
  // While a pointer drags it, the thumb and the fill follow it at once (no glide that would trail the finger).
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!dragging) return;
    const done = () => setDragging(false);
    window.addEventListener("pointerup", done);
    window.addEventListener("pointercancel", done);
    return () => { window.removeEventListener("pointerup", done); window.removeEventListener("pointercancel", done); };
  }, [dragging]);
  const span = max - min;
  const fraction = (at: number) => (span > 0 && Number.isFinite(at) ? Math.min(1, Math.max(0, (at - min) / span)) : 0);
  const p = fraction(value);
  const o = normal === undefined ? 0 : fraction(normal);
  const words = (at: number) => (format ? format(at) : String(at));
  const text = words(value);
  const steps = step > 0 ? Math.floor(span / step + 1e-9) : 0;
  const sizes = sizeTo ?? (steps <= MEASURED_STEPS ? Array.from({ length: steps + 1 }, (_, i) => words(min + i * step)) : [words(min), words(max)]);
  const atNormal = normal !== undefined && value === normal;
  const restorable = normal !== undefined && restoreLabel !== undefined;
  return (
    <span className={cn("ui-slider", className)} data-disabled={disabled || undefined} data-dragging={dragging || undefined}
      data-normal={normal !== undefined || undefined} style={{ "--p": p, "--o": o, "--d": p - o } as CSSProperties}>
      <span className="ui-slider-control">
        <input ref={input} type="range" className="ui-slider-input" id={id} min={min} max={max} step={step} value={value} disabled={disabled}
          aria-valuetext={format ? text : undefined} {...aria}
          // The main button only: another (a context menu) may never be let go of where this hears it.
          onPointerDown={(event) => { if (!(event.button > 0)) setDragging(true); }} onBlur={() => setDragging(false)}
          onChange={(event) => onValueChange(Number(event.target.value))} />
        {/* After the input: its hover and focus reach the thumb (styles/components.css). */}
        <span className="ui-slider-visual" aria-hidden>
          <span className="ui-slider-track"><span className="ui-slider-fill" /></span>
          {normal !== undefined && <span className="ui-slider-notch" />}
          <span className="ui-slider-rail"><span className="ui-slider-thumb" /></span>
        </span>
      </span>
      {/* Seen only: assistive technology hears it as the input's value text. The other texts hold its room unseen, drawn by
          the stylesheet from an attribute: no second copy of any words in the page. */}
      {!hideValue && <span className="ui-slider-value" aria-hidden>
        <span className="ui-slider-value-text">{text}</span>
        {sizes.map((size, i) => <span key={i} className="ui-slider-value-size" data-size={size} />)}
      </span>}
      {restorable && <span className="ui-slider-restore" data-shown={!atNormal || undefined}>
        <IconButton size="sm" label={restoreLabel} id={restoreId} disabled={disabled || atNormal}
          onClick={() => { onValueChange(normal); input.current?.focus(); }}><RestoreIcon /></IconButton>
      </span>}
    </span>
  );
}
