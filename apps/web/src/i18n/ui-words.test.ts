import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test } from "vitest";
import { uiFormatLocale, uiText } from "@sidevoice/ui";
import { setUiLanguage } from "./translator";

/* The components module reads its words through the one registration this app makes (translator.ts `configureUi`): the
 * catalogue's words, in the language spoken now, a counted key in the form its count asks for. Every page that draws the
 * components registers before it draws: a page that forgot would show keys. */
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
afterEach(() => setUiLanguage("en"));

test("the module's words are the catalogue's, in the language spoken now", () => {
  setUiLanguage("en");
  expect(uiText("ui.close")).toBe("Close");
  expect(uiText("ui.closeNamed", { name: "Settings" })).toBe("Close Settings");
  expect(uiText("ui.languagePicker.noMatch", { query: "x" })).toBe("No language matches “x”.");
  setUiLanguage("es");
  expect(uiText("ui.cancel")).toBe("Cancelar");
  expect(uiFormatLocale()).toBe("es");
});

test("a counted key takes the form its count asks for, by the language's rules", () => {
  setUiLanguage("en");
  expect([1, 2].map((n) => uiText("ui.select.results", { n }))).toEqual(["1 result", "2 results"]);
  setUiLanguage("pl");
  const forms = [1, 2, 5].map((n) => uiText("ui.select.results", { n }));
  expect(new Set(forms).size).toBe(3);
  expect(forms.every((form) => !form.includes("ui.select"))).toBe(true);
});

/** Every page's entry (the HTML pages' module scripts and the catalogue's preview), with its source. */
function entries() {
  const pages = readdirSync(web).filter((file) => file.endsWith(".html")).flatMap((file) =>
    [...readFileSync(path.join(web, file), "utf8").matchAll(/<script type="module" src="\/(src\/[^"]+)"/g)].map((match) => match[1]));
  return [...pages, ".storybook/preview.tsx"].map((file) => ({ file, source: readFileSync(path.join(web, file), "utf8") }));
}

test("every page that draws the components registers their words first", () => {
  const drawing = entries().filter(({ source }) => source.includes('"@sidevoice/ui/styles.css"'));
  expect(drawing.map(({ file }) => file)).toEqual(expect.arrayContaining(["src/main.tsx", "src/call-controls/main.tsx", "src/journeys/main.tsx", ".storybook/preview.tsx"]));
  const silent = drawing.filter(({ source }) => !/import\s+(?:[^"']*from\s+)?["'][./]*(?:src\/)?i18n\/translator["']/.test(source) && !source.includes("configureUi("));
  expect(silent.map(({ file }) => file), "entries that draw the components without registering their words").toEqual([]);
  expect(readFileSync(path.join(web, "src/test/setup.ts"), "utf8")).toMatch(/from "\.\.\/i18n\/translator"/);
});
