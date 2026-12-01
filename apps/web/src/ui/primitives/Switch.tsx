import { forwardRef, useState, type ButtonHTMLAttributes } from "react";
import { cn } from "../lib/cn";

type SwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** md (40×24) in a settings row; sm (32×20) in a dense one. */
  size?: "sm" | "md";
};

/* An on/off setting that applies at once. Something that waits for Save is a checkbox, not this. The thumb's in-flight
 * squash (styles/components.css) plays only once the person has changed it (`data-touched`), never as the page draws. */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  function Switch({ checked, onChange, size = "md", className, ...props }, ref) {
    const [touched, setTouched] = useState(false);
    return (
      <button ref={ref} type="button" role="switch" aria-checked={checked} data-touched={touched || undefined}
        className={cn("ui-switch", size === "sm" && "ui-switch--sm", className)}
        onClick={() => { setTouched(true); onChange(!checked); }} {...props}>
        <span className="ui-switch-thumb" aria-hidden>
          <svg className="ui-switch-check" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.2 5 8.5l4.5-5" /></svg>
        </span>
      </button>
    );
  });
