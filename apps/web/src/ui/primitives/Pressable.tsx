import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../lib/cn";

export type PressableProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Its content's shape, which the washes and the ring follow: "rounded" (a tile, a heading: the medium radius) or "circle"
   *  (an avatar). Without it, square corners. */
  shape?: "rounded" | "circle";
};

/* A button whose look is its content (M1 §4 Pressable): an avatar that opens a menu, a heading that opens its details, a tile
 * drawn as a picture of what it chooses. It brings none of a button's own look — no fill, edge, padding or type of its own —
 * only what every control answers with (`ui-state`): the theme's wash on hover and on press, over whatever it is, and the
 * keyboard's ring, both in its content's shape. Everything else is a real button's: a press by click, Enter or Space, focus
 * in the tab order, disabled. An action with words or an icon of its own is a Button or an IconButton, never this. Look:
 * styles/components.css. */
export const Pressable = forwardRef<HTMLButtonElement, PressableProps>(function Pressable({ type = "button", shape, className, ...props }, ref) {
  return <button ref={ref} type={type} {...props} className={cn("ui-pressable ui-state", className)} data-shape={shape} />;
});
