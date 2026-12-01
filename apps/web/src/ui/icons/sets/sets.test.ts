import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import type { IconSetData } from "../icon-sets";
import { CANDIDATES, ICON_KEYS, SET_FILES, tableOf } from "./map";

/* The candidates' files are made from their table (map.ts) by `npm run icons:sets`: a table changed without running it fails
 * here (a change to how the files are made is `--check`'s to see), and so does a file that holds anything but plain shapes in
 * the text's colour. */

const files = import.meta.glob<{ default: IconSetData; TABLE_HASH: string }>(["./*.ts", "!./*.test.ts", "!./map.ts"], { eager: true });
const fileOf = (name: string) => files[`./${name}.ts`];

test("every file the table names exists, and none it does not", () => {
  const written = Object.keys(files).map((path) => path.slice(2, -3));
  expect(written.sort()).toEqual(SET_FILES.map((file) => file.file).sort());
});

test.each(SET_FILES.map((file) => [file.file, file] as const))("%s is what its table makes (run `npm run icons:sets` after changing map.ts)", (_, file) => {
  const module = fileOf(file.file);
  expect(module.TABLE_HASH).toBe(createHash("sha256").update(tableOf(file)).digest("hex"));
  const candidate = CANDIDATES[file.set];
  const data = module.default;
  expect(data.grid).toBe(candidate.grid);
  expect(data.fill).toBe("weights" in candidate);
  expect(data.stroke).toBe("weights" in candidate ? candidate.weights[file.line].stroke : candidate.line);
  expect(Object.keys(data.icons).sort()).toEqual([...ICON_KEYS].sort());
  const struck = ICON_KEYS.filter((key) => { const pick = candidate.icons[key]; return typeof pick === "object" && "strike" in pick && pick.strike; });
  expect([...data.struck].sort()).toEqual(struck.sort());
});

const SHAPES = /^(path|circle|rect|line|polyline|polygon|ellipse|g)$/;
const ATTRIBUTES = /^(d|fill|stroke|stroke-(width|linecap|linejoin|miterlimit|dasharray|dashoffset|opacity)|c[xy]|r[xy]?|[xy][12]?|width|height|points|opacity|fill-(opacity|rule)|clip-rule|transform|color)$/;

test.each(SET_FILES.map((file) => [file.file] as const))("%s draws plain shapes only, in the text's colour", (name) => {
  for (const [key, body] of Object.entries(fileOf(name).default.icons)) {
    expect(body, key).not.toBe("");
    const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`, "image/svg+xml");
    expect(doc.querySelector("parsererror"), key).toBeNull();
    for (const element of doc.documentElement.querySelectorAll("*")) {
      expect(element.tagName, key).toMatch(SHAPES);
      for (const attribute of element.attributes) {
        expect(attribute.name, `${key} <${element.tagName}>`).toMatch(ATTRIBUTES);
        if (/^(fill|stroke|color)$/.test(attribute.name)) expect(attribute.value, key).toMatch(/^(none|currentColor)$/);
      }
    }
  }
});
