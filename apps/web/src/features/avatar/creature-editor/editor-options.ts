import {
  BODIES, CANDIDATE_COLOURS, CANDIDATE_EYES, CANDIDATE_SLOTS, EYE_OPTS, IRIS, PAL, SHINY, SLOTS,
  type CreatureChoice, type SlotKey,
} from "../creature/catalogue";

/* What the creature editor offers (the preview's, sidevoice-web#643): every option the catalogue has, the candidates the
 * VARIANTS cards put up included (marked `candidate`), grouped as the editor's sections. Nothing here is new data: it
 * reads the catalogue's tables, so an option added there shows here, and one decided away goes with it. */

export type SectionId = "body" | "colour" | SlotKey | "eyes";

/** An option of a section: its label (the catalogue's, what a choice keeps) and whether it is a candidate still to be
 *  picked by the operator (sidevoice-web#643). */
export interface EditorOption { label: string; candidate: boolean }

/** A colour of a colour group: its hex, and the candidate set it comes from (none: today's palette). */
export interface EditorColour { hex: string; set?: string }
export type ColourKey = "color" | "accent" | "iris";

export const SECTIONS: readonly SectionId[] = ["body", "colour", "ears", "eyes", "head", "face", "eyewear"];
export const MULTI: ReadonlySet<SectionId> = new Set(SLOTS.filter((slot) => slot[3]?.multi).map((slot) => slot[0]));

const today = (labels: readonly string[]): EditorOption[] => labels.map((label) => ({ label, candidate: false }));
const candidates = (labels: readonly string[]): EditorOption[] => labels.map((label) => ({ label, candidate: true }));

/** The options of a section that is a list of parts (every section but the colours). */
export function optionsOf(section: Exclude<SectionId, "colour">): EditorOption[] {
  if (section === "body") return today(BODIES);
  if (section === "eyes") return [...today(EYE_OPTS.map(([label]) => label)), ...candidates(CANDIDATE_EYES.map(([label]) => label))];
  const slot = SLOTS.find(([key]) => key === section)!;
  return [...today(slot[2].map(([label]) => label)), ...candidates(CANDIDATE_SLOTS[section].map(([label]) => label))];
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
export function isOn(choice: CreatureChoice, section: Exclude<SectionId, "colour">, label: string): boolean {
  const value = choice[section];
  return MULTI.has(section) ? value.split(",").includes(label) : value === label;
}

/** `choice` with `label` picked in `section`. In a slot that takes several (the face), a pick is added or taken off,
 *  and "none" takes everything off. */
export function pick(choice: CreatureChoice, section: Exclude<SectionId, "colour">, label: string): CreatureChoice {
  if (!MULTI.has(section) || label === "none") return { ...choice, [section]: label };
  const worn = choice[section].split(",").filter((v) => v && v !== "none");
  const next = worn.includes(label) ? worn.filter((v) => v !== label) : [...worn, label];
  return { ...choice, [section]: next.length ? next.join(",") : "none" };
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
