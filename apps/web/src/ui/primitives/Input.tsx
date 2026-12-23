import { forwardRef, useCallback, useLayoutEffect, useRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "../lib/cn";

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  size?: "sm" | "md" | "lg";
  invalid?: boolean;
  /** Inside the box at its start, never taking the pointer (a search's magnifier). */
  leading?: ReactNode;
  /** Inside the box at its end (a search's clear ×: an IconButton xs, shown only while there is a value). */
  trailing?: ReactNode;
  /** The box's own class when it has slots (its layout in the page); `className` stays the input's. */
  boxClassName?: string;
};

/* One box for every field (ds-polish/input.md): 32/40/48 high, a fine edge, the same as a select, a hair of sunk inside; focus is one 2px ring
 * on the border with a soft halo outside. Slots put an icon or an action inside it, the text making room for them. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, size = "md", invalid, leading, trailing, boxClassName, ...props }, ref) {
  const input = <input ref={ref} className={cn("ui-input", size === "sm" && "ui-control--sm", size === "lg" && "ui-control--lg", className)} aria-invalid={invalid || undefined} {...props} />;
  if (!leading && trailing === undefined) return input;
  return (
    <span className={cn("ui-input-box", boxClassName)} data-size={size} data-leading={leading ? "" : undefined} data-trailing={trailing !== undefined ? "" : undefined}>
      {leading && <span className="ui-input-leading" aria-hidden>{leading}</span>}
      {input}
      {trailing !== undefined && <span className="ui-input-trailing">{trailing}</span>}
    </span>
  );
});

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  /** Rows it never shrinks below, and rows past which it scrolls instead of growing. */
  minRows?: number;
  maxRows?: number;
  invalid?: boolean;
  /** Inside the box at its top end (an action on what is written: the pairing code's Scan, an IconButton md); the text keeps
   *  clear of it. */
  trailing?: ReactNode;
  /** The box's own class when it has a slot (its layout in the page); `className` stays the textarea's. */
  boxClassName?: string;
};

/* A text box that grows with what is written in it, up to `maxRows`, and is never resized by hand. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ className, minRows = 3, maxRows = 10, invalid, onInput, value, trailing, boxClassName, ...props }, ref) {
  const own = useRef<HTMLTextAreaElement | null>(null);
  const setRef = useCallback((node: HTMLTextAreaElement | null) => {
    own.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }, [ref]);
  const fit = useCallback(() => {
    const node = own.current;
    if (!node) return;
    const style = getComputedStyle(node);
    const line = parseFloat(style.lineHeight) || 20;
    const chrome = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    node.style.height = "auto";
    const height = Math.min(Math.max(node.scrollHeight + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth), minRows * line + chrome), maxRows * line + chrome);
    node.style.height = height + "px";
    node.style.overflowY = node.scrollHeight > height ? "auto" : "hidden";
  }, [minRows, maxRows]);
  useLayoutEffect(fit, [fit, value]);
  // Measured while hidden (a closed panel, display none) it has no width and no height to go by; measured again
  // whenever its width changes — shown, a panel sliding in, a window resized — it never sits at a stale height.
  useLayoutEffect(() => {
    const node = own.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let width = node.clientWidth;
    const observer = new ResizeObserver(() => {
      if (node.clientWidth === width) return;
      width = node.clientWidth;
      fit();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [fit]);
  const textarea = <textarea ref={setRef} rows={minRows} value={value} className={cn("ui-textarea", className)} aria-invalid={invalid || undefined}
    onInput={(event) => { fit(); onInput?.(event); }} {...props} />;
  if (trailing === undefined) return textarea;
  return <span className={cn("ui-textarea-box", boxClassName)}>{textarea}<span className="ui-textarea-trailing">{trailing}</span></span>;
});
