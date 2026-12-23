import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";

/* What is laid on the desktop card's picture of the stage (its badge: call-view.css) scales with the tile, so no size inside it may hang
 * on the tile's or the window's width, and its text stays within its bounds. The room's stage lays nothing on its tile. */
const css = readFileSync(resolve(__dirname, "call-view.css"), "utf8");

test("nothing laid on the tile changes size at a breakpoint of the tile's width", () => {
  expect(css).not.toMatch(/@container\s+stage/);
});

test("the tile's words follow the tile within readable bounds", () => {
  const bounds = (name: string) => [...css.matchAll(new RegExp(`--${name}:\\s*(?:calc\\()?clamp\\((\\d+)px,\\s*calc\\([^;]*?\\),\\s*(\\d+)px\\)`, "g"))].map((m) => [Number(m[1]), Number(m[2])]);
  expect(bounds("chip-fs")).toEqual([[11, 15]]);
});
