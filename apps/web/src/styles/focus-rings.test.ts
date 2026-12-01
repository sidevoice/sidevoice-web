import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

/* Focus rings are for the keyboard (operator, 2026-12-01; ui/styles/components.css "Rings are for the keyboard", lib/input-modality.ts). What
 * the stylesheets may write for it, so no ring is left behind after a press or a tap:
 *  - a ring is drawn on :focus-visible, never on :focus, which every click on a button matches (a bare :focus may only take
 *    the browser's own ring away);
 *  - a ring is an outline on what has focus, which the root's data-input="pointer" takes away everywhere at once; one drawn
 *    otherwise (a box-shadow halo, a border), or on anything else (a group around it, a sibling, a pseudo-element), says
 *    that attribute itself, or belongs to a text field;
 *  - :focus-within draws no ring but a text field's own box (the field inside is where the typing goes). */
const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** The app's stylesheets, and the catalogue's own (it draws the same components). */
const catalogue = path.resolve(src, "../.storybook/catalogue.css");
const sheets = [...readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".css"))
  .map((file) => [file.split(path.sep).join("/"), readFileSync(path.join(src, file), "utf8")] as const),
  [".storybook/catalogue.css", readFileSync(catalogue, "utf8")] as const];

/** The boxes that are text fields (or a text field's own box, around its input), whose ring shows whenever they have focus. */
const TEXT_FIELDS = [".ui-input", ".ui-textarea", ".composer-field", ".pt-composer-field", ".voice-picker-search"];
/** What draws a ring. */
const RING = /^(outline(-color|-style|-width)?|box-shadow|border(-color)?)$/;
const NONE = /^(none|0|0px|transparent)$/;

interface Rule { file: string; selector: string; ring: string[] }

/** Every style rule (inside @media and @supports too), with the declarations that draw a ring. */
function rules(): Rule[] {
  const found: Rule[] = [];
  for (const [file, css] of sheets) {
    const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const match of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const ring = match[2].split(";").map((declaration) => declaration.split(":")).filter(([property, ...value]) =>
        RING.test(property?.trim() ?? "") && !NONE.test(value.join(":").replace(/!important/, "").trim())).map(([property]) => property.trim());
      found.push({ file, selector: match[1].trim(), ring });
    }
  }
  return found;
}

/** A selector list's selectors, split at its own commas (not those inside :is(), :not(), :has()). */
function selectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === "(") depth++;
    else if (list[i] === ")") depth--;
    else if (list[i] === "," && depth === 0) { out.push(list.slice(start, i).trim()); start = i + 1; }
  }
  return [...out, list.slice(start).trim()];
}

const each = () => rules().flatMap((rule) => selectors(rule.selector).map((selector) => ({ ...rule, selector })));
const gated = (selector: string) => selector.includes('[data-input="pointer"]');
const textField = (selector: string) => TEXT_FIELDS.some((field) => new RegExp(field.replace(".", "\\.") + "(?![-\\w])").test(selector));
const where = ({ file, selector, ring }: Rule) => `${file}: ${selector} { ${ring.join(", ")} }`;
/** Whether what a selector styles is not the element with focus: a combinator or a pseudo-element after its last
 *  :focus-visible (outside parentheses), or a :focus-visible only inside :has(). */
function elsewhere(selector: string) {
  if (/:has\([^)]*:focus-visible/.test(selector) && !/:focus-visible/.test(selector.replace(/:has\([^)]*\)/g, ""))) return true;
  const after = selector.slice(selector.lastIndexOf(":focus-visible") + ":focus-visible".length);
  let depth = 0;
  for (let i = 0; i < after.length; i++) {
    const c = after[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (depth === 0 && (/[\s>+~]/.test(c) || after.startsWith("::", i))) return true;
  }
  return false;
}

test("the scan finds the stylesheets' focus rules", () => {
  const visible = each().filter((rule) => rule.selector.includes(":focus-visible"));
  expect(visible.length).toBeGreaterThan(40);
  expect(sheets.some(([file]) => file.endsWith("ui/styles/components.css"))).toBe(true);
});

test("the root's pointer input takes every outline ring away, but a text field's", () => {
  const ui = sheets.find(([file]) => file.endsWith("ui/styles/components.css"))![1];
  expect(ui).toContain(':root[data-input="pointer"] :focus:not(:read-write) { outline: none !important; }');
});

test("no ring is drawn on :focus (a click on a button matches it): only :focus-visible", () => {
  const offenders = each().filter((rule) => /:focus(?![-\w])/.test(rule.selector) && rule.ring.length).map(where);
  expect(offenders, "draw it on :focus-visible").toEqual([]);
});

test("a ring that is not an outline, or not on what has focus (a group, a sibling, a pseudo-element), says the pointer's attribute itself (or is a text field's)", () => {
  const offenders = each().filter((rule) => rule.selector.includes(":focus-visible") && !gated(rule.selector) && !textField(rule.selector))
    .filter((rule) => rule.ring.some((property) => !property.startsWith("outline")) || (elsewhere(rule.selector) && rule.ring.length > 0))
    .map(where);
  expect(offenders, 'gate it with :not(:root[data-input="pointer"] *), or draw it as an outline').toEqual([]);
});

test(":focus-within draws no ring but a text field's own box (a group's ring after a press would stay)", () => {
  const offenders = each().filter((rule) => rule.selector.includes(":focus-within") && rule.ring.length && !textField(rule.selector)).map(where);
  expect(offenders, "ring the group with :has(:focus-visible), gated").toEqual([]);
});
