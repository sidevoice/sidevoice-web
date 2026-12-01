import { afterEach, expect, test } from "vitest";
import { createPlaygroundMock, type PlaygroundMock } from "./mock-room";

/* The playground's "Paired with nothing" (V11): the pairings set aside and given back, decided by the room as it is now — a
 * machine paired meanwhile is paired, and is what the next "on" sets aside. */

let mock: PlaygroundMock | null = null;
afterEach(() => { mock?.dispose(); mock = null; });

const fps = (m: PlaygroundMock) => m.store.getState().facts.pairings.map((pairing) => pairing.fp);

test("on sets the pairings aside (the call left), off gives them back, the conversation looked at too", () => {
  mock = createPlaygroundMock("app");
  const before = fps(mock);
  expect(before.length).toBeGreaterThan(0);
  mock.store.patch({ viewedThread: "fp-nuc|t-notes" } as never);
  mock.setUnpaired(true);
  expect(fps(mock)).toEqual([]);
  expect(mock.store.getState().facts.ws).toBeNull();
  expect(mock.store.getState().join?.unpaired).toBe(true);
  mock.setUnpaired(false);
  expect(fps(mock)).toEqual(before);
  expect(mock.store.getState().facts.viewedThread).toBe("fp-nuc|t-notes");
});

test("a machine paired while it was on is paired: on again sets that aside, and off never brings the old set back over it", () => {
  mock = createPlaygroundMock("app");
  mock.setUnpaired(true);
  const fresh = { fp: "fp-new", host: "New", urls: [], device_id: "d-new", paired_at: 1, revoked: false };
  mock.store.patch({ pairings: [fresh] } as never);
  // Off now has nothing to give back over the new pairing.
  mock.setUnpaired(false);
  expect(fps(mock)).toEqual(["fp-new"]);
  mock.setUnpaired(true);
  expect(fps(mock)).toEqual([]);
  mock.setUnpaired(false);
  expect(fps(mock)).toEqual(["fp-new"]);
});
