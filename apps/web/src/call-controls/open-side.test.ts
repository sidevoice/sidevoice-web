import { describe, expect, it } from "vitest";
import { openNeed, openSide } from "./open-side";

/* What opens from the floating card opens below it unless the screen has no room there (operator, 2026-12-03, decided). */
describe("openSide", () => {
  const upper = { vertical: "upper", horizontal: "right" } as const;
  const lower = { vertical: "lower", horizontal: "left" } as const;

  it("opens below whenever the room below holds what opens, whichever half the card is in", () => {
    // A card a little below the screen's middle: the old rule sent its captions above; room below holds them.
    expect(openSide(lower, { left: 0, right: 0, below: 400, above: 500 }, 128)).toBe("down");
    expect(openSide(upper, { left: 0, right: 0, below: 400, above: 100 }, 128)).toBe("down");
    // Exactly enough is enough.
    expect(openSide(lower, { left: 0, right: 0, below: 128, above: 900 }, 128)).toBe("down");
  });

  it("opens above only where the room below is short", () => {
    expect(openSide(lower, { left: 0, right: 0, below: 127, above: 900 }, 128)).toBe("up");
    expect(openSide(upper, { left: 0, right: 0, below: 20, above: 300 }, 224)).toBe("up");
    // The host measured below and not above: short below, so above.
    expect(openSide(upper, { left: 0, right: 0, below: 0 }, 120)).toBe("up");
  });

  it("stays below where the screen has even less room above (too short for either)", () => {
    expect(openSide(lower, { left: 0, right: 0, below: 90, above: 60 }, 128)).toBe("down");
    expect(openSide(lower, { left: 0, right: 0, below: 90, above: 90 }, 128)).toBe("up");
  });

  it("keeps the old rule (toward the screen's middle) for a host that does not measure the room below", () => {
    expect(openSide(upper, { left: 10, right: 10 }, 128)).toBe("down");
    expect(openSide(lower, { left: 10, right: 10 }, 128)).toBe("up");
    expect(openSide(lower, undefined, 128)).toBe("up");
    expect(openSide(undefined, undefined, 128)).toBe("down");
    // A value that is not a length is no measure; no end to the room is one.
    expect(openSide(lower, { left: 0, right: 0, below: Number.NaN, above: 0 }, 128)).toBe("up");
    expect(openSide(lower, { left: 0, right: 0, below: Number.POSITIVE_INFINITY }, 128)).toBe("down");
  });

  it("needs, per format, the tallest of what opens there by itself", () => {
    expect(openNeed("card")).toBe(128);
    expect(openNeed("pip")).toBe(280);
    // Resized, the picture opens its list inside it: it needs nothing under it.
    expect(openNeed("pip", false, true)).toBe(0);
    expect(openNeed("avatar")).toBe(224);
    // Controls drawn on the creature: only the voice text's zone opens under it.
    expect(openNeed("avatar", true)).toBeLessThan(openNeed("avatar"));
  });
});
