import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";
import { CheckIcon, WarningIcon } from "../icons/Icons";
import { n } from "./qr-eyes";

/* What goes over a camera that scans a QR code (a machine's pairing code, on a phone). The camera is the host's, drawn behind the
 * page, which shows it through; this draws the rest: a window to aim at, its corners a squircle's (the QR's own eye shape,
 * qr-eyes.ts, opened up for a window: straight-ish sides easing into round corners), the brand's berenjena round it, what to
 * do in a line and its actions (Cancel: secondary, words alone). Its words are the caller's; its palette is its own, Grafito's
 * whatever the page's theme, since a camera is behind it, not the page.
 *
 * Two surrounds:
 *  - `screen`: the whole screen (ViewfinderDialog, a modal): the title and the line at the top, the window, what came of it,
 *    the actions at the foot; the scrim round the window is cut to the squircle, its corners drawn on that edge.
 *  - `card`: a box in its card (the pairing form's "scan first"): at rest the berenjena card with a lens and what waits in it
 *    (`mark`), the line under it and the way to start; scanning, the camera shows through the window and the box paints the
 *    colour it sits on everywhere round itself, so only the window is open (ViewfinderDialog's whole-screen rule, for a box).
 * The states: idle (at rest, still), scanning (the corners breathe), found (they close into the whole frame, in mustard, the
 * one place the voice's colour is spent here, with a check in the middle), error (the danger's ink, a warning in the middle).
 * Nothing loops where motion is held still or reduced.
 *
 * While a viewfinder shows the camera, the page is see-through: `data-see-through` on the root (`screen` or `card`) makes the
 * page and its body transparent and hides every layer but the one it is in (styles/components.css). */

export type ViewfinderState = "idle" | "scanning" | "found" | "error";

export type ViewfinderProps = {
  state?: ViewfinderState;
  surround?: "screen" | "card";
  /** What it is, at the top of the screen (a card has none: what it sits in says it). */
  title?: ReactNode;
  /** What to do, in a line: under the title, or under a card's window (out of sight while a card scans). */
  hint?: ReactNode;
  /** What came of it (found, error), under the window; said as it changes. */
  status?: ReactNode;
  /** What waits by the window (the mascot): perched on its top edge on the screen; in a card's lens at rest. */
  mark?: ReactNode;
  /** Cancel while it scans (secondary, words alone); a card's way to start at rest. */
  actions?: ReactNode;
  /** A card's region name while the camera shows through it. */
  label?: string;
  /** A card's Escape while it scans (the screen's is its dialog's own cancel). */
  onCancel?: () => void;
  /** A picture of it (the catalogue's): nothing is done to the page — never see-through, no Escape taken, nothing painted round
   *  a card. */
  picture?: boolean;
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

/** The window: the scrim round it (the screen's), its corners, what waits by it, and found's check or error's warning. */
function Window({ state, surround, mark }: Pick<ViewfinderProps, "mark"> & { state: ViewfinderState; surround: "screen" | "card" }) {
  const badge = state === "found" ? <CheckIcon /> : state === "error" ? <WarningIcon /> : null;
  return (
    <span className="ui-viewfinder-window" aria-hidden>
      {surround === "screen" && <svg className="ui-viewfinder-scrim" viewBox="0 0 100 100" focusable="false"><path d={SCRIM} fillRule="evenodd" /></svg>}
      <span className="ui-viewfinder-frame"><svg viewBox="0 0 100 100" focusable="false"><path d={SQUIRCLE} pathLength={100} /></svg></span>
      {mark && <span className="ui-viewfinder-mark">{mark}</span>}
      {badge && <span className="ui-viewfinder-badge" key={state}>{badge}</span>}
    </span>
  );
}

/** The colour a box sits on (a dialog's surface, the setup's page): the first of its ancestors that paints one. */
function groundOf(node: HTMLElement) {
  for (let at = node.parentElement; at; at = at.parentElement) {
    const colour = getComputedStyle(at).backgroundColor;
    if (colour && colour !== "transparent" && !/rgba\(.*,\s*0\)$/.test(colour)) return colour;
  }
  return "";
}

/** The page see-through while `on`: the root says how (`screen`, `card`), the stylesheet does the rest. */
function useSeeThrough(on: boolean, how: "screen" | "card") {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.setAttribute("data-see-through", how);
    return () => { if (root.getAttribute("data-see-through") === how) root.removeAttribute("data-see-through"); };
  }, [on, how]);
}

export function Viewfinder({ state = "scanning", surround = "card", title, hint, status, mark, actions, label, onCancel, picture = false, className, ids }: ViewfinderProps & {
  /** Its title's and line's ids, given by the dialog that is named and described by them. */
  ids?: { title: string; hint: string };
}) {
  const own = useId();
  const titleId = ids?.title ?? own + "-title", hintId = ids?.hint ?? own + "-hint";
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef(onCancel);
  useEffect(() => { cancel.current = onCancel; });
  // A card scanning: the colour round it read before its ancestors go transparent and painted round it, then (not a picture)
  // the page see-through and Escape its.
  const groundedCard = surround === "card" && state === "scanning";
  const cardScanning = groundedCard && !picture;
  const [ground, setGround] = useState("");
  useEffect(() => {
    const node = box.current;
    if (groundedCard && node) setGround(groundOf(node) || getComputedStyle(document.documentElement).getPropertyValue("--sv-surface").trim() || "#ffffff");
  }, [groundedCard]);
  useEffect(() => {
    if (!cardScanning) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !cancel.current) return;
      event.preventDefault(); event.stopPropagation(); cancel.current();
    };
    document.addEventListener("keydown", escape, true);
    return () => document.removeEventListener("keydown", escape, true);
  }, [cardScanning]);
  useSeeThrough(cardScanning && ground !== "", "card");
  return (
    <div ref={box} className={cn("ui-viewfinder", className)} data-surround={surround} data-state={state} data-theme="dark"
      data-ground={(groundedCard && ground !== "") || undefined} data-see-through={cardScanning || undefined}
      role={cardScanning ? "region" : undefined} aria-label={cardScanning ? label : undefined}
      style={groundedCard && ground ? { "--ui-viewfinder-ground": ground } as CSSProperties : undefined}>
      {surround === "card" && <>
        <span className="ui-viewfinder-ground" aria-hidden />
        <span className="ui-viewfinder-clip" aria-hidden><svg className="ui-viewfinder-scrim" viewBox="0 0 100 100" focusable="false"><path d={SCRIM} fillRule="evenodd" /></svg></span>
      </>}
      {surround === "screen" && (title || hint) && (
        <div className="ui-viewfinder-head">
          {title && <h2 className="ui-viewfinder-title" id={titleId}>{title}</h2>}
          {hint && <p className="ui-viewfinder-hint" id={hintId}>{hint}</p>}
        </div>
      )}
      <Window state={state} surround={surround} mark={mark} />
      {surround === "card" && hint && <p className="ui-viewfinder-hint" id={hintId}>{hint}</p>}
      <p className="ui-viewfinder-status" role="status">{status}</p>
      {actions && <div className="ui-viewfinder-actions">{actions}</div>}
    </div>
  );
}

export type ViewfinderDialogProps = Omit<ViewfinderProps, "surround" | "label" | "onCancel" | "picture"> & {
  /** Ends the scan: its actions' Cancel, Escape, the system's back where it is a dialog's cancel. */
  onCancel: () => void;
  /** Its name when it has no title to be named by. */
  label?: string;
};

/** The viewfinder over the whole screen: a modal of its own, so Escape ends the scan, the focus stays in it (on its Cancel, which
 *  takes it as it opens: give it `autoFocus`) and the page behind is inert and hidden while the camera shows through. Drawn on
 *  the page's body, open while it is drawn: what opens it draws it, what ends the scan takes it away. */
export function ViewfinderDialog({ onCancel, label, className, ...viewfinder }: ViewfinderDialogProps) {
  const [node, setNode] = useState<HTMLDialogElement | null>(null);
  const id = useId();
  const ids = { title: id + "-title", hint: id + "-hint" };
  useEffect(() => {
    if (!node) return;
    // Where a browser has no modal dialog (an old engine, a test's DOM), it is shown open all the same.
    if (!node.open) typeof node.showModal === "function" ? node.showModal() : node.setAttribute("open", "");
    return () => { if (node.open) typeof node.close === "function" ? node.close() : node.removeAttribute("open"); };
  }, [node]);
  useSeeThrough(!!node, "screen");
  return createPortal(
    <dialog ref={setNode} className={cn("ui-viewfinder-dialog", className)} aria-labelledby={viewfinder.title ? ids.title : undefined}
      aria-label={viewfinder.title ? undefined : label} aria-describedby={viewfinder.hint ? ids.hint : undefined}
      // Its own: a cancel doesn't bubble, but React carries it up through the portal to whatever drew it (a dialog, the setup).
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onCancel(); }}
      // Escape is this dialog's (its cancel): React would carry the key up through the portal to the setup, which stops every
      // Escape at the key, and with it this one's cancel.
      onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
      <Viewfinder {...viewfinder} surround="screen" ids={ids} />
    </dialog>,
    document.body,
  );
}
