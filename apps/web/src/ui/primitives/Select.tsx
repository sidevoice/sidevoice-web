import { collisionPadding } from "../lib/safe-area";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import * as SelectPrimitive from "@radix-ui/react-select";
import {
  forwardRef, useCallback, useEffect, useId, useLayoutEffect, useRef, useState,
  type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type ReactNode, type Ref, type RefObject,
} from "react";
import { uiText } from "../text";
import { cn } from "../lib/cn";
import { CheckIcon, ChevronIcon } from "../icons/Icons";
import { useKeyedList } from "../lib/keyed-list";
import { scrollFade, watchScroll } from "../lib/scroll-fade";
import { SURFACE_GAP } from "../lib/surface";
import { overlayContainer, useOverlayPortal } from "./Tooltip";
import { prefersReducedMotion } from "./menu-motion";

/* One value of a list, in a box like the other fields: the list drops from it, at least as wide as it, and goes up
 * when there is no room below. Plain by default; each option may say more — a line under it, why it cannot be chosen,
 * an icon before it, a badge after it — the options may come in labelled groups, and a long list may be searched by
 * typing in the box itself (`searchable`). Every row keeps its check in one column at its end, a badge just before it.
 *
 * Without search: arrows, Home and End move, typing a name jumps to it, Enter or Space picks, Escape closes; a tap
 * opens and picks on a phone (Radix's select-only combobox). With search the box is a field (an editable combobox):
 * typing in it opens the list and filters it, arrows move, Enter picks, Escape takes back what was typed and then
 * closes, Tab leaves; not typing, it shows what is chosen, as without search.
 *
 * The list is at least as wide as its box and grows to its longest name, in line with the box's nearer edge; too long for
 * its surface, it fades at its end. With `caption` it is a row of its own instead of a field, for a list of settings each
 * showing what is in use, and its list opens beside it, or under it where there is no room.
 *
 * It opens from its box (140ms, scale .97); a pick blinks the chosen row once before the list fades (120 + 90ms), and
 * the box's value changes in the same 210ms, never two readable texts at once (useFaceSwap). Drawn in a portal (the open
 * dialog's, else the page's), so no scrolling box clips it and no modal dialog hides it. */

export interface SelectOption {
  /** "" is a value like any other here ("Automatic", "Never"): the component keeps it apart from "nothing chosen". */
  value: string;
  label: ReactNode;
  /** A line under the label: what the choice means. */
  description?: ReactNode;
  icon?: ReactNode;
  /** After the label: a short status (a Badge). */
  badge?: ReactNode;
  disabled?: boolean;
  /** Why it cannot be chosen, under the label; said only while it is disabled. */
  reason?: ReactNode;
  /** The label as plain text, when it is not: what typing jumps to, what a search reads, and what a box with search holds
   *  (read aloud as its value) while it is chosen. */
  textValue?: string;
  /** The language the label is written in, when not the page's (a language's own name, "Deutsch"): it is read in it. */
  lang?: string;
  /** More words a search finds it by (another name, a code). */
  keywords?: string[];
}

export interface SelectGroup {
  label: ReactNode;
  options: SelectOption[];
}

export type SelectItems = (SelectOption | SelectGroup)[];

export interface SelectProps {
  id?: string;
  /** Controlled; with neither this nor `defaultValue`, nothing is chosen and the placeholder shows. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: SelectItems;
  size?: "sm" | "md";
  disabled?: boolean;
  invalid?: boolean;
  /** What the box says while nothing (or a value no option has) is chosen. */
  placeholder?: ReactNode;
  /** An icon in the box before its value, saying what is chosen there (a microphone) where no label above does. */
  leading?: ReactNode;
  /** A row rather than a field: this name, small, over what is chosen, and a chevron pointing right. Its list opens beside
   *  it, or under it where neither side has room (the chevron then points down while it is open). Not with search. */
  caption?: ReactNode;
  /** Typing in the box filters the list: for a long list (languages). */
  searchable?: boolean;
  /** With search: what the list says, and what is said aloud, when nothing matches `query`. */
  noMatch?: (query: string) => string;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export function Select(props: SelectProps) {
  return props.searchable ? <SearchSelect {...props} /> : <ListSelect {...props} />;
}

// Radix keeps "" for "nothing chosen" and refuses it as an option's value; ours is a real choice, so it goes by
// another name inside.
const EMPTY = "__sv-select-empty__";

const isGroup = (item: SelectOption | SelectGroup): item is SelectGroup => "options" in item;
const flatten = (items: SelectItems) => items.flatMap((item) => isGroup(item) ? item.options : [item]);

/** The list of a box without search: Radix's select. */
function ListSelect({ id, value, defaultValue, onValueChange, options, size = "md", disabled, invalid, placeholder, leading, caption, className, style, ...rest }: SelectProps) {
  const provided = useOverlayPortal();
  // Its own open state, so it renders as it opens and finds where it is drawn (overlayContainer) from its trigger.
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(defaultValue ?? "");
  // The option picked from the open list, which blinks as the list fades; none until a pick.
  const [picked, setPicked] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // A key pressed on the closed box, for as long as its keydown lasts: typing a name there jumps to its option, as on a native select.
  const typing = useRef(false);
  const current = value ?? own;
  const flat = flatten(options);
  const chosen = flat.find((option) => option.value === current);
  const swap = useFaceSwap(trigger, chosen);
  const hasEmpty = flat.some((option) => option.value === "");
  const inner = (external: string) => external === "" && hasEmpty ? EMPTY : external;
  // The list is drawn outside its trigger's box: it wears that box's theme (the design system shows both at once), read as it
  // opens and kept while it fades out.
  const [theme, setTheme] = useState<string>();
  // A row's list: beside it where either side has room for it, else under it (read as it opens).
  const [side, setSide] = useState<"right" | "bottom">("bottom");
  // A list wider than its box grows away from the screen's nearer edge, in line with the box's edge on that side.
  const [edge, setEdge] = useState<"start" | "end">("start");
  const changeOpen = (next: boolean) => {
    if (next) {
      setPicked(null);
      setEdge(nearerEdge(trigger.current));
      setTheme(themeOf(trigger.current));
      if (caption) setSide(beside(trigger.current));
    }
    setOpen(next);
  };
  const choose = (next: string) => {
    // Only what the person picked is a choice: an option of the open list, or the one a key typed on the box jumps to. In a
    // form (every Settings select is in one), Radix keeps a hidden native select that reports values nobody picked: it echoes
    // each new value back, and a reset of the form puts back the value the box was first drawn with (a headset's double press
    // read Nothing again after another setting changed, desktop#464). Taken, each is written to wherever the value is kept.
    if (!open && !typing.current) return;
    // Only an option is a choice. That hidden select is set to a new value before the options that hold it are drawn in it,
    // and reports what it then holds: "", no option. Taken, that clears the value it echoes, and whatever gives the value again
    // (a slot with no model takes its first) loops until React gives up.
    if (!flat.some((option) => inner(option.value) === next)) return;
    const external = next === EMPTY ? "" : next;
    swap.pick();
    if (open) setPicked(external);
    setOwn(external);
    onValueChange?.(external);
  };
  const row = caption !== undefined;
  const face = <Face chosen={chosen} leading={row ? undefined : leading} placeholder={placeholder} />;
  const chosenFace = <SelectPrimitive.Value placeholder={face}>{face}</SelectPrimitive.Value>;
  return (
    <SelectPrimitive.Root value={inner(current)} onValueChange={choose} open={open} onOpenChange={changeOpen} disabled={disabled}>
      <SelectPrimitive.Trigger ref={trigger} id={id} className={cn("ui-select", row && "ui-select--row", size === "sm" && "ui-control--sm", className)} style={style}
        data-side={row ? side : undefined}
        onKeyDown={() => { typing.current = true; queueMicrotask(() => { typing.current = false; }); }}
        aria-label={rest["aria-label"]} aria-labelledby={rest["aria-labelledby"]} aria-describedby={rest["aria-describedby"]}
        aria-invalid={invalid || rest["aria-invalid"] || undefined}
        // Its value as data, for whatever reads the page rather than looks at it: a test, the runtime.
        data-value={current}>
        {row ? <RowBody icon={leading} caption={caption}>{chosenFace}</RowBody> : chosenFace}
        <SelectPrimitive.Icon className="ui-select-chevron"><ChevronIcon size={size === "sm" ? 14 : 16} /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal container={overlayContainer(provided, trigger.current)}>
        <SelectPrimitive.Content className="ui-select-content" data-size={size} data-theme={theme} data-picked={picked !== null || undefined}
          // Beside a row, clear of the surface the row lies in (its own 6px of padding, then the gap).
          position="popper" side={row ? side : "bottom"} align={row && side === "right" ? "start" : edge} sideOffset={row && side === "right" ? 2 * SURFACE_GAP : SURFACE_GAP} collisionPadding={collisionPadding()}>
          <SelectPrimitive.Viewport ref={scrollFade} className="ui-select-viewport">
            {options.map((item, index) => isGroup(item)
              ? <SelectPrimitive.Group key={"group-" + index} className="ui-select-group">
                {index > 0 && <SelectPrimitive.Separator className="ui-select-separator" />}
                <SelectPrimitive.Label className="ui-select-label">{item.label}</SelectPrimitive.Label>
                {item.options.map((option) => <ListItem key={option.value} option={option} value={inner(option.value)} picked={picked === option.value} />)}
              </SelectPrimitive.Group>
              : <ListItem key={item.value} option={item} value={inner(item.value)} picked={picked === item.value} />)}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

/** The box's edge its list lines up with: the end's when the box stands nearer the screen's end than its start. */
function nearerEdge(box: Element | null): "start" | "end" {
  if (!box) return "start";
  const { left, right } = box.getBoundingClientRect();
  return window.innerWidth - right < left ? "end" : "start";
}

/** Where a row's list goes: beside it when one side has room for a list as wide as the row, else under it. */
function beside(row: Element | null): "right" | "bottom" {
  if (!row) return "bottom";
  const { left, right, width } = row.getBoundingClientRect();
  return Math.max(window.innerWidth - right, left) >= width + 3 * SURFACE_GAP ? "right" : "bottom";
}

/** A row's inside (a Select's or a SelectButton's with `caption`): its icon, then the caption over the value. */
function RowBody({ icon, caption, children }: { icon?: ReactNode; caption: ReactNode; children: ReactNode }) {
  return <>
    {icon && <span className="ui-select-row-icon" aria-hidden>{icon}</span>}
    <span className="ui-select-row-copy">
      <span className="ui-select-caption">{caption}</span>
      {children}
    </span>
  </>;
}

/** The theme the box is drawn in, which its list (drawn elsewhere) wears too. */
function themeOf(box: Element | null) {
  return box?.closest("[data-theme]")?.getAttribute("data-theme") ?? undefined;
}

/** One option of the list without search: its label names it; the line under it and why it is disabled describe it. */
function ListItem({ option, value, picked }: { option: SelectOption; value: string; picked: boolean }) {
  const id = useId();
  return (
    <SelectPrimitive.Item className="ui-select-item" value={value} disabled={option.disabled} textValue={option.textValue}
      data-value={option.value} data-picked={picked || undefined} aria-describedby={describedBy(option, id)}>
      <ItemParts option={option} id={id} label={<SelectPrimitive.ItemText lang={option.lang}>{option.label}</SelectPrimitive.ItemText>}
        check={<SelectPrimitive.ItemIndicator><CheckIcon size={16} /></SelectPrimitive.ItemIndicator>} />
    </SelectPrimitive.Item>
  );
}

/** What describes an option: the line under it, and why it cannot be chosen while it cannot. */
function describedBy(option: SelectOption, id: string) {
  const reason = option.disabled && option.reason;
  return [option.description && id + "-description", reason && id + "-reason"].filter(Boolean).join(" ") || undefined;
}

/** An option's row, the same with search or without: [icon] label over its lines, [badge], then the check's column, which
 *  every row has, so every check sits at the same place. */
function ItemParts({ option, id, label, check }: { option: SelectOption; id: string; label: ReactNode; check: ReactNode }) {
  const reason = option.disabled && option.reason;
  return <>
    {option.icon && <span className="ui-select-icon" aria-hidden>{option.icon}</span>}
    <span className="ui-select-item-text">
      {label}
      {option.description && <span className="ui-select-item-description" id={id + "-description"}>{option.description}</span>}
      {reason && <span className="ui-select-item-reason" id={id + "-reason"}>{reason}</span>}
    </span>
    {option.badge && <span className="ui-select-item-badge">{option.badge}</span>}
    <span className="ui-select-item-check" aria-hidden>{check}</span>
  </>;
}

/** What the box shows: the chosen option's icon (else `leading`) and label, or the placeholder; and, stacked in the same
 *  place, the room what it showed before a pick leaves in (useFaceSwap). `hidden` where the box's field says it. */
function Face({ chosen, leading, placeholder, hidden }: { chosen: SelectOption | undefined; leading: ReactNode; placeholder: ReactNode; hidden?: boolean }) {
  const icon = chosen?.icon ?? leading;
  return <span className="ui-select-face" aria-hidden={hidden || undefined}>
    <span className="ui-select-ghost" aria-hidden />
    <span className="ui-select-value" data-face="">
      {icon && <span className="ui-select-icon" aria-hidden>{icon}</span>}
      {chosen ? <span className="ui-select-value-text" lang={chosen.lang}>{chosen.label}</span> : <span className="ui-select-placeholder">{placeholder}</span>}
    </span>
  </span>;
}

/** After a pick, what the box showed gives way to the new value with continuity and never two readable texts at once
 *  (T38). What leaves is what was seen as it was picked: what was typed over the box, else its value as it looked
 *  (dimmed under an open search's caret), taken in the pick's own event, before React draws the pick. It blurs out rising
 *  4px (--sv-dur-fast, 120ms), and the new value sharpens in from 4px below once the old is all but gone (60ms on,
 *  --sv-dur-swap, 150ms): the change ends with the list's fade (--sv-dur-fast + --sv-dur-exit, 210ms). Its times and curve are the motion tokens', read
 *  where the box is, as IconSwap's and TextSwap's are (a copy cannot be one of their faces: it is not known in advance). The field's typing goes in the same frame the change starts (the box is closed, its
 *  field unseen). Reduced motion, or a page held still: the new value at once. Played by the Web Animations API on a copy,
 *  so the box always holds what React drew and a page without the API (a test's) just shows the new one. Only a pick moves
 *  it, and only once what it changed shows: a value kept elsewhere may come back a moment later. What was typed still goes
 *  at once, and the value the box holds meanwhile waits 150ms more before it comes in, so a value back by then rides in
 *  unseen with the change; one back later comes in from what the box shows, with the look and from where it is. */
const SWAP = { out: 120, in: 150, exit: 90, hold: 150, blur: "blur(3px)" } as const;

/** A motion token's time where `element` is, in ms (the token's own value as the fallback, where no stylesheet is). */
function tokenMs(style: CSSStyleDeclaration, token: string, fallback: number) {
  const value = style.getPropertyValue(token).trim();
  const ms = value.endsWith("ms") ? parseFloat(value) : value.endsWith("s") ? parseFloat(value) * 1000 : NaN;
  return Number.isFinite(ms) ? ms : fallback;
}

interface Seen { copy: HTMLElement; from: Keyframe }
interface Taken extends Seen { typed: boolean; awaits: boolean; at: number }

function useFaceSwap(box: RefObject<HTMLElement | null>, chosen: SelectOption | undefined) {
  const shown = chosen ? "value:" + chosen.value : "none";
  // What the box showed as a pick was made, until the pick is drawn.
  const taken = useRef<Taken | null>(null);
  // A pick of another value drawn before that value came back: when it shows (within a second), it still moves.
  const awaited = useRef(-Infinity);
  // The face as last drawn, in the box's own look: what leaves when an awaited value comes.
  const last = useRef<{ shown: string; copy: HTMLElement | null }>({ shown, copy: null });
  // What leaves and what comes, while they play, and how long what comes waits unseen.
  const playing = useRef<Animation[]>([]);
  const waits = useRef(0);
  const stop = () => { for (const animation of playing.current.splice(0)) animation.cancel(); };
  useLayoutEffect(() => {
    const face = box.current?.querySelector<HTMLElement>("[data-face]");
    const ghost = box.current?.querySelector<HTMLElement>(".ui-select-ghost");
    const before = last.current;
    last.current = { shown, copy: face ? copyOf(face) : null };
    const pick = taken.current;
    taken.current = null;
    const changed = before.shown !== shown;
    let leaving: Seen | null = null;
    let hold = 0;
    if (pick && performance.now() - pick.at < 1000) {
      // What was typed over the box gives way even when the value stays; another value not back yet is awaited, the value
      // the box holds meanwhile kept unseen a little longer.
      if (changed || pick.typed) leaving = pick;
      if (!changed && pick.awaits) { awaited.current = pick.at; hold = SWAP.hold; }
    } else if (changed && performance.now() - awaited.current < 1000 && before.copy && face) {
      // Back while what comes is still unseen (its delay, filled backwards): it rides in with it. Later, what the box shows
      // leaves from where it is.
      const entering = playing.current[1];
      const unseen = entering?.playState === "running" && Number(entering.currentTime ?? 0) < waits.current;
      if (!unseen) leaving = { copy: before.copy, from: lookOf(face) };
    }
    if (changed) awaited.current = -Infinity;
    // Awaiting, what the box shows is kept with its look (a picker disabled while it waits is greyed): what leaves keeps it.
    if (face && performance.now() - awaited.current < 1000) last.current.copy = inked(face);
    if (!leaving || !face || !ghost || typeof face.animate !== "function" || prefersReducedMotion()) return;
    stop();
    const style = getComputedStyle(face);
    const easing = style.getPropertyValue("--sv-ease-out").trim() || "cubic-bezier(.22, 1, .36, 1)";
    const outMs = tokenMs(style, "--sv-dur-fast", SWAP.out), inMs = tokenMs(style, "--sv-dur-swap", SWAP.in);
    // What comes ends as the list's fade does (ui-select-out: the blink, then its exit).
    const delay = Math.max(0, outMs + tokenMs(style, "--sv-dur-exit", SWAP.exit) - inMs) + hold;
    const gone = leaving.copy;
    ghost.replaceChildren(gone);
    const out = gone.animate([leaving.from, { opacity: 0, filter: SWAP.blur, transform: "translateY(-4px)" }], { duration: outMs, easing, fill: "forwards" });
    out.onfinish = out.oncancel = () => gone.remove();
    // Unseen until it starts (fill backwards): nothing of it shows while the old one is still legible.
    const enter = face.animate([{ opacity: 0, filter: SWAP.blur, transform: "translateY(4px)" }, { opacity: 1, filter: "none", transform: "none" }],
      { duration: inMs, delay, easing, fill: "backwards" });
    playing.current = [out, enter];
    waits.current = delay;
  });
  return {
    /** In the pick's event, before React draws it: `typed` is what the box's field shows typed over its face, if anything;
     *  `awaits`, that the pick is of another value than the box's. */
    pick(typed = "", awaits = true) {
      const seen = snapshot(box.current, typed);
      taken.current = seen && { ...seen, awaits, at: performance.now() };
    },
    /** The box opens again: whatever is still changing ends where it was going. */
    stop,
  };
}

/** The face, to be drawn elsewhere: a copy that is not the face. */
function copyOf(face: HTMLElement) {
  const copy = face.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-face");
  return copy;
}

/** How seen the face is now, and where: still coming in after a pick a moment ago, or at rest. */
function lookOf(face: HTMLElement): Keyframe {
  const style = getComputedStyle(face);
  return { opacity: style.opacity || 1, filter: style.filter || "none", transform: style.transform || "none" };
}

/** The face as a copy that keeps its look wherever it is put: each part's ink and visibility as they are now (dimmed under
 *  an open search's caret, greyed while disabled). */
function inked(face: HTMLElement) {
  const copy = copyOf(face);
  const parts = face.querySelectorAll<HTMLElement>("*");
  copy.querySelectorAll<HTMLElement>("*").forEach((node, index) => {
    const style = getComputedStyle(parts[index]);
    node.style.color = style.color;
    node.style.visibility = style.visibility;
  });
  return copy;
}

/** What the box shows now, as a copy that keeps that look (inked), or, where the box's field shows what was typed over the
 *  face, that text in the field's ink in the label's place (the icon kept: the typing starts where the label does). */
function snapshot(box: HTMLElement | null, typed: string): (Seen & { typed: boolean }) | null {
  const face = box?.querySelector<HTMLElement>("[data-face]");
  if (!face) return null;
  const copy = inked(face);
  const field = box?.querySelector<HTMLElement>(".ui-select-input");
  if (!typed || !field) return { copy, from: lookOf(face), typed: false };
  const text = face.ownerDocument.createElement("span");
  text.className = "ui-select-value-text";
  text.style.whiteSpace = "pre";
  text.style.color = getComputedStyle(field).color;
  text.textContent = typed;
  const label = copy.querySelector(".ui-select-value-text, .ui-select-placeholder");
  if (label) label.replaceWith(text);
  else copy.append(text);
  // The field is not animated: what was typed leaves from full sight.
  return { copy, from: { opacity: 1, filter: "none", transform: "none" }, typed: true };
}

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
const plain = (option: SelectOption) => option.textValue ?? (typeof option.label === "string" || typeof option.label === "number" ? String(option.label) : "");
/** A finger, not a mouse: the keyboard a search brings up covers half the screen, and goes when the list does. */
const coarse = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

/** The list of a box with search: the search is typed in the box itself, no field above the options (Semantic UI's search
 *  selection; operator, 2026-12-01). An editable combobox with list autocomplete (WAI-ARIA APG): the box's field is the
 *  combobox, focus stays in it, the highlighted option is its active descendant, and how many options match is said once
 *  typing pauses. Closed, the field holds the chosen option's name, which is what a screen reader reads as its value, and is
 *  unseen: the box's face (the option's icon and label, as without search) is what shows. Open, the field is emptied for a
 *  search, the chosen label dimmed under its caret; what is typed takes the label's place, and goes when the list closes. */
function SearchSelect({ id, value, defaultValue, onValueChange, options, size = "md", disabled, invalid, placeholder, leading, noMatch, className, style, ...rest }: SelectProps) {
  const t = uiText;
  const provided = useOverlayPortal();
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(defaultValue ?? "");
  const [query, setQuery] = useState("");
  // The highlighted option, by value: the arrows move it, the pointer sets it, Enter picks it.
  const [active, setActive] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [theme, setTheme] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // The list's surface, once drawn: a render or two after it opens (Radix mounts it in its own effects), so kept as state.
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  // The tallest the list has been in this opening: it never shrinks while open (below).
  const tallest = useRef(0);
  // The highlight the keys last moved (or a search) wears the focus ring; one the pointer moves does not.
  const keyed = useKeyedList();
  // The list's box: scrolled to the highlight, and fading at the edges it runs past.
  const viewport = useCallback((node: HTMLDivElement | null) => { list.current = node; return node ? watchScroll(node) : undefined; }, []);
  // What was typed into the closed box, searched for once the list has been measured with all its options.
  const seed = useRef("");
  // The highlight moved by the keys, a search or the opening: brought into view. One the pointer moves is already in view,
  // and scrolling under the pointer would move another option under it.
  const reveal = useRef(false);
  const listId = useId();
  const current = value ?? own;
  const flat = flatten(options);
  const chosen = flat.find((option) => option.value === current);
  const swap = useFaceSwap(box, chosen);
  // What the closed field holds: the chosen option's name as text.
  const named = chosen ? plain(chosen) : "";

  const words = (text: string) => fold(text.trim());
  const matches = (option: SelectOption, wanted: string) => !wanted || fold([plain(option), option.value, ...(option.keywords ?? [])].join(" ")).includes(wanted);
  const filter = (text: string) => {
    const wanted = words(text);
    return options.flatMap((item): SelectItems => {
      if (!isGroup(item)) return matches(item, wanted) ? [item] : [];
      const kept = item.options.filter((option) => matches(option, wanted));
      return kept.length ? [{ ...item, options: kept }] : [];
    });
  };
  const shown = filter(query);
  const shownFlat = flatten(shown);
  const enabled = shownFlat.filter((option) => !option.disabled);
  const optionId = (option: SelectOption) => `${listId}-${flat.indexOf(option)}`;
  const activeOption = enabled.find((option) => option.value === active);

  const search = (text: string) => {
    reveal.current = true;
    setQuery(text);
    const first = flatten(filter(text)).find((option) => !option.disabled);
    setActive(text.trim() ? first?.value ?? null : chosen && !chosen.disabled ? chosen.value : null);
  };
  const changeOpen = (next: boolean) => {
    if (next === open) return;
    if (next) {
      // A change still playing from the last pick ends where it was going: the dimmed value under the caret is the only one.
      swap.stop();
      reveal.current = true;
      tallest.current = 0;
      seed.current = "";
      setTheme(themeOf(box.current));
      setPicked(null);
      setQuery("");
      setActive(chosen && !chosen.disabled ? chosen.value : null);
    }
    // Closing keeps the search: the list fades out as it was. The field shows the chosen name again at once.
    setOpen(next);
  };
  const choose = (option: SelectOption) => {
    // Once picked, the list fading out takes no second pick.
    if (option.disabled || !open) return;
    setPicked(option.value);
    // What the box shows (what was typed over it, else its value dimmed under the caret) gives way to the pick: what was
    // typed does even when the pick is the value it already has.
    if (option.value !== current || query) swap.pick(query, option.value !== current);
    // The value it already has is no change (as the list without search, Radix's, says none).
    if (option.value !== current) {
      setOwn(option.value);
      onValueChange?.(option.value);
    }
    setOpen(false);
    letGo();
  };
  // On a touch screen the keyboard the search brought up goes when the list closes in the box (a pick, a press on the box):
  // focus moves from the field to the box around it, so it stays where it was for a screen reader, with no keyboard up.
  const letGo = () => {
    if (coarse() && field.current && field.current.ownerDocument.activeElement === field.current) box.current?.focus({ preventScroll: true });
  };
  const move = (step: 1 | -1) => {
    if (!enabled.length) return;
    reveal.current = true;
    const at = activeOption ? enabled.indexOf(activeOption) : step === 1 ? -1 : 0;
    setActive(enabled[(at + step + enabled.length) % enabled.length].value);
  };

  // While open the list never shrinks, so it never leaves the side it opened on as fewer options match (one opened above
  // its box would drop below it once it fits there): it keeps the tallest it has been, measured as it is drawn (with all
  // its options: what was typed on the closed box is searched for after) and as the search changes. Its max-height (the
  // room on its side, which a phone's keyboard takes from) still caps it.
  useLayoutEffect(() => {
    if (!open || !content) return;
    content.style.removeProperty("--ui-select-kept");
    tallest.current = Math.max(tallest.current, content.offsetHeight);
    if (tallest.current > 0) content.style.setProperty("--ui-select-kept", `${tallest.current}px`);
    if (seed.current) {
      const typed = seed.current;
      seed.current = "";
      search(typed);
    }
    // Once per search, and as its surface is drawn (or opened again while it was still fading out).
  }, [open, content, query]);
  // The highlighted option comes into view, scrolled within the list alone (never the page under it).
  useLayoutEffect(() => {
    const scroller = list.current;
    const item = activeOption && document.getElementById(optionId(activeOption));
    if (!reveal.current || !scroller) return;
    reveal.current = false;
    if (!item) return;
    // Clear of the fade at either edge (the browser stops at the list's ends).
    const top = item.offsetTop - 28;
    const bottom = item.offsetTop + item.offsetHeight + 28;
    if (top < scroller.scrollTop) scroller.scrollTop = top;
    else if (bottom > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = bottom - scroller.clientHeight;
  });
  // Closed with focus in it (after a pick, an Escape), the field's name is selected whole: whatever is typed next replaces it
  // and starts a search, an input method's composition included. Not on a touch screen, where a selection shows handles.
  useLayoutEffect(() => {
    const node = field.current;
    if (!open && node && node.ownerDocument.activeElement === node && !coarse()) node.select();
  }, [open, named]);
  // How many match, said once typing pauses (a live region in the box, there before anything is said, so it is heard).
  const empty = query.trim() ? noMatch?.(query.trim()) ?? t("ui.select.noMatch", { query: query.trim() }) : "";
  const summary = !open || !query.trim() ? "" : shownFlat.length ? t("ui.select.results", { n: shownFlat.length }) : empty;
  useEffect(() => {
    if (!summary) { setSaid(""); return; }
    const timer = window.setTimeout(() => setSaid(summary), 500);
    return () => window.clearTimeout(timer);
  }, [summary]);

  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    // A key that ends an input method's composition (WebKit gives the confirming Enter as 229) is the composition's.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const { key } = event;
    const bare = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (!open) {
      // Its own keys open it, and go no further: a list the box sits in (whose Enter would pick there) never sees them, and
      // a form it is in is not sent. Space opens it as it opens a select; Backspace and Delete open it with nothing typed.
      if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || (bare && (key === " " || key === "Backspace" || key === "Delete"))) {
        event.preventDefault();
        event.stopPropagation();
        keyed.set(true);
        changeOpen(true);
      }
      // Nothing to move through in a closed box: its name stays selected whole, for typing to replace.
      else if (key === "ArrowLeft" || key === "ArrowRight" || key === "Home" || key === "End") event.preventDefault();
      return;
    }
    // Escape is the list's (onEscapeKeyDown below), and goes on: what holds it learns it was taken. Tab leaves the list
    // (closed, nothing picked) for wherever Tab goes from the field.
    if (key === "Escape") return;
    if (key === "Tab") { changeOpen(false); return; }
    // The keys typed in it are its own: a list it is drawn inside of does not move, pick or jump with them.
    event.stopPropagation();
    keyed.onKeyDown(event);
    if (key === "ArrowDown") { event.preventDefault(); move(1); }
    else if (key === "ArrowUp") { event.preventDefault(); if (event.altKey) changeOpen(false); else move(-1); }
    else if (key === "Enter") { event.preventDefault(); if (activeOption) choose(activeOption); }
  };
  const typed = (text: string, composing: boolean) => {
    keyed.set(true);
    if (open) { search(text); return; }
    // Typed into the closed box: what was typed starts the search. Its name was selected whole, so the field now holds only
    // what was typed; typed after the name (nothing selected), it is what follows the name. It goes in once the list has
    // been measured whole (above), except in the middle of an input method's composition, which a field emptied under it
    // for a moment would break: that search goes in at once.
    const start = named && text.startsWith(named) ? text.slice(named.length) : text;
    changeOpen(true);
    if (composing) search(start);
    else seed.current = start;
  };

  // What the field is called (its aria-label, else its visible label), which names the list too.
  const fieldName = open ? rest["aria-label"] ?? labelOf(field.current) : undefined;
  const icon = chosen?.icon ?? leading;
  const renderOption = (option: SelectOption) => <SearchItem key={option.value} option={option} id={optionId(option)}
    checked={option.value === current} active={option === activeOption} picked={picked === option.value}
    onPoint={() => { keyed.onPointerMove(); if (!option.disabled) setActive(option.value); }} onPick={() => choose(option)} />;
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={changeOpen}>
      <PopoverPrimitive.Anchor asChild>
        <div ref={box} className={cn("ui-select", size === "sm" && "ui-control--sm", className)} style={style} data-search="" tabIndex={-1}
          data-state={open ? "open" : "closed"} data-disabled={disabled || undefined} data-invalid={invalid || rest["aria-invalid"] || undefined}
          // A press anywhere on the box but its field keeps focus in the field (its chevron, its padding): open, it closes
          // the list; closed, it opens it. A press on the field opens the list and leaves it open, for the caret.
          onMouseDown={(event) => {
            if (disabled || event.button !== 0 || event.target === field.current) return;
            event.preventDefault();
            field.current?.focus();
          }}
          onClick={(event) => {
            if (disabled) return;
            keyed.set(false);
            if (event.target === field.current) { if (!open) changeOpen(true); return; }
            changeOpen(!open);
            if (open) letGo();
          }}
          // Focus left on the box (letGo, above) hands a key typed there to the field, its own keys opening the list.
          onKeyDown={(event) => {
            if (disabled || event.target !== box.current) return;
            field.current?.focus({ preventScroll: true });
            if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              changeOpen(true);
            }
          }}>
          <span className="ui-select-field" data-icon={icon ? "" : undefined} data-typing={open && query ? "" : undefined}>
            <Face chosen={chosen} leading={leading} placeholder={placeholder} hidden />
            <input ref={field} id={id} className="ui-select-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded={open}
              aria-controls={listId} aria-activedescendant={open && activeOption ? optionId(activeOption) : undefined}
              aria-label={rest["aria-label"]} aria-labelledby={rest["aria-labelledby"]} aria-describedby={rest["aria-describedby"]}
              aria-invalid={invalid || rest["aria-invalid"] || undefined} disabled={disabled} lang={!open ? chosen?.lang : undefined}
              // Closed and nothing chosen, what the box says is the field's placeholder for a screen reader (unseen, as the field).
              placeholder={!open && !chosen && typeof placeholder === "string" ? placeholder : undefined}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={open ? query : named}
              // Its value as data, for whatever reads the page rather than looks at it: a test, the runtime.
              data-value={current} onChange={(event) => typed(event.target.value, (event.nativeEvent as InputEvent).isComposing === true)} onKeyDown={keys}
              onFocus={(event) => { if (!open && !coarse()) event.currentTarget.select(); }}
              onBlur={(event) => {
                // Focus gone elsewhere on the page (not to the list, nor away from the window) closes it.
                const to = event.relatedTarget as Node | null;
                if (open && to && !box.current?.contains(to) && !content?.contains(to)) changeOpen(false);
              }} />
          </span>
          <span className="ui-select-chevron" aria-hidden><ChevronIcon size={size === "sm" ? 14 : 16} /></span>
          <p className="ui-select-status" role="status">{said}</p>
        </div>
      </PopoverPrimitive.Anchor>
      <PopoverPrimitive.Portal container={overlayContainer(provided, box.current)}>
        {/* The list is the popup (aria-controls names it), not a dialog around it: Radix's role is taken away. */}
        <PopoverPrimitive.Content ref={setContent} role={undefined} className="ui-select-content ui-select-popover" data-size={size} data-theme={theme}
          data-picked={picked !== null || undefined} side="bottom" align="start" sideOffset={SURFACE_GAP} collisionPadding={collisionPadding()}
          // A phone's keyboard: where the list may go is the visible viewport, which the keyboard shrinks, and it is placed
          // again as that changes (Floating UI, under Radix, follows the visual viewport), above its box when there is more
          // room there; its max-height is the room left on its side.
          // Focus is in the box's field (a press there put it there; one opened another way, it goes there) and stays: not
          // moved into the list as it opens, nor anywhere as it closes, and a press on the list (its padding, its scrollbar)
          // does not take it.
          onOpenAutoFocus={(event) => { event.preventDefault(); field.current?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          // The box is no outside: a press or focus there is the box's own (above).
          onInteractOutside={(event) => { if (box.current?.contains(event.target as Node)) event.preventDefault(); }}
          onPointerDownOutside={(event) => { if (coarse() && !box.current?.contains(event.target as Node)) field.current?.blur(); }}
          // Escape takes back what was typed first, the box showing its value again; with nothing typed, it closes the list
          // (and only the list: what holds it stays open).
          onEscapeKeyDown={(event) => {
            if (!query) return;
            event.preventDefault();
            search("");
          }}>
          <div ref={viewport} className="ui-select-viewport" role="listbox" id={listId} aria-label={fieldName || t("ui.select.options")} hidden={!shownFlat.length} data-keys={keyed.keys}>
            {shown.map((item, index) => isGroup(item)
              ? <SearchGroup key={"group-" + index} label={item.label} separated={index > 0}>{item.options.map(renderOption)}</SearchGroup>
              : renderOption(item))}
          </div>
          {!shownFlat.length && <p className="ui-select-empty">{empty}</p>}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

/** What names a field: the elements its aria-labelledby names, else its first label. */
function labelOf(node: HTMLInputElement | null) {
  const by = node?.getAttribute("aria-labelledby");
  const text = by ? by.split(/\s+/).map((ref) => node?.ownerDocument.getElementById(ref)?.textContent ?? "").join(" ") : node?.labels?.[0]?.textContent ?? "";
  return text.trim() || undefined;
}

function SearchGroup({ label, separated, children }: { label: ReactNode; separated: boolean; children: ReactNode }) {
  const id = useId();
  return <div className="ui-select-group" role="group" aria-labelledby={id}>
    {separated && <div className="ui-select-separator" aria-hidden />}
    <div className="ui-select-label" id={id}>{label}</div>
    {children}
  </div>;
}

/** One option of the list with search, drawn as the list without search draws its options. Pressed, it keeps focus in the
 *  box's field. */
function SearchItem({ option, id, checked, active, picked, onPoint, onPick }: {
  option: SelectOption; id: string; checked: boolean; active: boolean; picked: boolean; onPoint: () => void; onPick: () => void;
}) {
  return (
    <div id={id} role="option" className="ui-select-item" aria-selected={active} aria-disabled={option.disabled || undefined} aria-labelledby={id + "-label"}
      aria-describedby={describedBy(option, id)} data-value={option.value} data-state={checked ? "checked" : "unchecked"}
      data-highlighted={active ? "" : undefined} data-disabled={option.disabled ? "" : undefined} data-picked={picked || undefined}
      onMouseDown={(event) => event.preventDefault()} onPointerMove={onPoint} onClick={onPick}>
      <ItemParts option={option} id={id} label={<span id={id + "-label"} lang={option.lang}>{option.label}</span>} check={checked && <CheckIcon size={16} />} />
    </div>
  );
}

/** One row of a list that is not a Select (a command list in a Popover): an option's row, the same as theirs. What it is
 *  given reaches the row, so the list that owns it can draw it as its item (`asChild`); the chosen one has the check. */
export function ListOption({ checked = false, label, badge, description, className, ...props }: Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  checked?: boolean; label: ReactNode; badge?: ReactNode; description?: ReactNode; ref?: Ref<HTMLDivElement>;
}) {
  const id = useId();
  // A command list says data-disabled="false" of a row that is not: here, as in a Select, the attribute alone says it is.
  const disabled = (props as { "data-disabled"?: unknown })["data-disabled"];
  const off = disabled !== undefined && String(disabled) !== "false";
  return (
    <div {...props} className={cn("ui-select-item", className)} data-state={checked ? "checked" : "unchecked"} data-disabled={off ? "" : undefined}>
      <ItemParts option={{ value: "", label, badge, description }} id={id} label={<span>{label}</span>} check={checked && <CheckIcon size={16} />} />
    </div>
  );
}

/* The select's box for a list that is not a Select (a searchable picker in a Popover): the same box, value cut short,
 * and the chevron that turns while it is open (ds-polish/input.md). With `caption`, the select's row: what it opens
 * (the system's own picker) is not this module's. */
export const SelectButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { open?: boolean; size?: "sm" | "md"; caption?: ReactNode; icon?: ReactNode }>(function SelectButton(
  { open = false, size = "md", caption, icon, className, children, ...props }, ref) {
  const row = caption !== undefined;
  const value = <span className="ui-select-value-text">{children}</span>;
  return (
    <button ref={ref} type="button" className={cn("ui-select", row && "ui-select--row", size === "sm" && "ui-control--sm", className)} aria-haspopup="listbox" aria-expanded={open} data-state={open ? "open" : "closed"} {...props}>
      {row ? <RowBody icon={icon} caption={caption}>{value}</RowBody> : value}
      <span className="ui-select-chevron" aria-hidden><ChevronIcon size={size === "sm" ? 14 : 16} /></span>
    </button>
  );
});
