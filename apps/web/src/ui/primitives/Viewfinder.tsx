import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";
import { CheckIcon, WarningIcon } from "../icons/Icons";
import { n } from "./qr-eyes";

/* What goes over a camera that scans a QR code. The camera is the host's, drawn behind the page, which shows it through; this
 * draws the rest: a window to aim at, its corners a squircle's (the QR eyes' family, qr-eyes.ts, opened up for a window:
 * straight-ish sides easing into round corners), the brand's berenjena round it, what to do in a line and its actions (Cancel:
 * secondary, words alone). Its words are the caller's; its palette is its own, Grafito's whatever the page's theme, since a
 * camera is behind it, not the page.
 *
 * Two surrounds:
 *  - `screen`: the whole screen (ViewfinderDialog): the title and the line at the top, the window, what came of it, the actions
 *    at the foot; the scrim round the window is cut to the squircle, its corners drawn on that edge.
 *  - `card`: a box in its place among other things: at rest the berenjena card with a lens and what waits in it (`mark`), the
 *    line under it and the way to start. Scanning, the card stays where it is in the page (holding its place, out of sight)
 *    and the camera is shown in a modal layer of its own at that very place: the window open to the camera, the colour the card
 *    sat on painted everywhere round it, its actions (Cancel) in the card. Nothing of the page is reachable meanwhile.
 * The states: idle (at rest, still), scanning (the corners breathe), found (they close into the whole frame, in mustard, the
 * one place the voice's colour is spent here, with a check in the middle), error (the danger's ink, a warning in the middle).
 * Nothing loops where motion is held still or reduced.
 *
 * While a viewfinder shows the camera it is a modal dialog (Escape, and the system's back where it is a dialog's cancel, end
 * the scan, and go no further), the focus in it, and the page see-through: `data-see-through` on the root makes the page and its
 * body transparent and hides every layer but the viewfinder's (styles/components.css). */

export type ViewfinderState = "idle" | "scanning" | "found" | "error";

export type ViewfinderProps = {
  state?: ViewfinderState;
  surround?: "screen" | "card";
  /** What it is, at the top of the screen (a card has none: what it sits in says it). */
  title?: ReactNode;
  /** What to do, in a line: under the title, or under a card's window (for assistive tech only while a card scans). */
  hint?: ReactNode;
  /** What came of it (found, error), under the window; said as it changes. */
  status?: ReactNode;
  /** What waits by the window: perched on its top edge on the screen; in a card's lens at rest. */
  mark?: ReactNode;
  /** Cancel while it scans (secondary, words alone; `autoFocus`, it takes the focus as the camera opens); a card's way to start
   *  at rest. */
  actions?: ReactNode;
  /** A card's name while it shows the camera (its layer is a dialog). */
  label?: string;
  /** A card's scan ended from its layer: Escape, the system's back (its own Cancel is in `actions`). */
  onCancel?: () => void;
  /** A picture of it (the catalogue's): nothing is done to the page — no layer, never see-through; a card scanning is painted
   *  round where it is. */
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

/** The colour a box sits on (a dialog's surface, the setup's page): the first of its ancestors that paints one; else the page's
 *  surface. */
function groundOf(node: HTMLElement) {
  for (let at = node.parentElement; at; at = at.parentElement) {
    const colour = getComputedStyle(at).backgroundColor;
    if (colour && colour !== "transparent" && !/rgba\(.*,\s*0\)$/.test(colour)) return colour;
  }
  return getComputedStyle(document.documentElement).getPropertyValue("--sv-surface").trim() || "#ffffff";
}

type Ids = { title: string; hint: string };

/** The viewfinder's own markup, for either surround: the card's ground and clip layers, the screen's head, the window, the
 *  line, what came of it, the actions. */
function Body({ state, surround, title, hint, status, mark, actions, ids }: Omit<ViewfinderProps, "label" | "onCancel" | "picture" | "className"> & {
  state: ViewfinderState; surround: "screen" | "card"; ids: Ids;
}) {
  return <>
    {surround === "card" && <>
      <span className="ui-viewfinder-ground" aria-hidden />
      <span className="ui-viewfinder-clip" aria-hidden><svg className="ui-viewfinder-scrim" viewBox="0 0 100 100" focusable="false"><path d={SCRIM} fillRule="evenodd" /></svg></span>
    </>}
    {surround === "screen" && (title || hint) && (
      <div className="ui-viewfinder-head">
        {title && <h2 className="ui-viewfinder-title" id={ids.title}>{title}</h2>}
        {hint && <p className="ui-viewfinder-hint" id={ids.hint}>{hint}</p>}
      </div>
    )}
    <Window state={state} surround={surround} mark={mark} />
    {surround === "card" && hint && <p className="ui-viewfinder-hint" id={ids.hint}>{hint}</p>}
    <p className="ui-viewfinder-status" role="status">{status}</p>
    {actions && <div className="ui-viewfinder-actions">{actions}</div>}
  </>;
}

/** The page see-through while `on`: the root says so (`screen`, `card`), the stylesheet does the rest. */
function useSeeThrough(on: boolean, how: "screen" | "card") {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.setAttribute("data-see-through", how);
    return () => { if (root.getAttribute("data-see-through") === how) root.removeAttribute("data-see-through"); };
  }, [on, how]);
}

/** The camera's modal layer, on the page's body, open while it is drawn: Escape and the system's back are its cancel, which goes
 *  no further than it (React would carry the key and the cancel up through the portal to whatever drew it). */
function CameraLayer({ surround, onCancel, labelledBy, label, describedBy, className, children }: {
  surround: "screen" | "card"; onCancel?: () => void; labelledBy?: string; label?: string; describedBy?: string; className?: string; children: ReactNode;
}) {
  const [node, setNode] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    if (!node) return;
    // Where a browser has no modal dialog (an old engine, a test's DOM), it is shown open all the same.
    if (!node.open) typeof node.showModal === "function" ? node.showModal() : node.setAttribute("open", "");
    return () => { if (node.open) typeof node.close === "function" ? node.close() : node.removeAttribute("open"); };
  }, [node]);
  useSeeThrough(!!node, surround);
  return createPortal(
    <dialog ref={setNode} className={cn("ui-viewfinder-dialog", className)} data-surround={surround} aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label} aria-describedby={describedBy}
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onCancel?.(); }}
      onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
      {children}
    </dialog>,
    document.body,
  );
}

/** Where a card is on the screen, measured as its scan starts and again as the screen changes (turned, resized). */
function usePlace(node: HTMLElement | null, on: boolean) {
  const [place, setPlace] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!on || !node) { setPlace(null); return; }
    const measure = () => { const { top, left, width, height } = node.getBoundingClientRect(); setPlace({ top, left, width, height }); };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [node, on]);
  return place;
}

export function Viewfinder({ state = "scanning", surround = "card", title, hint, status, mark, actions, label, onCancel, picture = false, className, ids }: ViewfinderProps & {
  /** Its title's and line's ids, given by the dialog that is named and described by them. */
  ids?: Ids;
}) {
  const own = useId();
  const named = ids ?? { title: own + "-title", hint: own + "-hint" };
  // The layer's copy of the card has ids of its own: the card in its place is still in the document.
  const layerIds = { title: own + "-layer-title", hint: own + "-layer-hint" };
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  // A card scanning: painted round where it is (a picture), or shown in its layer at its place, the colour it sits on read
  // first, before the page goes see-through.
  const scanningCard = surround === "card" && state === "scanning";
  const layered = scanningCard && !picture;
  const [ground, setGround] = useState("");
  useLayoutEffect(() => { if (scanningCard && node) setGround(groundOf(node)); }, [scanningCard, node]);
  const place = usePlace(node, layered);
  const groundStyle = ground ? { "--ui-viewfinder-ground": ground } as CSSProperties : undefined;
  const body = (inLayer: boolean) => <Body state={state} surround={surround} title={title} hint={hint} status={status} mark={mark} ids={inLayer ? layerIds : named}
    // In its place while the layer shows the camera, the card keeps its room and nothing else: its actions are the layer's.
    actions={layered && !inLayer ? <span className="ui-viewfinder-held" /> : actions} />;
  return <>
    <div ref={setNode} className={cn("ui-viewfinder", className)} data-surround={surround} data-state={state} data-theme="dark"
      data-ground={(scanningCard && picture && ground !== "") || undefined} aria-hidden={layered || undefined} style={picture ? groundStyle : undefined}>
      {body(false)}
    </div>
    {layered && place && (
      <CameraLayer surround="card" label={label} describedBy={hint ? layerIds.hint : undefined} onCancel={onCancel}>
        <div className={cn("ui-viewfinder", className)} data-surround="card" data-state="scanning" data-theme="dark" data-ground
          style={{ ...groundStyle, top: place.top, left: place.left, width: place.width, minHeight: place.height }}>
          {body(true)}
        </div>
      </CameraLayer>
    )}
  </>;
}

export type ViewfinderDialogProps = Omit<ViewfinderProps, "surround" | "label" | "onCancel" | "picture"> & {
  /** Ends the scan: Escape, the system's back where it is a dialog's cancel (its own Cancel is in `actions`). */
  onCancel: () => void;
  /** Its name when it has no title to be named by. */
  label?: string;
};

/** The viewfinder over the whole screen: a modal of its own, so Escape ends the scan, the focus stays in it (on its Cancel, which
 *  takes it as it opens: give it `autoFocus`) and the page behind is inert and hidden while the camera shows through. Open while
 *  it is drawn: what starts the scan draws it, what ends the scan takes it away. */
export function ViewfinderDialog({ onCancel, label, className, ...viewfinder }: ViewfinderDialogProps) {
  const id = useId();
  const ids = { title: id + "-title", hint: id + "-hint" };
  return (
    <CameraLayer surround="screen" onCancel={onCancel} labelledBy={viewfinder.title ? ids.title : undefined} label={label}
      describedBy={viewfinder.hint ? ids.hint : undefined} className={className}>
      <Viewfinder {...viewfinder} surround="screen" ids={ids} />
    </CameraLayer>
  );
}
