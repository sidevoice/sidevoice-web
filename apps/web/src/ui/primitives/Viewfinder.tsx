import { useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";
import { CheckIcon, WarningIcon } from "../icons/Icons";
import { n } from "./qr-eyes";

/* What goes over a camera that scans a QR code. The camera is the host's, drawn behind the page, which shows it through; this
 * draws the rest, on the whole screen: the title and a line on what to do at the top, a window to aim at in the middle, its
 * corners a squircle's (the QR eyes' family, qr-eyes.ts, opened up for a window: straight-ish sides easing into round corners),
 * the brand's berenjena round it as a scrim cut to the squircle with its corners drawn on that edge, what came of it and the
 * actions at the foot (Cancel: secondary, words alone). Nothing else is drawn by the window. Its words are the caller's; its
 * palette is its own, Grafito's whatever the page's theme, since a camera is behind it, not the page.
 *
 * The states: idle (at rest, still), scanning (the corners breathe), found (they close into the whole frame, in mustard, the
 * one place the voice's colour is spent here, with a check in the middle), error (the danger's ink, a warning in the middle).
 * Nothing loops where motion is held still or reduced.
 *
 * `Viewfinder` is the picture alone (the catalogue's); `ViewfinderDialog` shows it over the camera: a modal dialog (Escape, and
 * the system's back where it is a dialog's cancel, end the scan, and go no further), the focus in it, and the page see-through:
 * `data-see-through` on the root makes the page and its body transparent and hides every layer but the viewfinder's
 * (styles/components.css). */

export type ViewfinderState = "idle" | "scanning" | "found" | "error";

export type ViewfinderProps = {
  state?: ViewfinderState;
  /** What it is, at the top of the screen. */
  title?: ReactNode;
  /** What to do, in a line under the title. */
  hint?: ReactNode;
  /** What came of it (found, error), under the window; said as it changes. */
  status?: ReactNode;
  /** Cancel while it scans (secondary, words alone; `autoFocus`: it takes the focus as the camera opens). */
  actions?: ReactNode;
  className?: string;
};

/** The window's outline: |x|⁵ + |y|⁵ = 1 over the square 0–100 (a squircle a little squarer than the QR's eyes, |x|⁴, which
 *  sit seven modules wide: a window is wider), as a closed path from the middle of its right side, clockwise; fine enough to
 *  stay smooth at any size a screen draws it. With `pathLength` 100 its corners are at 12.5, 37.5, 62.5 and 87.5. */
const SQUIRCLE = (() => {
  const steps = 240, power = 5;
  const points = Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * 2 * Math.PI, cos = Math.cos(t), sin = Math.sin(t);
    return `${n(50 + 50 * Math.sign(cos) * Math.abs(cos) ** (2 / power))} ${n(50 + 50 * Math.sign(sin) * Math.abs(sin) ** (2 / power))}`;
  });
  return `M${points.join("L")}z`;
})();
/** Everything round the window, far past any screen, and the window: filled even-odd, the scrim with its squircle hole. */
const SCRIM = `M-4000 -4000H4100V4100H-4000Z${SQUIRCLE}`;

/** The window: the scrim round it, its corners, and found's check or error's warning. */
function Window({ state }: { state: ViewfinderState }) {
  const badge = state === "found" ? <CheckIcon /> : state === "error" ? <WarningIcon /> : null;
  return (
    <span className="ui-viewfinder-window" aria-hidden>
      <svg className="ui-viewfinder-scrim" viewBox="0 0 100 100" focusable="false"><path d={SCRIM} fillRule="evenodd" /></svg>
      <span className="ui-viewfinder-frame"><svg viewBox="0 0 100 100" focusable="false"><path d={SQUIRCLE} pathLength={100} /></svg></span>
      {badge && <span className="ui-viewfinder-badge" key={state}>{badge}</span>}
    </span>
  );
}

type Ids = { title: string; hint: string };

export function Viewfinder({ state = "scanning", title, hint, status, actions, className, ids }: ViewfinderProps & {
  /** Its title's and line's ids, given by the dialog that is named and described by them. */
  ids?: Ids;
}) {
  const own = useId();
  const named = ids ?? { title: own + "-title", hint: own + "-hint" };
  return (
    <div className={cn("ui-viewfinder", className)} data-state={state} data-theme="dark">
      {(title || hint) && (
        <div className="ui-viewfinder-head">
          {title && <h2 className="ui-viewfinder-title" id={named.title}>{title}</h2>}
          {hint && <p className="ui-viewfinder-hint" id={named.hint}>{hint}</p>}
        </div>
      )}
      <Window state={state} />
      <p className="ui-viewfinder-status" role="status">{status}</p>
      {actions && <div className="ui-viewfinder-actions">{actions}</div>}
    </div>
  );
}

/** The page see-through while `on`: the root says so, the stylesheet does the rest. */
function useSeeThrough(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.setAttribute("data-see-through", "screen");
    return () => { if (root.getAttribute("data-see-through") === "screen") root.removeAttribute("data-see-through"); };
  }, [on]);
}

export type ViewfinderDialogProps = ViewfinderProps & {
  /** Ends the scan: Escape, the system's back where it is a dialog's cancel (its own Cancel is in `actions`). */
  onCancel: () => void;
  /** Its name when it has no title to be named by. */
  label?: string;
};

/** The viewfinder over the whole screen: a modal of its own, on the page's body, so Escape ends the scan, the focus stays in it
 *  (on its Cancel, which takes it as it opens: give it `autoFocus`) and the page behind is inert and hidden while the camera shows
 *  through. Open while it is drawn: what starts the scan draws it, what ends the scan takes it away. Its cancel (Escape, the
 *  system's back) goes no further than it (React would carry the key and the cancel up through the portal to whatever drew it). */
export function ViewfinderDialog({ onCancel, label, className, ...viewfinder }: ViewfinderDialogProps) {
  const id = useId();
  const ids = { title: id + "-title", hint: id + "-hint" };
  const [node, setNode] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    if (!node) return;
    // Where a browser has no modal dialog (an old engine, a test's DOM), it is shown open all the same.
    if (!node.open) typeof node.showModal === "function" ? node.showModal() : node.setAttribute("open", "");
    return () => { if (node.open) typeof node.close === "function" ? node.close() : node.removeAttribute("open"); };
  }, [node]);
  useSeeThrough(!!node);
  return createPortal(
    <dialog ref={setNode} className={cn("ui-viewfinder-dialog", className)} aria-labelledby={viewfinder.title ? ids.title : undefined}
      aria-label={viewfinder.title ? undefined : label} aria-describedby={viewfinder.hint ? ids.hint : undefined}
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onCancel(); }}
      onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
      <Viewfinder {...viewfinder} ids={ids} />
    </dialog>,
    document.body,
  );
}
