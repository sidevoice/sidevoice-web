import { readFileSync } from "node:fs";
import path from "node:path";
import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TurnPill } from "./TurnPill";
import { VOICE_MARK_SHAPE as TURN_BAR_SHAPE, markBarScales as turnBarScales } from "./VoiceBars";
import { LevelDisplayScope } from "../../lib/level-display";

const stylesheet = () => readFileSync(path.join(import.meta.dirname, "voice-bars.css"), "utf8");
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function reducedMotion(matches: boolean) {
  window.matchMedia = ((media: string) => ({ media, matches, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
}

afterEach(() => {
  delete window.sidevoiceAudio;
  reducedMotion(false);
});

const bars = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>(".turn-bars > i")];

test("five bars, in the brand mark's shape, whichever the phase", () => {
  expect(TURN_BAR_SHAPE.map((share) => Math.round(share * 21))).toEqual([6, 12, 21, 12, 6]);
  for (const phase of ["listening", "transcribing"] as const) {
    const { container, unmount } = render(<TurnPill phase={phase} frozen />);
    expect(bars(container)).toHaveLength(5);
    expect(bars(container).map((bar) => Number(bar.style.getPropertyValue("--s")))).toEqual(TURN_BAR_SHAPE);
    unmount();
  }
});

test("the microphone shows while they speak and turns into the transcript's lines while it is transcribed, in one place; the bars stay and are an image", () => {
  const { container, rerender } = render(<TurnPill phase="listening" frozen />);
  const glyph = container.querySelector(".turn-pill-lead > .turn-glyph");
  const shown = () => container.querySelector(".turn-glyph [data-shown] > svg");
  expect(shown()).toHaveClass("turn-mic");
  expect(container.querySelector(".turn-glyph [data-face=transcribing]")).toHaveAttribute("aria-hidden", "true");
  expect(screen.getByRole("img", { name: "Listening" })).toBe(container.querySelector(".turn-bars"));
  rerender(<TurnPill phase="transcribing" frozen />);
  // The same place, its faces crossfading (IconSwap): the pill keeps its width and the eye follows the voice into text.
  expect(container.querySelector(".turn-pill-lead > .turn-glyph")).toBe(glyph);
  expect(shown()).toHaveClass("turn-lines");
  expect(shown()).toHaveAttribute("data-icon-key", "transcriptLines");
  expect(container.querySelector(".turn-glyph [data-face=listening]")).toHaveAttribute("aria-hidden", "true");
  expect(container.querySelectorAll(".turn-glyph svg")).toHaveLength(2);
  expect(screen.getByRole("img", { name: "Transcribing what you said" })).toBe(container.querySelector(".turn-bars"));
  // No word, no live region of its own: the one announcer is the caller's.
  expect(container).not.toHaveTextContent(/\S/);
  expect(container.querySelector("[role=status]")).toBeNull();
});

test("each bar is its own reading, the newest at the right: the bars are not one shape scaled by one level", () => {
  const rest = TURN_BAR_SHAPE.map((share) => Math.round(share * 0.45 * 100) / 100);
  expect(turnBarScales([])).toEqual(rest);
  // One reading: only the right bar has it; the others rest.
  expect(turnBarScales([0.8])).toEqual([...rest.slice(0, 4), 0.8]);
  // Five readings: each bar its own, in order, whatever the mark's shape.
  expect(turnBarScales([0.9, 0.4, 0.7, 0.5, 0.6])).toEqual([0.9, 0.4, 0.7, 0.5, 0.6]);
  // Scrolling: a new reading enters at the right and the oldest goes.
  expect(turnBarScales([0.9, 0.4, 0.7, 0.5, 0.6, 0.8])).toEqual([0.4, 0.7, 0.5, 0.6, 0.8]);
  // The ratio between two bars changes with the readings (it is not the mark's 12:21 every time).
  const ratio = (columns: number[]) => { const scales = turnBarScales(columns); return scales[1] / scales[2]; };
  expect(new Set([ratio([0.5, 0.5, 0.5, 0.5, 0.5]), ratio([0.4, 0.9, 0.5, 0.5, 0.6]), ratio([0.8, 0.5, 0.9, 0.1, 0.4])]).size).toBe(3);
  // Quiet speech (above silence, below the mark's rests) is its own readings from one floor, not the mark's ratios.
  const quiet = turnBarScales([0.05, 0.06, 0.07, 0.08, 0.09]);
  expect(quiet).toEqual([0.15, 0.15, 0.15, 0.15, 0.15]);
  expect(quiet).not.toEqual(rest);
  expect(turnBarScales([0.05, 0.2, 0.1, 0.3, 0.09])).toEqual([0.15, 0.2, 0.15, 0.3, 0.15]);
  // Out-of-range readings are held to 0..1; one that is not a number rests, never NaN.
  expect(turnBarScales([5, -1, Number.NaN, 0.5, 1])).toEqual([1, 0.15, rest[2], 0.5, 1]);
});

test("while listening the bars follow the level they are given, by transform", async () => {
  // One reading per tick, from a sequence: each lands in the right bar and scrolls left as the next comes.
  const readings = [0.9, 0.5, 0.7, 0.6, 0.8, 0.4];
  let at = 0, level = 0.4;
  const { container } = render(<TurnPill phase="listening" level={() => { level = readings[at] ?? 0; at += 1; return level; }} />);
  await act(() => wait(500));
  const moved = bars(container).map((bar) => bar.style.transform);
  expect(moved).toEqual(["0.5", "0.7", "0.6", "0.8", "0.4"].map((value) => `scaleY(${value})`));
  // Each bar its own reading, not the mark's shape scaled.
  expect(new Set(moved).size).toBe(5);
  // Silence adds no column: the shape holds.
  level = 0;
  await act(() => wait(200));
  expect(bars(container).map((bar) => bar.style.transform)).toEqual(moved);
});

test("while listening with no level given, it reads the call's microphone", async () => {
  const level = vi.fn(() => 0.5);
  window.sidevoiceAudio = { level } as unknown as typeof window.sidevoiceAudio;
  render(<TurnPill phase="listening" />);
  await act(() => wait(120));
  expect(level).toHaveBeenCalled();
});

test("transcribing blinks: nothing reads the microphone, the bars are marked for the blink, and what listening wrote is gone", async () => {
  const level = vi.fn(() => 0.8);
  const { container, rerender } = render(<TurnPill phase="listening" level={level} />);
  await act(() => wait(120));
  expect(bars(container)[2].style.transform).not.toBe("");
  const calls = level.mock.calls.length;
  rerender(<TurnPill phase="transcribing" level={level} />);
  await act(() => wait(150));
  expect(level.mock.calls.length).toBe(calls);
  expect(container.querySelector(".turn-bars")).toHaveAttribute("data-phase", "transcribing");
  // The blink is the stylesheet's (voice-bars.css, @keyframes turn-bar-blink); an inline transform would be under it.
  for (const bar of bars(container)) expect(bar.style.transform).toBe("");
  // Each bar carries its place in the wave.
  expect(bars(container).map((bar) => bar.style.getPropertyValue("--k"))).toEqual(["0", "1", "2", "3", "4"]);
});

test("the blink is declared in the stylesheet: transform and opacity only, never still", async () => {
  const css = stylesheet();
  const blink = css.match(/@keyframes turn-bar-blink\s*{([\s\S]*?)\n}/)?.[1] ?? "";
  const properties = new Set([...blink.matchAll(/([a-z-]+)\s*:/g)].map((match) => match[1]));
  expect([...properties].sort()).toEqual(["opacity", "transform"]);
  // Down to a third of the height or less, and well dimmer: visible, not the old 1 -> .8.
  expect(blink).toMatch(/scaleY\(calc\(var\(--s\) \* \.3\)\)/);
  expect(blink).toMatch(/opacity: \.4/);
  expect(css).toMatch(/\.turn-bars\[data-phase="transcribing"\] i \{ animation: turn-bar-blink/);
});

test("reduced motion: still bars at the shape, dimmer, and nothing is read", async () => {
  reducedMotion(true);
  const level = vi.fn(() => 0.8);
  const { container } = render(<TurnPill phase="listening" level={level} />);
  await act(() => wait(150));
  expect(level).not.toHaveBeenCalled();
  expect(container.querySelector(".turn-bars")).toHaveAttribute("data-still");
  expect(bars(container).map((bar) => Number(bar.style.getPropertyValue("--s")))).toEqual(TURN_BAR_SHAPE);
  for (const bar of bars(container)) expect(bar.style.transform).toBe("");
  const css = stylesheet();
  expect(css).toMatch(/\.turn-bars\[data-still\] i \{ animation: none; transform: scaleY\(var\(--s\)\); opacity: \.55; \}/);
});

test("the × and the announcer are the caller's, in the pill; a copy that is only measured does not run", async () => {
  const level = vi.fn(() => 0.8);
  const { container } = render(<TurnPill phase="listening" level={level} frozen size="stage" action={<button type="button" className="cancel">x</button>}><span data-turn-announcer /></TurnPill>);
  await act(() => wait(120));
  expect(level).not.toHaveBeenCalled();
  expect(container.querySelector(".turn-pill")).toHaveAttribute("data-size", "stage");
  expect(container.querySelector(".turn-pill")).toHaveAttribute("data-action");
  expect(container.querySelector("button.cancel")).not.toBeNull();
  expect(container.querySelector("[data-turn-announcer]")).not.toBeNull();
});

test("one capsule of its own: the place's class beside its own, the transcript's size unless told, room for an × only with one", () => {
  const { container } = render(<TurnPill phase="listening" frozen className="chat-bubble" />);
  const pill = container.querySelector(".turn-pill");
  expect(pill).toHaveClass("chat-bubble");
  expect(pill).toHaveAttribute("data-size", "inline");
  expect(pill).toHaveAttribute("data-phase", "listening");
  expect(pill).not.toHaveAttribute("data-action");
  expect(pill).toHaveAttribute("translate", "no");
  // The glyph and the bars lead it, in that order.
  expect([...pill!.querySelector(".turn-pill-lead")!.children].map((child) => child.className)).toEqual(["ui-swap ui-swap--icon turn-glyph", "turn-bars"]);
});

/* Where the microphone's level shows (an open decision, lib/level-display.ts): the turn bubble's bars follow the voice today and where
 * they alone show it; where the call bar shows it (the disc, the bars) they hold the mark's shape, so the level is drawn once. */
test("where the call bar shows the level, the bars hold the mark's shape and read nothing; today's and the turn bubble's follow it", async () => {
  for (const look of ["disc", "bars"] as const) {
    const level = vi.fn(() => 0.8);
    const { container, unmount } = render(<LevelDisplayScope look={look}><TurnPill phase="listening" level={level} /></LevelDisplayScope>);
    await act(() => wait(150));
    expect(level, look).not.toHaveBeenCalled();
    for (const bar of bars(container)) expect(bar.style.transform, look).toBe("");
    expect(bars(container).map((bar) => Number(bar.style.getPropertyValue("--s")))).toEqual(TURN_BAR_SHAPE);
    unmount();
  }
  for (const look of ["current", "turn"] as const) {
    const level = vi.fn(() => 0.8);
    const { container, unmount } = render(<LevelDisplayScope look={look}><TurnPill phase="listening" level={level} /></LevelDisplayScope>);
    await act(() => wait(150));
    expect(level, look).toHaveBeenCalled();
    expect(bars(container)[4].style.transform, look).toBe("scaleY(0.8)");
    unmount();
  }
});

test("reduced motion where the bubble alone shows the level: still at the shape, brightening with the voice (opacity), never growing", async () => {
  reducedMotion(true);
  let now = 0.6;
  const { container, unmount } = render(<LevelDisplayScope look="turn"><TurnPill phase="listening" level={() => now} /></LevelDisplayScope>);
  const row = container.querySelector<HTMLElement>(".turn-bars")!;
  await act(() => wait(150));
  expect(row).toHaveAttribute("data-still");
  expect(row).toHaveAttribute("data-brighten");
  expect(row.style.getPropertyValue("--turn-level")).toBe("0.6");
  now = 0.2;
  await act(() => wait(120));
  expect(row.style.getPropertyValue("--turn-level")).toBe("0.2");
  for (const bar of bars(container)) expect(bar.style.transform).toBe("");
  unmount();
  // Today's (the bar shows it too): still and dim, as ever, nothing read.
  const level = vi.fn(() => 0.6);
  const today = render(<TurnPill phase="listening" level={level} />);
  await act(() => wait(150));
  expect(level).not.toHaveBeenCalled();
  expect(today.container.querySelector(".turn-bars")).not.toHaveAttribute("data-brighten");
});

test("a page that holds its drawings still: where the bubble alone shows the level it holds still and brightens; today's moves as it did", async () => {
  document.documentElement.setAttribute("data-motion", "still");
  try {
    const { container, unmount } = render(<LevelDisplayScope look="turn"><TurnPill phase="listening" level={() => 0.7} /></LevelDisplayScope>);
    const row = container.querySelector<HTMLElement>(".turn-bars")!;
    await act(() => wait(150));
    expect(row).toHaveAttribute("data-still");
    expect(row).toHaveAttribute("data-brighten");
    expect(row.style.getPropertyValue("--turn-level")).toBe("0.7");
    for (const bar of bars(container)) expect(bar.style.transform).toBe("");
    unmount();
    const today = render(<TurnPill phase="listening" level={() => 0.7} />);
    await act(() => wait(150));
    expect(today.container.querySelector(".turn-bars")).not.toHaveAttribute("data-still");
    expect(bars(today.container)[4].style.transform).toBe("scaleY(0.7)");
  } finally {
    document.documentElement.removeAttribute("data-motion");
  }
});
