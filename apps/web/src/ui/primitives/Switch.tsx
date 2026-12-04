import { forwardRef, useCallback, useRef, useState, type ButtonHTMLAttributes, type PointerEvent } from "react";
import { cn } from "../lib/cn";
import { useSwitchDrag } from "./thumb-drag";

type SwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** md (40×24) in a settings row; sm (32×20) in a dense one. */
  size?: "sm" | "md";
};

/* An on/off setting that applies at once. Something that waits for Save is a checkbox, not this. The thumb's in-flight
 * squash (styles/components.css) plays only once the person has changed it (`data-touched`), never as the page draws. Its
 * thumb can be dragged (thumb-drag.ts): moved, it follows the pointer across the track, which says which way it would land;
 * let go, it lands on the nearer side and the switch takes that value. A click, Space and Enter toggle it as before. */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  function Switch({ checked, onChange, size = "md", className, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture, ...props }, ref) {
    const [touched, setTouched] = useState(false);
    const track = useRef<HTMLButtonElement | null>(null);
    const setRef = useCallback((node: HTMLButtonElement | null) => {
      track.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    }, [ref]);
    const drag = useSwitchDrag({ track, checked, choose: (on) => { setTouched(true); onChange(on); } });
    // A caller's own pointer handlers still hear every event, after the drag's.
    const both = (mine: (event: PointerEvent<HTMLButtonElement>) => void, theirs?: (event: PointerEvent<HTMLButtonElement>) => void) =>
      (event: PointerEvent<HTMLButtonElement>) => { mine(event); theirs?.(event); };
    return (
      <button ref={setRef} type="button" role="switch" aria-checked={checked} data-touched={touched || undefined}
        className={cn("ui-switch", size === "sm" && "ui-switch--sm", className)}
        onClick={() => { if (drag.dragged()) return; setTouched(true); onChange(!checked); }}
        onPointerDown={both(drag.handlers.onPointerDown, onPointerDown)} onPointerMove={both(drag.handlers.onPointerMove, onPointerMove)}
        onPointerUp={both(drag.handlers.onPointerUp, onPointerUp)} onPointerCancel={both(drag.handlers.onPointerCancel, onPointerCancel)}
        onLostPointerCapture={both(drag.handlers.onLostPointerCapture, onLostPointerCapture)} {...props}>
        <span className="ui-switch-thumb" aria-hidden>
          <svg className="ui-switch-check" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.2 5 8.5l4.5-5" /></svg>
        </span>
      </button>
    );
  });
