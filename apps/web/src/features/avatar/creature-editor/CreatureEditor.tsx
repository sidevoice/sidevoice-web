import { useId, useMemo, useState } from "react";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { CharacterAvatar } from "../CharacterAvatar";
import { avatarFor } from "../avatar-spec";
import type { AvatarState, MouthLevel } from "../avatar-state";
import { creatureFromSeed, rollCreature, withCandidates, type CreatureChoice } from "../creature/catalogue";
import { useCreatureCandidates } from "../creature-variants";
import { colourName, coloursOf, isOn, optionsOf, pick, SECTIONS, type ColourKey, type SectionId } from "./editor-options";
import "./creature-editor.css";

/* VARIANTS (operator to decide, night shift 2026-11-29, sidevoice-web#643): the creature editor. With the preview's
 * `creatureEditor` card on, a paint-brush button (CreatureEditorEntry.tsx) sits in the stage tile's corner and opens this full-screen editor, loaded only then: the
 * sections down the left, the creature large in the middle (live, the app's own renderer: CharacterAvatar with the
 * choice given), and the section's options on the right, each a tile showing the creature wearing it. It starts from
 * the creature the stage shows (its seed's, with the VARIANTS cards' picks) and saves nothing: it is for combining parts, the candidates included, and seeing
 * them idle, listening and speaking. Shaped so it can later become the app's "crew" settings (sidevoice-playground#132).
 *
 * A preview surface, never shown by the product (the card is off by default): its few words are in English here, not in
 * the catalogues, as the creature lab's are (src/creature-lab). Where it lives later, and its words, is the operator's
 * decision; the option labels are the catalogue's own. */

const WORDS = {
  title: "Creature editor",
  sectionsNav: "Sections",
  preview: "Live creature",
  eyebrow: "Preview · not saved",
  sections: { body: "Body", colour: "Colours", ears: "Ears", eyes: "Eyes", head: "Head", face: "Face", eyewear: "Eyewear" } satisfies Record<SectionId, string>,
  colours: { color: "Body colour", accent: "Accent", iris: "Iris" } satisfies Record<ColourKey, string>,
  moods: { idle: "Idle", listening: "Listening", speaking: "Speaking" },
  randomise: "Randomise",
  reset: "This conversation's",
  copy: "Copy as JSON",
  candidate: "new",
  state: "State",
  several: "Several can be worn",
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

export function CreatureEditor({ seed, onClose }: { seed: string; onClose: () => void }) {
  const titleId = useId();
  const spec = useMemo(() => avatarFor(seed), [seed]);
  // The creature the stage shows: its seed's, with what the VARIANTS cards put on it. Also what the tiles are drawn on.
  const { picks } = useCreatureCandidates();
  const effective = () => withCandidates(creatureFromSeed(seed), picks, seed);
  const [start] = useState<CreatureChoice>(effective);
  const [choice, setChoice] = useState<CreatureChoice>(start);
  const [section, setSection] = useState<SectionId>("ears");
  const [mood, setMood] = useState<PreviewMood>("idle");
  const [since, setSince] = useState(() => Date.now());
  const state = useMemo<AvatarState>(() => ({ mood, since }), [mood, since]);
  const changeMood = (next: PreviewMood) => { setMood(next); setSince(Date.now()); };
  return (
    <Dialog open layout="page" className="creature-editor" titleId={titleId} title={WORDS.title} eyebrow={WORDS.eyebrow} onClose={onClose} flush>
      <div className="creature-editor-grid">
        <nav className="creature-editor-nav" aria-label={WORDS.sectionsNav}>
          {SECTIONS.map((id) => (
            <button key={id} type="button" className="creature-editor-section" aria-current={id === section || undefined} onClick={() => setSection(id)}>{WORDS.sections[id]}</button>
          ))}
        </nav>
        <section className="creature-editor-preview" aria-label={WORDS.preview}>
          <div className="creature-editor-stage">
            <CharacterAvatar spec={spec} choice={choice} state={state} size="pip" liveFace="whole" live
              mouth="playback" mouthLevel={mood === "speaking" ? SPEAKING : undefined} hearLevel={mood === "listening" ? HEARING : undefined}
              label={`${WORDS.title} · ${WORDS.moods[mood]}`} />
          </div>
          <div className="creature-editor-moods" role="group" aria-label={WORDS.state}>
            {MOODS.map((id) => <Button key={id} size="sm" variant={id === mood ? "primary" : "secondary"} aria-pressed={id === mood} onClick={() => changeMood(id)}>{WORDS.moods[id]}</Button>)}
          </div>
          <div className="creature-editor-actions">
            <Button size="sm" variant="ghost" onClick={() => setChoice(rollCreature(Math.random))}>{WORDS.randomise}</Button>
            <Button size="sm" variant="ghost" onClick={() => setChoice(effective())}>{WORDS.reset}</Button>
            <Button size="sm" variant="ghost" onClick={() => { void globalThis.navigator?.clipboard?.writeText(JSON.stringify(choice, null, 2)).catch(() => {}); }}>{WORDS.copy}</Button>
          </div>
        </section>
        <section className="creature-editor-options" aria-label={WORDS.sections[section]}>
          {section === "colour"
            ? <Colours choice={choice} onChange={setChoice} />
            : <Parts spec={spec} section={section} start={start} choice={choice} onChange={setChoice} />}
        </section>
      </div>
    </Dialog>
  );
}

const STILL: AvatarState = { mood: "idle" };

/** A section's tiles: each option drawn once, on the creature the editor started from (`start`, fixed), so a pick
 *  re-renders none of them (a tile's face is kept under the part alone, in the editor's own pool of faces). */
function Parts({ spec, section, start, choice, onChange }: { spec: ReturnType<typeof avatarFor>; section: Exclude<SectionId, "colour">; start: CreatureChoice; choice: CreatureChoice; onChange: (choice: CreatureChoice) => void }) {
  const options = optionsOf(section);
  return (
    <>
      <h3 className="creature-editor-heading">{WORDS.sections[section]}{section === "face" && <span className="creature-editor-hint">{WORDS.several}</span>}</h3>
      <div className="creature-editor-tiles">
        {options.map(({ label, candidate }) => {
          const on = isOn(choice, section, label);
          const wearing = section === "face" && label !== "none" ? { ...start, face: label } : pick(start, section, label);
          const name = candidate ? `${label} (${WORDS.candidate})` : label;
          return (
            <button key={label} type="button" className="creature-editor-tile" aria-pressed={on} aria-label={name} data-candidate={candidate || undefined} onClick={() => onChange(pick(choice, section, label))}>
              <CharacterAvatar spec={spec} choice={wearing} state={STILL} size="small" mouth="still" />
              <span className="creature-editor-tile-label">{label}</span>
              {candidate && <span className="creature-editor-new">{WORDS.candidate}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}

function Colours({ choice, onChange }: { choice: CreatureChoice; onChange: (choice: CreatureChoice) => void }) {
  return (
    <>
      {(Object.keys(WORDS.colours) as ColourKey[]).map((key) => (
        <div key={key} className="creature-editor-colours" role="group" aria-label={WORDS.colours[key]}>
          <h3 className="creature-editor-heading">{WORDS.colours[key]}</h3>
          <div className="creature-editor-swatches">
            {coloursOf(key).map(({ hex, set }) => (
              <button key={hex} type="button" className="creature-editor-swatch" style={{ background: hex }} aria-pressed={choice[key] === hex}
                aria-label={swatchName(hex, set)} title={swatchName(hex, set)} data-candidate={set ? "" : undefined}
                onClick={() => onChange({ ...choice, [key]: hex })} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

/** A swatch's name: its colour in words, its hex, and the candidate set it comes from. */
const swatchName = (hex: string, set?: string) => `${colourName(hex)} ${hex}${set ? ` (${set} set, ${WORDS.candidate})` : ""}`;
