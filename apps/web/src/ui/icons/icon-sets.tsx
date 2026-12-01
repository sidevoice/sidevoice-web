/* The icon-set switch (V2, an open decision, operator 2026-12-01: today's set against cleaner candidates). Every icon of
 * Icons.tsx is drawn by today's set (A, "current") unless the page picks a candidate: `data-sv-icons` on the page's root
 * ("phosphor", "hugeicons", "tabler"), and `data-sv-icon-line` ("room") to draw the candidate at the room's line instead of
 * its own. The attributes are the only switch, set by whoever draws the page (`applyIconSet`); an `IconSetScope` overrides
 * them for what it holds (side-by-side comparisons).
 *
 * A candidate's drawings are not in the page until it is picked: each set is a file of its own (sets/<set>.ts, made from the
 * table in sets/map.ts), loaded when first asked for; until it arrives, today's drawing stands in. With nothing picked, an
 * icon reads one attribute and draws as it always has. Deleted with whichever candidates lose. */
import { createContext, useContext, useId, useMemo, useSyncExternalStore, type ComponentType, type ReactNode, type SVGProps } from "react";
import type { IconKey } from "./sets/map";

/** The room's line: what today's set is drawn at (2.2 on 24, as the state-colours demo draws its icons), and what a
 *  candidate is drawn at when the line asked for is the room's. */
export const ROOM_STROKE = 2.2;

/** Today's set, then the candidates. */
export const ICON_SETS = ["current", "phosphor", "hugeicons", "tabler"] as const;
export type IconSet = (typeof ICON_SETS)[number];
/** A candidate at its own line (as its designers draw it), or at the room's (today's weight). Today's set has only the room's. */
export const ICON_LINES = ["set", "room"] as const;
export type IconLine = (typeof ICON_LINES)[number];

export const ICON_SET_ATTRIBUTE = "data-sv-icons";
export const ICON_LINE_ATTRIBUTE = "data-sv-icon-line";

/** Puts `set` and `line` on `element` (the page's root); the defaults take their attribute away. */
export function applyIconSet(element: HTMLElement, set: IconSet, line: IconLine = "set") {
  if (set === "current") element.removeAttribute(ICON_SET_ATTRIBUTE);
  else element.setAttribute(ICON_SET_ATTRIBUTE, set);
  if (line === "set") element.removeAttribute(ICON_LINE_ATTRIBUTE);
  else element.setAttribute(ICON_LINE_ATTRIBUTE, line);
}

/** One candidate's drawings, as its file holds them (sets/<file>.ts). */
export type IconSetData = {
  /** The side of the square its drawings are drawn in (24, or Phosphor's 256). */
  grid: number;
  /** Filled outlines (Phosphor) wear no line; line drawings take the svg's. */
  fill: boolean;
  /** Its line, in its grid: what a line drawing wears at the set's own line, and what the room's slash is drawn at. */
  stroke: number;
  /** Each meaning's drawing: the inside of an svg of `grid` square. */
  icons: Record<IconKey, string>;
  /** The meanings drawn with the room's slash through them (the set has no struck drawing of its own). */
  struck: readonly IconKey[];
};

type Candidate = Exclude<IconSet, "current">;
type File = "phosphor" | "phosphor-bold" | "hugeicons" | "tabler";
const FILES: Record<File, () => Promise<{ default: IconSetData }>> = {
  phosphor: () => import("./sets/phosphor"),
  "phosphor-bold": () => import("./sets/phosphor-bold"),
  hugeicons: () => import("./sets/hugeicons"),
  tabler: () => import("./sets/tabler"),
};
/** A line set is one file at either line; a fill set's room line is a weight of its own (Phosphor's bold). */
const fileOf = (set: Candidate, line: IconLine): File => (set === "phosphor" && line === "room" ? "phosphor-bold" : set);

/** What an icon draws with: the set, its drawings and the line they wear. One object per set and line, kept, so the page's
 *  store hands the same one out until something changes. */
type View = { set: Candidate; data: IconSetData; stroke: number };

const loaded = new Map<File, IconSetData>();
const loading = new Map<File, Promise<void>>();
/** Files that failed to load: an icon does not ask again (every redraw would); `loadIconSet` does. */
const failed = new Set<File>();
const views = new Map<string, View>();
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

function emit() { for (const listener of [...listeners]) listener(); }

/** Fetches a candidate's drawings (once); every icon showing it redraws when they arrive. A file that fails to load leaves
 *  today's drawings; asking here again tries again. */
export function loadIconSet(set: IconSet, line: IconLine = "set"): Promise<void> {
  if (set === "current") return Promise.resolve();
  const file = fileOf(set, line);
  failed.delete(file);
  return load(file);
}

function load(file: File): Promise<void> {
  if (loaded.has(file)) return Promise.resolve();
  let pending = loading.get(file);
  if (!pending) {
    pending = FILES[file]().then((module) => { loaded.set(file, module.default); emit(); }, () => { loading.delete(file); failed.add(file); });
    loading.set(file, pending);
  }
  return pending;
}

const valid = <V extends string>(value: string | null | undefined, values: readonly V[], fallback: V): V =>
  values.includes(value as V) ? (value as V) : fallback;

/** The set and line the page's root asks for. */
function rootChoice(): [IconSet, IconLine] {
  const root = typeof document === "undefined" ? null : document.documentElement;
  return [valid(root?.getAttribute(ICON_SET_ATTRIBUTE), ICON_SETS, "current"), valid(root?.getAttribute(ICON_LINE_ATTRIBUTE), ICON_LINES, "set")];
}

/** The candidate to draw with, or null for today's set (picked, or the candidate not here yet: asking starts its load, once;
 *  it only starts a fetch, whose arrival is told to the store's listeners, so the snapshot itself stays what it was). */
function viewOf(set: IconSet, line: IconLine): View | null {
  if (set === "current") return null;
  const file = fileOf(set, line);
  const data = loaded.get(file);
  if (!data) { if (!failed.has(file)) void load(file); return null; }
  const key = set + " " + line;
  let view = views.get(key);
  if (view?.data !== data) {
    view = { set, data, stroke: !data.fill && line === "room" ? (ROOM_STROKE * data.grid) / 24 : data.stroke };
    views.set(key, view);
  }
  return view;
}

/** Follows the root's two attributes while any icon is on the page. */
function subscribe(changed: () => void) {
  listeners.add(changed);
  if (!observer && typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    observer = new MutationObserver(emit);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: [ICON_SET_ATTRIBUTE, ICON_LINE_ATTRIBUTE] });
  }
  return () => {
    listeners.delete(changed);
    if (!listeners.size) { observer?.disconnect(); observer = null; }
  };
}

const Scope = createContext<{ set: IconSet; line?: IconLine } | null>(null);

/** Draws what it holds in `set` (and `line`, else the root's), whatever the page's root asks: side-by-side comparisons. What it holds opens (a tooltip, a menu) is held too: React's context crosses portals. */
export function IconSetScope({ set, line, children }: { set: IconSet; line?: IconLine; children: ReactNode }) {
  const value = useMemo(() => ({ set, line }), [set, line]);
  return <Scope.Provider value={value}>{children}</Scope.Provider>;
}

function useView(): View | null {
  const scope = useContext(Scope);
  // The same on a server (no root there: today's set, unless a scope asks for a candidate already loaded).
  const snapshot = () => {
    const [set, line] = rootChoice();
    return viewOf(scope?.set ?? set, scope?.line ?? line);
  };
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

type IconProps = { className?: string; size?: number };

/** Today's drawing of `key` (`Current`, at its own default `box`: a square's side, or a width and height), or the picked
 *  candidate's in the same box: the same footprint wherever the icon sits. A box wider than tall keeps the candidate's
 *  square drawing at its height, centred. */
export function swappable<P extends IconProps>(key: IconKey, Current: ComponentType<P>, box: number | readonly [number, number]) {
  function Icon(props: P) {
    const view = useView();
    const drawing = view?.data.icons[key];
    if (!view || !drawing) return <Current {...props} />;
    const [width, height] = typeof box === "number" ? [props.size ?? box, props.size ?? box]
      : props.size ? [props.size, (props.size * box[1]) / box[0]] : box;
    return <CandidateIcon view={view} drawing={drawing} struck={view.data.struck.includes(key)} className={props.className} width={width} height={height} />;
  }
  Icon.displayName = `Icon(${key})`;
  return Icon;
}

type SvgProps = SVGProps<SVGSVGElement> & { "data-icon-set": string };
type CandidateProps = { view: View; drawing: string; struck: boolean; className?: string; width: number; height: number };

function CandidateIcon({ view, drawing, struck, className, width, height }: CandidateProps) {
  const { data, stroke, set } = view;
  const svg: SvgProps = {
    className, width, height, viewBox: `0 0 ${data.grid} ${data.grid}`, "aria-hidden": true, "data-icon-set": set,
    // Caps and joins are the drawings' own (each set says them where it means them).
    fill: data.fill ? "currentColor" : "none", stroke: data.fill ? undefined : "currentColor", strokeWidth: data.fill ? undefined : stroke,
  };
  if (struck) return <StruckCandidate svg={svg} drawing={drawing} grid={data.grid} stroke={stroke} />;
  return <svg {...svg} dangerouslySetInnerHTML={{ __html: drawing }} />;
}

/** The room's slash through a candidate's drawing, cut out of it (as Icons.tsx's struck marks are), at the set's line. */
function StruckCandidate({ svg, drawing, grid, stroke }: { svg: SvgProps; drawing: string; grid: number; stroke: number }) {
  const mask = "struck-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const unit = grid / 24;
  const slash = `M${3.5 * unit} ${3.5 * unit}L${20.5 * unit} ${20.5 * unit}`;
  return <svg {...svg}>
    <mask id={mask}><rect width={grid} height={grid} fill="#fff" /><path d={slash} fill="none" stroke="#000" strokeWidth={stroke + 2.8 * unit} /></mask>
    <g mask={`url(#${mask})`} dangerouslySetInnerHTML={{ __html: drawing }} />
    <path d={slash} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" />
  </svg>;
}
