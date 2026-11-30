import { useCallback, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, Dices, Redo2, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Segmented } from "../../../components/ui/Tabs";
import { CharacterAvatar } from "../CharacterAvatar";
import { avatarFor } from "../avatar-spec";
import type { AvatarState, MouthLevel } from "../avatar-state";
import { creatureFromSeed, withCandidates, type CreatureChoice } from "../creature/catalogue";
import { useCreatureCandidates } from "../creature-variants";
import {
  colourName, coloursOf, groupsOf, isOn, pick, randomCreature, randomIn, SECTION_GROUPS, SECTIONS, wornIn,
  type ColourKey, type PartSection, type SectionId,
} from "./editor-options";
import "./creature-editor.css";

/* VARIANTS (operator to decide, night shift 2026-11-29, sidevoice-web#643): the creature editor, after the original
 * customiser's creator (sidevoice-playground#132, the operator's design of 2026-10-19). With the preview's
 * `creatureEditor` card on, a paint-brush (CreatureEditorEntry.tsx) in the stage tile's corner opens it full screen,
 * loaded only then. Three panes: the sections down the side under their headings (Creature, Head, Face), each with what
 * the creature wears there; the creature large and live in the middle (the app's own renderer: CharacterAvatar with the
 * choice given) with undo, redo, reset and randomise over it and its idle, listening and speaking under it; and the
 * section's options on the other side, in groups of tiles, each showing the creature wearing it, with a random pick for
 * the section and arrows to the next and previous section. On a phone: the sections a row of chips, the creature held in
 * sight while the options scroll under it. It starts from the creature the stage shows (its seed's, with the VARIANTS
 * cards' picks) and saves nothing. Shaped to become the app's "crew" settings later.
 *
 * A preview surface, never shown by the product (the card is off by default): its words are in English here, not in the
 * catalogues, as the creature lab's are (src/creature-lab). Where it lives later, and its words, is the operator's
 * decision; the option labels are the catalogue's own. */

const WORDS = {
  title: "Customise your creature",
  eyebrow: "Preview · not saved",
  sectionsNav: "Sections",
  preview: "Live creature",
  toolbar: "Creature actions",
  groups: { creature: "Creature", head: "Head", face: "Face" },
  sections: { body: "Body", colour: "Colours", ears: "Ears", head: "Head top & hats", eyes: "Eyes", face: "Face extras", eyewear: "Eyewear" } satisfies Record<SectionId, string>,
  blurbs: {
    body: "The creature's shape", colour: "Body, accent and eye colours", ears: "Bunny shapes and other families", head: "What sits on the head, or a hat",
    eyes: "The eyes and how they look", face: "Several can be worn at once", eyewear: "Glasses, a monocle or a patch",
  } satisfies Record<SectionId, string>,
  optionGroups: { shapes: "Shapes", bunny: "Bunny", classic: "Classic", families: "More families", new: "New", hats: "Hats", top: "On the head" } as Record<string, string>,
  colours: { color: "Body colour", accent: "Accent", iris: "Iris" } satisfies Record<ColourKey, string>,
  moods: { idle: "Idle", listening: "Listening", speaking: "Speaking" },
  state: "State",
  undo: "Undo", redo: "Redo", reset: "Back to this conversation's creature", randomise: "Randomise all", copy: "Copy as JSON",
  randomSection: (name: string) => `Random ${name.toLowerCase()}`,
  previous: (name: string) => `Previous: ${name}`, next: (name: string) => `Next: ${name}`,
  candidate: "new",
  today: "today's palette",
  keys: { section: "section", options: "options", step: "step" },
};

type PreviewMood = keyof typeof WORDS.moods;
const MOODS = Object.keys(WORDS.moods) as PreviewMood[];

/** A voice level going up and down as speech does, for the preview's speaking and listening (no audio). */
function fakeLevel(speed: number): MouthLevel {
  return (paint) => {
    const started = performance.now();
    const timer = setInterval(() => {
      const t = (performance.now() - started) / 1000;
      paint(Math.max(0, 0.55 + 0.35 * Math.sin(t * speed) + 0.25 * Math.sin(t * speed * 2.7 + 1)) * (Math.sin(t * 0.9) > -0.6 ? 1 : 0));
    }, 33);
    return () => { clearInterval(timer); paint(0); };
  };
}
const SPEAKING = fakeLevel(11), HEARING = fakeLevel(7);

/** The choices made, undoable: the past, the present and what was undone. */
function useHistory(start: CreatureChoice) {
  const [h, setH] = useState({ past: [] as CreatureChoice[], now: start, future: [] as CreatureChoice[] });
  const set = useCallback((next: CreatureChoice) => setH((x) => (JSON.stringify(next) === JSON.stringify(x.now) ? x : { past: [...x.past, x.now].slice(-50), now: next, future: [] })), []);
  const undo = useCallback(() => setH((x) => (x.past.length ? { past: x.past.slice(0, -1), now: x.past[x.past.length - 1], future: [x.now, ...x.future] } : x)), []);
  const redo = useCallback(() => setH((x) => (x.future.length ? { past: [...x.past, x.now], now: x.future[0], future: x.future.slice(1) } : x)), []);
  return { choice: h.now, set, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export function CreatureEditor({ seed, onClose }: { seed: string; onClose: () => void }) {
  const titleId = useId(), panelId = useId();
  const spec = useMemo(() => avatarFor(seed), [seed]);
  // The creature the stage shows: its seed's, with what the VARIANTS cards put on it. Also what the tiles are drawn on.
  const { picks } = useCreatureCandidates();
  const effective = () => withCandidates(creatureFromSeed(seed), picks, seed);
  const [start] = useState<CreatureChoice>(effective);
  const { choice, set, undo, redo, canUndo, canRedo } = useHistory(start);
  const [section, setSection] = useState<SectionId>("ears");
  const [mood, setMood] = useState<PreviewMood>("idle");
  const [since, setSince] = useState(() => Date.now());
  const state = useMemo<AvatarState>(() => ({ mood, since }), [mood, since]);
  const changeMood = (next: PreviewMood) => { setMood(next); setSince(Date.now()); };
  const at = SECTIONS.indexOf(section);
  const step = useCallback((by: number) => setSection((s) => SECTIONS[(SECTIONS.indexOf(s) + by + SECTIONS.length) % SECTIONS.length]), []);
  const prev = SECTIONS[(at - 1 + SECTIONS.length) % SECTIONS.length], next = SECTIONS[(at + 1) % SECTIONS.length];

  // Q and E step through the sections, Ctrl/⌘+Z undoes and Ctrl/⌘+Shift+Z (or Y) redoes, from anywhere in the editor.
  const onKeyDown = (event: KeyboardEvent) => {
    if (typing(event.target) || event.altKey) return;
    const key = event.key.toLowerCase(), mod = event.ctrlKey || event.metaKey;
    if (mod && key === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
    else if (mod && key === "y") { event.preventDefault(); redo(); }
    else if (!mod && (key === "q" || key === "e")) { event.preventDefault(); step(key === "q" ? -1 : 1); }
  };

  const summary = [`${choice.body} body`, choice.ears !== "none" && `${choice.ears} ears`, choice.eyes !== "normal" && `${choice.eyes} eyes`, choice.head !== "none" && choice.head]
    .filter(Boolean).join(" · ");

  return (
    <Dialog open layout="page" className="creature-editor" titleId={titleId} title={WORDS.title} eyebrow={WORDS.eyebrow} onClose={onClose} flush>
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- shortcuts for the whole editor, each also a button */}
      <div className="ce-grid" onKeyDown={onKeyDown}>
        <SectionNav section={section} choice={choice} panelId={panelId} onPick={setSection} />

        <section className="ce-preview" aria-label={WORDS.preview}>
          <div className="ce-toolbar" role="toolbar" aria-label={WORDS.toolbar}>
            <Button variant="ghost" tone="neutral" size="icon-sm" aria-label={WORDS.undo} title={`${WORDS.undo} (Ctrl+Z)`} disabled={!canUndo} onClick={undo}><Undo2 size={16} aria-hidden /></Button>
            <Button variant="ghost" tone="neutral" size="icon-sm" aria-label={WORDS.redo} title={`${WORDS.redo} (Ctrl+Shift+Z)`} disabled={!canRedo} onClick={redo}><Redo2 size={16} aria-hidden /></Button>
            <span className="ce-toolbar-rule" aria-hidden />
            <Button variant="ghost" tone="neutral" size="icon-sm" aria-label={WORDS.reset} title={WORDS.reset} onClick={() => set(effective())}><RotateCcw size={16} aria-hidden /></Button>
            <Button variant="ghost" tone="neutral" size="icon-sm" aria-label={WORDS.copy} title={WORDS.copy} onClick={() => { void globalThis.navigator?.clipboard?.writeText(JSON.stringify(choice, null, 2)).catch(() => {}); }}><Copy size={16} aria-hidden /></Button>
            <Button variant="primary" size="sm" className="ce-randomise" aria-label={WORDS.randomise} onClick={() => set(randomCreature())}><Dices size={16} aria-hidden /><span className="ce-randomise-label">{WORDS.randomise}</span></Button>
          </div>
          <div className="ce-stage">
            <CharacterAvatar spec={spec} choice={choice} state={state} size="pip" liveFace="whole" live
              mouth="playback" mouthLevel={mood === "speaking" ? SPEAKING : undefined} hearLevel={mood === "listening" ? HEARING : undefined}
              label={`${WORDS.preview} · ${WORDS.moods[mood]}`} />
          </div>
          <div className="ce-stage-foot">
            <Segmented size="sm" label={WORDS.state} value={mood} onChange={changeMood} items={MOODS.map((id) => ({ value: id, label: WORDS.moods[id] }))} />
            <p className="ce-summary">{summary}</p>
          </div>
        </section>

        <section className="ce-options" id={panelId} aria-labelledby={`${panelId}-title`}>
          <header className="ce-options-head">
            <Button variant="secondary" size="icon-sm" aria-label={WORDS.previous(WORDS.sections[prev])} title={WORDS.previous(WORDS.sections[prev])} onClick={() => step(-1)}><ChevronLeft size={16} aria-hidden /></Button>
            <div className="ce-options-title">
              <h3 id={`${panelId}-title`}>{WORDS.sections[section]}</h3>
              <p>{WORDS.blurbs[section]}</p>
            </div>
            <Button variant="secondary" size="icon-sm" aria-label={WORDS.next(WORDS.sections[next])} title={WORDS.next(WORDS.sections[next])} onClick={() => step(1)}><ChevronRight size={16} aria-hidden /></Button>
          </header>
          <div className="ce-options-body">
            <Button variant="secondary" size="sm" className="ce-random-section" onClick={() => set(randomIn(choice, section))}><Dices size={14} aria-hidden />{WORDS.randomSection(WORDS.sections[section])}</Button>
            {section === "colour"
              ? <Colours choice={choice} onChange={set} />
              : <Parts key={section} spec={spec} section={section} start={start} choice={choice} onChange={set} />}
          </div>
          <p className="ce-keys" aria-hidden>
            <kbd>↑</kbd><kbd>↓</kbd> {WORDS.keys.section} · <kbd>←</kbd><kbd>→</kbd> {WORDS.keys.options} · <kbd>Q</kbd><kbd>E</kbd> {WORDS.keys.step}
          </p>
        </section>
      </div>
    </Dialog>
  );
}

/** The sections under their headings, each with what the creature wears there; arrow keys move through them. */
function SectionNav({ section, choice, panelId, onPick }: { section: SectionId; choice: CreatureChoice; panelId: string; onPick: (s: SectionId) => void }) {
  const refs = useRef(new Map<SectionId, HTMLButtonElement | null>());
  const onKeyDown = (event: KeyboardEvent) => {
    const by = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const to = SECTIONS[(SECTIONS.indexOf(section) + by + SECTIONS.length) % SECTIONS.length];
    onPick(to); refs.current.get(to)?.focus();
  };
  const worn = (id: SectionId) => (id === "colour" ? colourName(choice.color) : wornIn(choice, id));
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- roving focus over the section buttons
    <nav className="ce-nav" aria-label={WORDS.sectionsNav} onKeyDown={onKeyDown}>
      {SECTION_GROUPS.map(([group, sections]) => (
        <div key={group} className="ce-nav-group" role="group" aria-labelledby={`ce-nav-${group}`}>
          <span className="ce-nav-heading" id={`ce-nav-${group}`}>{WORDS.groups[group]}</span>
          {sections.map((id) => (
            <button key={id} ref={(node) => { refs.current.set(id, node); }} type="button" className="ce-nav-item" aria-current={id === section || undefined}
              aria-controls={panelId} tabIndex={id === section ? 0 : -1} onClick={() => onPick(id)}>
              <span className="ce-nav-name">{WORDS.sections[id]}</span>
              <span className="ce-nav-worn">{worn(id)}</span>
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}

const STILL: AvatarState = { mood: "idle" };

/** Arrow keys move between a grid's tiles, row by row as they are laid out; Home and End go to the ends. */
function moveInGrid(event: KeyboardEvent<HTMLDivElement>) {
  const tiles = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(".ce-tile")];
  const from = tiles.indexOf(document.activeElement as HTMLButtonElement);
  if (from < 0) return;
  const cols = Math.max(1, tiles.filter((t) => t.offsetTop === tiles[0].offsetTop).length);
  const to = { ArrowLeft: from - 1, ArrowRight: from + 1, ArrowUp: from - cols, ArrowDown: from + cols, Home: 0, End: tiles.length - 1 }[event.key];
  if (to === undefined) return;
  event.preventDefault(); event.stopPropagation();
  tiles[Math.max(0, Math.min(tiles.length - 1, to))]?.focus();
}

/** A section's tiles, in its groups: each option drawn once, on the creature the editor started from (`start`, fixed), so
 *  a pick re-renders none of them (a tile's face is kept under the part alone, in the editor's own pool of faces). */
function Parts({ spec, section, start, choice, onChange }: { spec: ReturnType<typeof avatarFor>; section: PartSection; start: CreatureChoice; choice: CreatureChoice; onChange: (choice: CreatureChoice) => void }) {
  const groups = useMemo(() => groupsOf(section), [section]);
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- arrow keys between the tile buttons
    <div className="ce-groups" onKeyDown={moveInGrid}>
      {groups.map(({ id, options }) => (
        <div key={id} className="ce-group" role="group" aria-labelledby={`ce-g-${section}-${id}`}>
          <h4 className="ce-group-title" id={`ce-g-${section}-${id}`}>{WORDS.optionGroups[id] ?? id}</h4>
          <div className="ce-tiles">
            {options.map(({ label, candidate }) => {
              const on = isOn(choice, section, label);
              const wearing = section === "face" && label !== "none" ? { ...start, face: label } : pick(start, section, label);
              return (
                <button key={label} type="button" className="ce-tile" aria-pressed={on} aria-label={candidate ? `${label} (${WORDS.candidate})` : label}
                  data-candidate={candidate || undefined} onClick={() => onChange(pick(choice, section, label))}>
                  <span className="ce-tile-art"><CharacterAvatar spec={spec} choice={wearing} state={STILL} size="small" mouth="still" /></span>
                  <span className="ce-tile-label">{label}</span>
                  {candidate && <span className="ce-tile-new" aria-hidden>{WORDS.candidate}</span>}
                  {on && <span className="ce-tile-check" aria-hidden><Check size={12} strokeWidth={3} /></span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function Colours({ choice, onChange }: { choice: CreatureChoice; onChange: (choice: CreatureChoice) => void }) {
  return (
    <div className="ce-groups">
      {(Object.keys(WORDS.colours) as ColourKey[]).map((key) => {
        const all = coloursOf(key), bySet = [undefined, ...new Set(all.map((c) => c.set).filter(Boolean))] as (string | undefined)[];
        return (
          <div key={key} className="ce-group" role="group" aria-label={WORDS.colours[key]}>
            <h4 className="ce-group-title">{WORDS.colours[key]}</h4>
            {bySet.map((set) => (
              <div key={set ?? "today"} className="ce-swatch-row">
                <span className="ce-swatch-set">{set ? <>{set} <span className="ce-tile-new">{WORDS.candidate}</span></> : WORDS.today}</span>
                <div className="ce-swatches">
                  {all.filter((c) => c.set === set).map(({ hex }) => (
                    <button key={hex} type="button" className="ce-swatch" style={{ background: hex }} aria-pressed={choice[key] === hex}
                      aria-label={swatchName(hex, set)} title={swatchName(hex, set)} onClick={() => onChange({ ...choice, [key]: hex })}>
                      {choice[key] === hex && <Check size={14} strokeWidth={3} aria-hidden />}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** A swatch's name: its colour in words, its hex, and the candidate set it comes from. */
const swatchName = (hex: string, set?: string) => `${colourName(hex)} ${hex}${set ? ` (${set} set, ${WORDS.candidate})` : ""}`;

