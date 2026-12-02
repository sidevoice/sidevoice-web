import { afterEach, expect, test, vi } from "vitest";
import { READING_MS, ROOM_FLOOR, speechLevels, standInForAudio, startVoice, writeLevel } from "./simulated-voice";

/* The voice the catalogue's live story and the playground drive (journeys/simulated-voice.ts): speech-like, the same on every visit,
 * a turn open while it speaks, nothing heard silent or muted, held by a pause, and written where the runtime writes the level. */

afterEach(() => { vi.useRealTimers(); delete window.sidevoiceAudio; });

test("speech: phrases of syllables over the floor with pauses at the floor, inside the meter's scale, the same every time", () => {
  const voice = speechLevels(7);
  const levels = Array.from({ length: 12_000 / 10 }, (_, index) => voice(index * 10));
  expect(Math.min(...levels)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...levels)).toBeLessThanOrEqual(1);
  // Loud speech and pauses at the room's floor, both.
  expect(levels.filter((level) => level > 0.55).length).toBeGreaterThan(levels.length / 10);
  expect(levels.filter((level) => level < ROOM_FLOOR + 0.03).length).toBeGreaterThan(levels.length / 10);
  // It moves like syllables (many rises a second), not one slow wave.
  let rises = 0;
  for (let index = 2; index < levels.length; index += 1) if (levels[index - 1] > 0.5 && levels[index - 2] <= 0.5) rises += 1;
  expect(rises).toBeGreaterThan(20);
  // Seeded and looping: the same voice again, and again after the loop.
  expect(speechLevels(7)(4321)).toBe(voice(4321));
  expect(voice(4321 + 12_000)).toBeCloseTo(voice(4321), 6);
  expect(speechLevels(8)(4321)).not.toBe(voice(4321));
});

test("speaking opens the turn and moves the level; quiet closes it at the floor; silent and muted hear nothing; a pause holds it", () => {
  vi.useFakeTimers();
  const levels: number[] = [];
  const turns: boolean[] = [];
  const voice = startVoice({ onLevel: (level) => levels.push(level), onTurn: (open) => turns.push(open) });
  vi.advanceTimersByTime(3_000);
  expect(turns).toEqual([true]);
  expect(Math.max(...levels)).toBeGreaterThan(0.5);
  voice.set("quiet");
  expect(turns).toEqual([true, false]);
  vi.advanceTimersByTime(500);
  expect(voice.level()).toBeLessThan(ROOM_FLOOR);
  for (const moment of ["silent", "muted"] as const) {
    voice.set(moment);
    vi.advanceTimersByTime(200);
    expect(voice.level()).toBe(0);
  }
  voice.set("speaking");
  vi.advanceTimersByTime(1_000);
  voice.pause(true);
  const held = levels.length, at = voice.level();
  vi.advanceTimersByTime(1_000);
  expect(levels.length).toBe(held);
  expect(voice.level()).toBe(at);
  voice.pause(false);
  vi.advanceTimersByTime(READING_MS * 3);
  expect(levels.length).toBeGreaterThan(held);
  voice.stop();
  const stopped = levels.length;
  vi.advanceTimersByTime(1_000);
  expect(levels.length).toBe(stopped);
});

test("where this page cannot open a microphone, it says so and the simulated voice goes on", async () => {
  const voice = startVoice({ onLevel: () => undefined, onTurn: () => undefined });
  // jsdom has no microphone and no audio: the host begins none.
  await expect(voice.microphone()).resolves.toBe("unavailable");
  expect(voice.level()).toBeGreaterThanOrEqual(0);
  voice.stop();
});

test("written where the runtime writes it: --mic-level on the pill, the meter's value, and the turn's bars' level, given back after", () => {
  const pill = document.createElement("div"), meter = document.createElement("span");
  writeLevel(pill, 0.734, meter);
  expect(pill.style.getPropertyValue("--mic-level")).toBe("0.73");
  expect(meter.getAttribute("aria-valuenow")).toBe("73");
  const before = { readWaveform: () => null, level: () => 0.2 };
  window.sidevoiceAudio = before;
  const giveBack = standInForAudio(() => 0.9);
  expect(window.sidevoiceAudio?.level?.()).toBe(0.9);
  giveBack();
  expect(window.sidevoiceAudio).toBe(before);
});

test("two voices standing in at once (a story drawn twice) go in either order and leave the page as it was; a stopped one reads silence", () => {
  const was = { readWaveform: () => null, level: () => 0.2 };
  window.sidevoiceAudio = was;
  const first = standInForAudio(() => 0.5), second = standInForAudio(() => 0.6);
  expect(window.sidevoiceAudio?.level?.()).toBe(0.6);
  first();
  expect(window.sidevoiceAudio?.level?.()).toBe(0.6);
  second();
  expect(window.sidevoiceAudio).toBe(was);
  delete window.sidevoiceAudio;
  const a = standInForAudio(() => 0.5), b = standInForAudio(() => 0.6);
  b(); a();
  expect(window.sidevoiceAudio).toBeUndefined();
  const voice = startVoice({ onLevel: () => undefined, onTurn: () => undefined });
  voice.stop();
  expect(voice.level()).toBe(0);
});
