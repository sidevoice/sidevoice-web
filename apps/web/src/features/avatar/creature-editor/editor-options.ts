import {
  BODIES, CANDIDATE_COLOURS, CANDIDATE_EYES, CANDIDATE_SLOTS, EYE_OPTS, IRIS, PAL, rollCreature, SHINY, SLOTS,
  type CreatureChoice, type Random, type SlotKey,
} from "../creature/catalogue";

/* What the creature editor offers (the preview's, sidevoice-web#643): every option the catalogue has, the candidates the
 * VARIANTS cards put up included (marked `candidate`), grouped as the editor's sections and, inside a section, as its
 * groups of tiles. Nothing here is new data: it reads the catalogue's tables, so an option added there shows here, and
 * one decided away goes with it. */

export type SectionId = "body" | "colour" | SlotKey | "eyes";
export type PartSection = Exclude<SectionId, "colour">;

/** An option of a section: its label (the catalogue's, what a choice keeps) and whether it is a candidate still to be
 *  picked by the operator (sidevoice-web#643). */
export interface EditorOption { label: string; candidate: boolean }
/** A run of tiles under a caption ("Bunny", "Hats"…), in the order the section shows them. */
export interface OptionGroup { id: string; options: EditorOption[] }

/** A colour of a colour group: its hex, and the candidate set it comes from (none: today's palette). */
export interface EditorColour { hex: string; set?: string }
export type ColourKey = "color" | "accent" | "iris";

/** The sections down the editor's side, under their headings (the original customiser's creator, playground#132). */
export const SECTION_GROUPS: readonly (readonly [group: "creature" | "head" | "face", sections: readonly SectionId[]])[] = [
  ["creature", ["body", "colour"]],
  ["head", ["ears", "head"]],
  ["face", ["eyes", "face", "eyewear"]],
];
export const SECTIONS: readonly SectionId[] = SECTION_GROUPS.flatMap(([, sections]) => sections);
export const MULTI: ReadonlySet<SectionId> = new Set(SLOTS.filter((slot) => slot[3]?.multi).map((slot) => slot[0]));

const today = (labels: readonly string[]): EditorOption[] => labels.map((label) => ({ label, candidate: false }));
const candidates = (labels: readonly string[]): EditorOption[] => labels.map((label) => ({ label, candidate: true }));

/** The options of a section that is a list of parts (every section but the colours): today's, then the candidates. */
export function optionsOf(section: PartSection): EditorOption[] {
  if (section === "body") return today(BODIES);
  if (section === "eyes") return [...today(EYE_OPTS.map(([label]) => label)), ...candidates(CANDIDATE_EYES.map(([label]) => label))];
  const slot = SLOTS.find(([key]) => key === section)!;
  return [...today(slot[2].map(([label]) => label)), ...candidates(CANDIDATE_SLOTS[section].map(([label]) => label))];
}

/** The hats among the head's options (the rest sit on the head: leaves, antennae, bows, headphones…). */
const HATS = new Set(["party hat", "cap", "bobble hat", "straw hat", "wizard hat", "top hat", "cowboy hat", "chef hat", "pirate hat", "beret",
  "propeller cap", "mortarboard", "pilot helmet", "horned helmet", "royal crown"]);

/** A section's options in its groups: the ears by family (the bunny ones together, today's bunny with them), the head's
 *  hats apart from what sits on the head, and elsewhere today's options then the new ones. */
export function groupsOf(section: PartSection): OptionGroup[] {
  const all = optionsOf(section);
  const split = (rules: readonly (readonly [id: string, test: (o: EditorOption) => boolean])[]) =>
    rules.map(([id, test]) => ({ id, options: all.filter((o) => test(o) && !rules.slice(0, rules.findIndex((r) => r[0] === id)).some(([, t]) => t(o))) }))
      .filter((group) => group.options.length);
  if (section === "body") return [{ id: "shapes", options: all }];
  if (section === "ears") { const [bunny, ...rest] = split([["bunny", (o) => o.label.startsWith("bunny")], ["classic", (o) => !o.candidate], ["families", () => true]]); return [rest[0], bunny, ...rest.slice(1)]; }
  if (section === "head") return split([["hats", (o) => HATS.has(o.label)], ["top", () => true]]).reverse();
  return split([["classic", (o) => !o.candidate], ["new", () => true]]);
}

const unique = (colours: EditorColour[]) => colours.filter((c, i) => colours.findIndex((o) => o.hex === c.hex) === i);
const sets = Object.entries(CANDIDATE_COLOURS);

/** The colours a colour group offers: today's palette, then each candidate set's. */
export function coloursOf(key: ColourKey): EditorColour[] {
  if (key === "iris") return unique([...IRIS.map((hex) => ({ hex })), ...sets.flatMap(([set, { iris }]) => iris.map((hex) => ({ hex, set })))]);
  const palette = key === "color" ? [...PAL, SHINY] : PAL;
  return unique([...palette.map((hex) => ({ hex })), ...sets.flatMap(([set, { body }]) => body.map((hex) => ({ hex, set })))]);
}

/** Whether `choice` has `label` in `section`. */
export function isOn(choice: CreatureChoice, section: PartSection, label: string): boolean {
  const value = choice[section];
  return MULTI.has(section) ? value.split(",").includes(label) : value === label;
}

/** `choice` with `label` picked in `section`. In a slot that takes several (the face), a pick is added or taken off,
 *  and "none" takes everything off. */
export function pick(choice: CreatureChoice, section: PartSection, label: string): CreatureChoice {
  if (!MULTI.has(section) || label === "none") return { ...choice, [section]: label };
  const worn = choice[section].split(",").filter((v) => v && v !== "none");
  const next = worn.includes(label) ? worn.filter((v) => v !== label) : [...worn, label];
  return { ...choice, [section]: next.length ? next.join(",") : "none" };
}

const any = <T,>(list: readonly T[], random: Random) => list[Math.floor(random() * list.length)];

/** `choice` with a section drawn afresh from everything it offers (the candidates included), never what it had. */
export function randomIn(choice: CreatureChoice, section: SectionId, random: Random = Math.random): CreatureChoice {
  if (section === "colour") {
    const rolled = rollCreature(random);
    return { ...choice, color: rolled.color, accent: rolled.accent, iris: rolled.iris };
  }
  const options = optionsOf(section).filter((o) => o.label !== choice[section] && (section === "body" || o.label !== "none"));
  return { ...choice, [section]: any(options, random).label };
}

/** A whole creature drawn afresh: a roll's body and colours (in harmony), and each part from everything on offer,
 *  sometimes none, as rolled creatures wear them. */
export function randomCreature(random: Random = Math.random): CreatureChoice {
  const rolled = rollCreature(random), out = { ...rolled };
  for (const section of ["ears", "head", "face", "eyewear"] as const) out[section] = random() < ({ ears: 0.6, head: 0.7, face: 0.3, eyewear: 0.25 })[section] ? any(optionsOf(section).slice(1), random).label : "none";
  out.eyes = random() < 0.5 ? "normal" : any(optionsOf("eyes").slice(1), random).label;
  return out;
}

/** What a choice wears in a section, in words: the label, "none", or the face's several joined. */
export function wornIn(choice: CreatureChoice, section: PartSection): string {
  return choice[section].split(",").join(", ");
}

/** A colour in words (its lightness, its hue family), for a swatch that is otherwise only a hex. */
export function colourName(hex: string): string {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d < 0.08) return l > 0.85 ? "white" : l < 0.2 ? "black" : l < 0.5 ? "dark grey" : "grey";
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const family = h < 15 || h >= 345 ? "red" : h < 40 ? "orange" : h < 65 ? "yellow" : h < 160 ? "green" : h < 195 ? "teal" : h < 255 ? "blue" : h < 290 ? "violet" : h < 330 ? "pink" : "rose";
  const s = d / (1 - Math.abs(2 * l - 1));
  const tone = l > 0.75 ? "pale " : l < 0.32 ? "dark " : s < 0.35 ? "muted " : "";
  return tone + family;
}
