import { afterAll, beforeAll, expect, test } from "vitest";
import { installCanvas2d } from "../../../test/canvas-2d";
import { PH, posterArt, posterBounty, posterSeed, PW } from "./poster.js";

/* The wanted poster (poster.js, the design reference's creator's, line for line): what it is rolled from, and its art. */

let restore: () => void;
beforeAll(() => { restore = installCanvas2d(); });
afterAll(() => restore());

const words = { title: "WANTED", status: "ONLINE OR PAUSED", fine: ["A", "B", "C"] as [string, string, string] };

test("its paper and bounty are rolled from the creature, as the reference's creator rolls them; the bounty in the interface's language", () => {
  const seed = posterSeed({ body: "round", color: "#6cc4a4", accent: "#e86a8a", iris: "#3d78c4", ears: "cat", head: "none", face: "none" });
  expect(seed).toBe("round|#6cc4a4|#e86a8a|#3d78c4|cat|none|none");
  // the reference's own figure for this creature
  expect(posterBounty(seed, "en")).toBe("859,000,000-");
  expect(posterBounty(seed, "es")).toBe("859.000.000-");
});

test("the art is drawn once, at its scale, with a margin for its drop shadow", () => {
  const art = posterArt(null, 0.5, "seed", words, "123,000,000-");
  expect([art.width, art.height]).toEqual([Math.ceil((PW + 80) * 0.5), Math.ceil((PH + 80) * 0.5)]);
});
